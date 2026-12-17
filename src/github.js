/**
 * 从 GitHub 仓库安装技能。
 *
 * 只依赖 Node 内建能力：codeload.github.com 的 ZIP 归档 + 内置 fetch + zlib。
 * 归档中每个含 SKILL.md 的目录被当作一个技能，整个目录（含脚本、资产）会被
 * 复制到 <installRoot>/<name>/。
 */

import path from 'node:path'
import { lstat, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'

import { describeSkillDocument, isValidSkillName } from './frontmatter.js'
import { ZipError, readZipDirectory, readZipEntry } from './zip.js'

/** ZIP 归档的下载上限（解压前）。 */
export const MAX_ARCHIVE_BYTES = 80 * 1024 * 1024
/** 单个 SKILL.md 文本的读取上限。 */
const MAX_SKILL_DOC_BYTES = 1024 * 1024
/** 一个技能最多复制的文件数。 */
const MAX_SKILL_FILES = 800
/** 一个技能解压后的总大小上限。 */
const MAX_SKILL_BYTES = 40 * 1024 * 1024
/** 下载超时（毫秒）。 */
const DOWNLOAD_TIMEOUT_MS = 120_000

export class InstallError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {number} [status]
   * @param {Record<string, unknown>} [extra]
   */
  constructor(code, message, status = 400, extra = {}) {
    super(message)
    this.name = 'InstallError'
    this.code = code
    this.status = status
    Object.assign(this, extra)
  }
}

/**
 * 把 `subdir` 规整为 archive 内的 posix 相对路径；拒绝绝对路径与 `..`。
 *
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeSubdir(value) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new InstallError('invalid-subdir', 'subdir must be a string')
  let text = value.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  if (!text) return ''
  const parts = []
  for (const part of text.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') throw new InstallError('invalid-subdir', 'subdir must not contain ".."')
    parts.push(part)
  }
  return parts.join('/')
}

/**
 * 解析用户粘贴的 GitHub 地址。
 * 接受 owner/repo、github.com/owner/repo、https://github.com/owner/repo（可带 /tree/<ref>/<dir>）、
 * git@github.com:owner/repo.git。
 *
 * @param {unknown} input
 * @returns {{ owner: string, repo: string, ref: string, subdir: string }}
 */
export function parseGithubInput(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new InstallError('invalid-url', 'a GitHub repository address is required')
  }
  let text = input.trim()
  if (text.startsWith('<') && text.endsWith('>')) text = text.slice(1, -1).trim()
  if (text.startsWith('git@github.com:')) text = 'https://github.com/' + text.slice('git@github.com:'.length)
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    text = /^github\.com\//i.test(text) ? 'https://' + text : 'https://github.com/' + text
  }

  let url
  try {
    url = new URL(text)
  } catch {
    throw new InstallError('invalid-url', 'the GitHub repository address is not a valid URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new InstallError('invalid-url', 'only http(s) GitHub addresses are supported')
  }
  if (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') {
    throw new InstallError('invalid-url', 'only github.com repositories are supported')
  }

  const parts = url.pathname
    .split('/')
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part)
      } catch {
        return part
      }
    })

  if (parts.length < 2) throw new InstallError('invalid-url', 'the address must contain owner and repository')
  const owner = parts[0]
  const repo = parts[1].replace(/\.git$/i, '')
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || owner === '.' || owner === '..') {
    throw new InstallError('invalid-url', 'the repository owner is invalid')
  }
  if (!/^[A-Za-z0-9_.-]+$/.test(repo) || repo === '.' || repo === '..') {
    throw new InstallError('invalid-url', 'the repository name is invalid')
  }

  let ref = ''
  let subdir = ''
  if (parts.length > 2) {
    if (parts[2] === 'tree' && parts[3]) {
      ref = parts[3]
      subdir = parts.slice(4).join('/')
    } else if (parts[2] === 'blob' && parts[3]) {
      // /blob/<ref>/<path>/SKILL.md → 使用该文件所在目录
      ref = parts[3]
      const directory = parts.slice(4)
      directory.pop()
      subdir = directory.join('/')
    } else {
      throw new InstallError('invalid-url', 'use the repository URL or a /tree/<branch>/<directory> link')
    }
  }

  return { owner, repo, ref, subdir: normalizeSubdir(subdir) }
}

/**
 * 给 codeload 生成候选 ZIP 地址：分支 → 标签 → 原样 ref。
 *
 * @param {{ owner: string, repo: string, ref: string }} repo
 * @returns {string[]}
 */
export function zipUrlCandidates({ owner, repo, ref }) {
  const base = `https://codeload.github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zip/`
  if (!ref) return [base + 'HEAD']
  const encoded = encodeURI(ref).replace(/#/g, '%23').replace(/\?/g, '%3F')
  return [base + 'refs/heads/' + encoded, base + 'refs/tags/' + encoded, base + encoded]
}

/**
 * 读取响应体，超过上限时中途放弃。
 *
 * @param {Response} response
 * @param {number} maxBytes
 * @returns {Promise<Buffer>}
 */
async function readResponseWithin(response, maxBytes) {
  const declared = Number(response.headers.get('content-length') || 0)
  if (declared > maxBytes) {
    try {
      await response.body?.cancel()
    } catch {
      /* ignore */
    }
    throw new InstallError('too-large', `the repository archive exceeds ${maxBytes} bytes`, 413)
  }
  if (!response.body) return Buffer.from(await response.arrayBuffer())
  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      try {
        await reader.cancel()
      } catch {
        /* ignore */
      }
      throw new InstallError('too-large', `the repository archive exceeds ${maxBytes} bytes`, 413)
    }
    chunks.push(Buffer.from(value))
  }
  return Buffer.concat(chunks)
}

/**
 * 下载仓库 ZIP 归档。
 *
 * @param {{ owner: string, repo: string, ref: string }} repo
 * @param {{ fetchImpl?: typeof fetch, maxBytes?: number }} [options]
 * @returns {Promise<{ buffer: Buffer, url: string }>}
 */
export async function downloadRepositoryZip(repo, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch
  const maxBytes = options.maxBytes ?? MAX_ARCHIVE_BYTES
  const candidates = zipUrlCandidates(repo)

  for (const url of candidates) {
    let response
    try {
      response = await fetchImpl(url, {
        redirect: 'follow',
        headers: { 'user-agent': 'dsh-plugin-skills', accept: 'application/zip' },
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      })
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      throw new InstallError('download-failed', `could not download the repository archive: ${detail}`, 502, { detail })
    }
    if (response.status === 404) continue
    if (!response.ok) {
      let detail = `HTTP ${response.status}`
      try {
        const text = (await response.text()).trim()
        if (text && text.length < 200) detail = text
      } catch {
        /* ignore */
      }
      throw new InstallError('http-error', `GitHub returned HTTP ${response.status}`, 502, { detail })
    }
    const buffer = await readResponseWithin(response, maxBytes)
    return { buffer, url }
  }
  throw new InstallError('not-found', 'repository, branch or tag not found on GitHub', 404)
}

/**
 * 去掉 codeload 归档最外层的 `<repo>-<ref>/` 目录。
 *
 * @param {ReturnType<typeof readZipDirectory>} entries
 */
function stripArchiveRoot(entries) {
  const usable = entries.filter((entry) => entry.name && !entry.name.startsWith('__MACOSX/'))
  const first = usable[0]?.name.split('/')[0]
  if (!first) return entries.map((entry) => ({ ...entry, rel: '' }))
  if (!usable.every((entry) => entry.name === first || entry.name.startsWith(first + '/'))) {
    return entries.map((entry) => ({ ...entry, rel: entry.name }))
  }
  return entries.map((entry) => ({
    ...entry,
    rel: entry.name === first ? '' : entry.name.slice(first.length + 1),
  }))
}

/**
 * 归档内相对路径是否是可安全写入的路径。
 *
 * @param {string} rel
 */
function isSafeRelative(rel) {
  if (!rel) return false
  if (rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) return false
  if (rel.includes('\\') || rel.includes('\0')) return false
  const parts = rel.split('/')
  return parts.every((part) => part !== '' && part !== '.' && part !== '..')
}

/**
 * 从 ZIP 归档安装技能到 installRoot。
 *
 * @param {{
 *   input: string,
 *   ref?: string,
 *   subdir?: string,
 *   overwrite?: boolean,
 *   installRoot: string,
 *   fetchImpl?: typeof fetch,
 *   maxArchiveBytes?: number,
 * }} options
 */
export async function installFromGithub(options) {
  const parsed = parseGithubInput(options.input)

  if (typeof options.ref === 'string' && options.ref.trim()) {
    const ref = options.ref.trim()
    if (ref.length > 250 || /[\u0000-\u001f]/.test(ref)) {
      throw new InstallError('invalid-ref', 'the branch or tag name is invalid')
    }
    parsed.ref = ref
  }
  if (options.subdir !== undefined && options.subdir !== null && options.subdir !== '') {
    parsed.subdir = normalizeSubdir(options.subdir)
  }
  const overwrite = options.overwrite === true
  const installRoot = path.resolve(options.installRoot)

  await mkdir(installRoot, { recursive: true })
  const { buffer } = await downloadRepositoryZip(parsed, {
    fetchImpl: options.fetchImpl,
    maxBytes: options.maxArchiveBytes,
  })

  let rawEntries
  try {
    rawEntries = readZipDirectory(buffer)
  } catch (error) {
    if (error instanceof ZipError) throw new InstallError(error.code, error.message, 422)
    throw error
  }
  const entries = stripArchiveRoot(rawEntries).map((entry) => ({
    ...entry,
    safe: isSafeRelative(entry.rel),
  }))

  const scope = parsed.subdir ? parsed.subdir + '/' : ''
  const hasIgnoredSegment = (rel) =>
    rel.split('/').some((part) => part === 'node_modules' || part === '.git')

  // 仓库根（或用户指定的子目录）自身就有 SKILL.md 时，把整个仓库/目录当作一个技能：
  // 例如 r0crawl_skills 的根 SKILL.md 会被安装成一个 r0crawl-skills 技能，
  // 内嵌的 skills/ 子树属于它的资源，不再逐个安装。否则递归发现多个独立技能（anthropics/skills → 20 个）。
  const scopeRootDoc = entries.find(
    (entry) =>
      !entry.isDirectory &&
      entry.safe &&
      entry.rel === scope + 'SKILL.md' &&
      !hasIgnoredSegment(entry.rel),
  )
  const docs = scopeRootDoc
    ? [scopeRootDoc]
    : entries
        .filter((entry) => {
          if (entry.isDirectory || !entry.safe) return false
          if (entry.rel !== 'SKILL.md' && !entry.rel.endsWith('/SKILL.md')) return false
          if (hasIgnoredSegment(entry.rel)) return false
          if (scope && entry.rel !== parsed.subdir + '/SKILL.md' && !entry.rel.startsWith(scope)) return false
          return true
        })
        .sort((a, b) => a.rel.length - b.rel.length)
  const single = Boolean(scopeRootDoc)

  if (docs.length === 0) {
    if (parsed.subdir) {
      throw new InstallError('no-skills-in-subdir', 'no SKILL.md was found in the requested subdirectory', 422, {
        subdir: parsed.subdir,
      })
    }
    throw new InstallError('no-skills', 'no SKILL.md was found in this repository', 422)
  }

  /** @type {{ name: string, path: string, files: number, bytes: number }[]} */
  const installed = []
  /** @type {{ name: string, dir: string, code: string, detail?: string }[]} */
  const skipped = []
  const seenNames = new Set()

  for (const doc of docs.slice(0, 300)) {
    const skillDir = doc.rel === 'SKILL.md' ? '' : doc.rel.slice(0, -'/SKILL.md'.length)
    const fallbackName = skillDir ? skillDir.split('/').pop() : parsed.repo

    let described
    try {
      const text = readZipEntry(buffer, doc, MAX_SKILL_DOC_BYTES).toString('utf8')
      described = describeSkillDocument(text, fallbackName)
    } catch (error) {
      const code = error instanceof ZipError ? error.code : 'bad-zip'
      skipped.push({ name: fallbackName || '', dir: skillDir, code, detail: error instanceof Error ? error.message : String(error) })
      continue
    }
    if (!described.ok) {
      skipped.push({ name: fallbackName || '', dir: skillDir, code: 'invalid-skill', detail: described.reason })
      continue
    }

    const name = described.skill.name
    if (seenNames.has(name)) {
      skipped.push({ name, dir: skillDir, code: 'duplicate-name' })
      continue
    }
    seenNames.add(name)

    if (!isValidSkillName(name)) {
      skipped.push({ name: fallbackName || '', dir: skillDir, code: 'invalid-skill', detail: 'invalid-name' })
      continue
    }

    const destination = path.join(installRoot, name)
    if (path.dirname(destination) !== installRoot) {
      skipped.push({ name, dir: skillDir, code: 'unsafe-path' })
      continue
    }

    let exists = false
    try {
      await lstat(destination)
      exists = true
    } catch {
      exists = false
    }
    if (exists && !overwrite) {
      skipped.push({ name, dir: skillDir, code: 'exists' })
      continue
    }

    const prefix = skillDir === '' ? '' : skillDir + '/'
    const files = entries.filter((entry) => {
      if (entry.isDirectory || !entry.safe || entry.isSymlink) return false
      if (prefix && !entry.rel.startsWith(prefix)) return false
      if (entry.rel.split('/').some((part) => part === 'node_modules' || part === '.git')) return false
      return true
    })

    if (files.length > MAX_SKILL_FILES) {
      skipped.push({ name, dir: skillDir, code: 'too-many-files', detail: String(files.length) })
      continue
    }

    const totalBytes = files.reduce((sum, entry) => sum + entry.uncompressedSize, 0)
    if (totalBytes > MAX_SKILL_BYTES) {
      skipped.push({ name, dir: skillDir, code: 'too-large', detail: String(totalBytes) })
      continue
    }

    let temporary = ''
    try {
      temporary = await mkdtemp(path.join(installRoot, '.installing-'))
      for (const entry of files) {
        const relative = entry.rel.slice(prefix.length)
        if (!isSafeRelative(relative)) {
          throw new InstallError('unsafe-path', `unsafe path inside the archive: ${entry.rel}`)
        }
        const target = path.join(temporary, ...relative.split('/'))
        if (!target.startsWith(temporary + path.sep)) {
          throw new InstallError('unsafe-path', `unsafe path inside the archive: ${entry.rel}`)
        }
        const data = readZipEntry(buffer, entry, MAX_SKILL_BYTES)
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, data)
      }
      if (exists) await rm(destination, { recursive: true, force: true })
      await rename(temporary, destination)
      temporary = ''
      installed.push({
        name,
        path: path.join(destination, 'SKILL.md'),
        files: files.length,
        bytes: totalBytes,
      })
    } catch (error) {
      const code = error instanceof ZipError ? error.code : error instanceof InstallError ? error.code : 'write-failed'
      skipped.push({
        name,
        dir: skillDir,
        code,
        detail: error instanceof Error ? error.message : String(error),
      })
    } finally {
      if (temporary) await rm(temporary, { recursive: true, force: true }).catch(() => {})
    }
  }

  return {
    ok: true,
    repo: { owner: parsed.owner, repo: parsed.repo, ref: parsed.ref || null, subdir: parsed.subdir || null },
    scanned: docs.length,
    single,
    installed,
    skipped,
    archiveBytes: buffer.length,
  }
}
