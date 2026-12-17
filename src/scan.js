/**
 * 本地技能扫描：读取技能根目录的直属条目，解析 SKILL.md 的 frontmatter。
 *
 * 根目录与 DSH 的技能约定一致：
 *  - 用户根       <dshHome>/skills                      （安装目标）
 *  - 本地资源池   <dshHome>/resource-pool/library/skills （存在时只读展示）
 *  - 额外根       Config.extraRoots
 *
 * 只读取一级：<root>/<name>/SKILL.md 与 <root>/<name>.md。
 */

import path from 'node:path'
import { readdir, readFile, stat } from 'node:fs/promises'
import { describeSkillDocument } from './frontmatter.js'

/** 用户技能根（安装目标）。 */
export const USER_ROOT_ID = 'user'
/** 本地资源池根（只读展示，存在时才计入）。 */
export const POOL_ROOT_ID = 'pool'

/**
 * @param {string} message
 * @returns {string}
 */
function safeMessage(error) {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  return String(error)
}

/**
 * 把 Config.extraRoots 规整为 `{ id, path, label? }` 列表。
 * 接受绝对/相对路径字符串，或 `{ path, label? }`。
 *
 * @param {unknown} value
 * @returns {{ id: string, path: string, label?: string }[]}
 */
export function normalizeExtraRoots(value) {
  if (!Array.isArray(value)) return []
  /** @type {{ id: string, path: string, label?: string }[]} */
  const roots = []
  value.forEach((item, index) => {
    let rootPath
    let label
    if (typeof item === 'string') {
      rootPath = item
    } else if (item && typeof item === 'object' && typeof item.path === 'string') {
      rootPath = item.path
      if (typeof item.label === 'string' && item.label.trim()) label = item.label.trim()
    }
    if (typeof rootPath !== 'string' || !rootPath.trim()) return
    const normalized = path.resolve(rootPath.trim())
    const root = { id: `custom-${index}`, path: normalized }
    if (label) root.label = label
    roots.push(root)
  })
  return roots
}

/**
 * 组装扫描根，按解析后的路径去重（Windows 大小写不敏感）。
 *
 * @param {{ installRoot: string, dshHome: string, extraRoots?: { id: string, path: string, label?: string }[] }} options
 */
export function buildScanRoots({ installRoot, dshHome, extraRoots = [] }) {
  /** @type {{ id: string, kind: 'user' | 'pool' | 'custom', path: string, label?: string }[]} */
  const roots = [
    { id: USER_ROOT_ID, kind: 'user', path: path.resolve(installRoot) },
    {
      id: POOL_ROOT_ID,
      kind: 'pool',
      path: path.resolve(dshHome, 'resource-pool', 'library', 'skills'),
    },
  ]
  for (const extra of extraRoots) {
    if (!extra || typeof extra.path !== 'string') continue
    roots.push({ id: extra.id, kind: 'custom', path: path.resolve(extra.path), ...(extra.label ? { label: extra.label } : {}) })
  }

  const seen = new Set()
  const unique = []
  for (const root of roots) {
    const key = process.platform === 'win32' ? root.path.toLowerCase() : root.path
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(root)
  }
  return unique
}

/**
 * 扫描本地技能。
 *
 * @param {{ dshHome: string, installRoot: string, extraRoots?: { id: string, path: string, label?: string }[] }} options
 */
export async function scanLocalSkills({ dshHome, installRoot, extraRoots = [] }) {
  const rootDefs = buildScanRoots({ installRoot, dshHome, extraRoots })
  /** @type {any[]} */
  const skills = []
  /** @type {any[]} */
  const roots = []
  /** @type {any[]} */
  const warnings = []

  for (const root of rootDefs) {
    /** @type {any} */
    const report = {
      id: root.id,
      kind: root.kind,
      path: root.path,
      ...(root.label ? { label: root.label } : {}),
      exists: true,
      count: 0,
      error: null,
    }

    let entries
    try {
      entries = await readdir(root.path, { withFileTypes: true })
    } catch (error) {
      if (error && typeof error === 'object' && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
        report.exists = false
        roots.push(report)
        continue
      }
      report.error = safeMessage(error)
      warnings.push({ code: 'root-read-failed', path: root.path, root: root.id, detail: report.error })
      roots.push(report)
      continue
    }

    for (const entry of entries) {
      // 跳过隐藏条目（含安装中的临时目录）
      if (entry.name.startsWith('.')) continue

      let file
      let fallbackName
      if (entry.isDirectory()) {
        file = path.join(root.path, entry.name, 'SKILL.md')
        fallbackName = entry.name
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        file = path.join(root.path, entry.name)
        fallbackName = entry.name.slice(0, -3)
      } else {
        continue
      }

      try {
        const info = await stat(file)
        if (!info.isFile()) {
          if (info.isDirectory()) continue // 一个叫 SKILL.md 的目录，不是技能
          continue
        }
        if (!entry.isDirectory() && !entry.name.toLowerCase().endsWith('.md')) continue
        const text = await readFile(file, 'utf8')
        const described = describeSkillDocument(text, fallbackName)
        if (!described.ok) {
          warnings.push({ code: described.reason, path: file, root: root.id })
          continue
        }
        report.count++
        skills.push({
          ...described.skill,
          path: file,
          root: root.id,
          rootKind: root.kind,
          relative: path.relative(root.path, file).split(path.sep).join('/'),
        })
      } catch (error) {
        // 目录里没有 SKILL.md 是正常情形（例如 assets 目录）
        if (entry.isDirectory() && error && typeof error === 'object' && error.code === 'ENOENT') continue
        warnings.push({ code: 'read-failed', path: file, root: root.id, detail: safeMessage(error) })
      }
    }

    roots.push(report)
  }

  skills.sort((a, b) => a.name.localeCompare(b.name) || a.root.localeCompare(b.root))

  return {
    skills,
    roots,
    warnings: warnings.slice(0, 50),
    warningCount: warnings.length,
    scannedAt: new Date().toISOString(),
    installRoot: path.resolve(installRoot),
    dshHome: path.resolve(dshHome),
  }
}
