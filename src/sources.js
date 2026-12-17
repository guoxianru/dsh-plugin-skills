/**
 * 仓库来源记录与按仓库更新。
 *
 * 记录存放在 `<dataDir>/sources.json`（默认 `<DSH_HOME>/dsh-plugin-skills/sources.json`）。
 * 每次从 GitHub 安装成功后，记下来源仓库（owner/repo、ref、subdir）与安装的技能名。
 * 「更新」会重新下载同一来源并覆盖安装，然后用目录内容摘要判断哪些技能真的变了。
 */

import path from 'node:path'
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'

import { installFromGithub } from './github.js'

export const SOURCES_STORE_VERSION = 1

/**
 * 同一来源的稳定 id：忽略 owner/repo 大小写，ref 与 subdir 区分。
 *
 * @param {{ owner: string, repo: string, ref?: string, subdir?: string }} source
 * @returns {string}
 */
export function sourceIdFor(source) {
  const key = [
    String(source.owner ?? '').toLowerCase(),
    String(source.repo ?? '').toLowerCase(),
    String(source.ref ?? ''),
    String(source.subdir ?? ''),
  ].join('\n')
  return createHash('sha1').update(key).digest('hex').slice(0, 16)
}

/**
 * @param {string} dataDir
 * @returns {string}
 */
export function sourcesFilePath(dataDir) {
  return path.join(dataDir, 'sources.json')
}

/**
 * @param {any} raw
 * @returns {any | null}
 */
function normalizeSourceRecord(raw) {
  if (!raw || typeof raw !== 'object') return null
  const owner = typeof raw.owner === 'string' ? raw.owner : ''
  const repo = typeof raw.repo === 'string' ? raw.repo : ''
  if (!owner || !repo) return null
  const ref = typeof raw.ref === 'string' ? raw.ref : ''
  const subdir = typeof raw.subdir === 'string' ? raw.subdir : ''
  const now = new Date().toISOString()
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : sourceIdFor({ owner, repo, ref, subdir }),
    owner,
    repo,
    ref,
    subdir,
    skills: Array.isArray(raw.skills) ? [...new Set(raw.skills.filter((name) => typeof name === 'string'))] : [],
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  }
}

/**
 * 读取来源存储；文件不存在时返回空列表。
 *
 * @param {string} file
 * @returns {Promise<{ version: number, sources: any[] }>}
 */
export async function readSourceStore(file) {
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return { version: SOURCES_STORE_VERSION, sources: [] }
    }
    throw error
  }

  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('sources.json is not valid JSON')
  }
  const sources = Array.isArray(parsed && parsed.sources)
    ? parsed.sources.map(normalizeSourceRecord).filter(Boolean)
    : []
  return { version: SOURCES_STORE_VERSION, sources }
}

/**
 * @param {string} file
 * @param {any[]} sources
 */
export async function writeSourceStore(file, sources) {
  await mkdir(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
  try {
    await writeFile(
      temporary,
      JSON.stringify({ version: SOURCES_STORE_VERSION, sources }, null, 2),
      'utf8',
    )
    await rename(temporary, file)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

/**
 * 安装成功后记录（或合并）来源。
 *
 * @param {string} file
 * @param {{ owner: string, repo: string, ref?: string, subdir?: string, skills: string[], at?: string }} input
 */
export async function recordInstalledSource(file, input) {
  const { owner, repo } = input
  const ref = input.ref ?? ''
  const subdir = input.subdir ?? ''
  const at = input.at ?? new Date().toISOString()
  const store = await readSourceStore(file)
  const id = sourceIdFor({ owner, repo, ref, subdir })
  const index = store.sources.findIndex((source) => source.id === id)
  const existing = index >= 0 ? store.sources[index] : undefined
  const record = {
    id,
    owner,
    repo,
    ref,
    subdir,
    skills: [...new Set((input.skills ?? []).filter((name) => typeof name === 'string'))],
    createdAt: existing && existing.createdAt ? existing.createdAt : at,
    updatedAt: at,
  }
  if (index >= 0) store.sources[index] = record
  else store.sources.push(record)
  await writeSourceStore(file, store.sources)
  return record
}

/**
 * 移除来源记录（不删除已安装的技能）。返回是否确实移除了记录。
 *
 * @param {string} file
 * @param {string} id
 */
export async function removeSourceRecord(file, id) {
  const store = await readSourceStore(file)
  const before = store.sources.length
  store.sources = store.sources.filter((source) => source.id !== id)
  if (store.sources.length === before) return false
  await writeSourceStore(file, store.sources)
  return true
}

/**
 * 对技能目录的所有文件内容求 sha256 摘要（排除 .git 与 node_modules）。
 * 目录不存在时返回 null。
 *
 * @param {string} dir
 * @returns {Promise<string | null>}
 */
export async function digestSkillDirectory(dir) {
  let rootEntries
  try {
    rootEntries = await readdir(dir, { withFileTypes: true })
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') return null
    throw error
  }

  const hash = createHash('sha256')
  const walk = async (directory, prefix) => {
    const entries = (await readdir(directory, { withFileTypes: true })).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    )
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const absolute = path.join(directory, entry.name)
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        await walk(absolute, relative)
      } else if (entry.isFile()) {
        const data = await readFile(absolute)
        hash.update(relative)
        hash.update('\0')
        hash.update(data)
        hash.update('\0')
      }
    }
  }

  // rootEntries 只用于确认目录存在并给出 ENOENT 语义；实际遍历交给 walk。
  void rootEntries
  await walk(dir, '')
  return hash.digest('hex')
}

/**
 * 按已有来源重新下载并覆盖安装，返回变化分类。
 *
 * @param {{
 *   file: string,
 *   id: string,
 *   installRoot: string,
 *   fetchImpl?: typeof fetch,
 *   now?: Date,
 * }} options
 */
export async function updateSourceFromGithub({ file, id, installRoot, fetchImpl, now = new Date() }) {
  const store = await readSourceStore(file)
  const index = store.sources.findIndex((source) => source.id === id)
  if (index < 0) {
    throw Object.assign(new Error('the repository source no longer exists'), {
      code: 'source-not-found',
      status: 404,
    })
  }
  const source = store.sources[index]

  /** @type {Record<string, string | null>} */
  const before = {}
  for (const name of source.skills) {
    before[name] = await digestSkillDirectory(path.join(installRoot, name))
  }

  const result = await installFromGithub({
    input: `https://github.com/${encodeURIComponent(source.owner)}/${encodeURIComponent(source.repo)}`,
    ref: source.ref || undefined,
    subdir: source.subdir || undefined,
    overwrite: true,
    installRoot,
    fetchImpl,
  })

  const changes = { updated: [], added: [], unchanged: [] }
  for (const item of result.installed) {
    const after = await digestSkillDirectory(path.join(installRoot, item.name))
    const previous = before[item.name] ?? null
    if (previous === null) changes.added.push(item.name)
    else if (previous === after) changes.unchanged.push(item.name)
    else changes.updated.push(item.name)
  }

  const installedNames = result.installed.map((item) => item.name)
  const installedSet = new Set(installedNames)
  const skippedNames = new Set(
    (result.skipped || [])
      .map((item) => (item && typeof item.name === 'string' ? item.name : ''))
      .filter(Boolean),
  )
  // 被跳过（例如本次 SKILL.md 无效）的技能仍在仓库里：保留来源记录，别误报为「已不存在」。
  const missing = source.skills.filter((name) => !installedSet.has(name) && !skippedNames.has(name))
  const preservedSkills = source.skills.filter((name) => skippedNames.has(name))
  const nextSkills = [...new Set([...installedNames, ...preservedSkills])]

  const record = {
    ...source,
    skills: nextSkills,
    updatedAt: now.toISOString(),
  }
  store.sources[index] = record
  await writeSourceStore(file, store.sources)

  return {
    source: record,
    changes,
    missing,
    skipped: result.skipped,
    scanned: result.scanned,
    archiveBytes: result.archiveBytes,
    single: result.single === true,
  }
}
