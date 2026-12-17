/**
 * GitHub 下载的「系统代理」支持。
 *
 * 优先读取 Windows 的 Internet Settings（ProxyEnable / ProxyServer / ProxyOverride），
 * 其它平台或系统代理未启用时读取 HTTPS_PROXY / HTTP_PROXY / ALL_PROXY 环境变量。
 * 经代理的请求使用 DSH 安装目录里自带的 undici（ProxyAgent / Socks5ProxyAgent），
 * 这样不必依赖 Node 全局 fetch 的默认 dispatcher。
 *
 * 检测不到代理时退回普通 fetch。
 */

import path from 'node:path'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { debugLog } from './debug-log.js'

const REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'

/** @type {Map<string, any>} */
const agents = new Map()
/** @type {any} */
let undiciModule
let undiciLoaded = false

/**
 * @param {string} file
 * @param {string[]} args
 * @returns {Promise<string>}
 */
function run(file, args) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: 5000, windowsHide: true, encoding: 'utf8' }, (error, stdout) => {
      if (error) reject(error)
      else resolve(stdout)
    })
  })
}

/**
 * 取 window 下的代理服务器原值。
 *
 * @param {string} raw
 * @returns {string | null}
 */
function parseProxyServer(raw) {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text) return null
  if (!text.includes('=')) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return text
    return 'http://' + text
  }
  /** @type {Record<string, string>} */
  const map = {}
  for (const part of text.split(';')) {
    const index = part.indexOf('=')
    if (index > 0) map[part.slice(0, index).trim().toLowerCase()] = part.slice(index + 1).trim()
  }
  const pick = map.https || map.http || map.socks || Object.values(map)[0]
  if (!pick) return null
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(pick)) return pick
  if (map.socks && !map.https && !map.http) return 'socks5://' + pick
  return 'http://' + pick
}

/**
 * @param {string} url
 * @returns {string}
 */
export function redactProxyUrl(url) {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.includes(':') ? `[${parsed.hostname}]` : parsed.hostname
    return `${parsed.protocol}//${host}${parsed.port ? ':' + parsed.port : ''}`
  } catch {
    return 'proxy'
  }
}

/**
 * Windows ProxyOverride 的简单通配匹配；对 github.com / codeload.github.com 生效。
 *
 * @param {string} value
 * @param {string} hostname
 */
function matchesOverride(value, hostname) {
  const host = hostname.toLowerCase()
  for (const piece of String(value ?? '').split(/[;,]/)) {
    const pattern = piece.trim().toLowerCase()
    if (!pattern) continue
    if (pattern === '<local>') {
      if (!host.includes('.')) return true
      continue
    }
    const withNoPort = pattern.replace(/:\d+$/, '')
    const regex = new RegExp(
      '^' + withNoPort.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
    )
    if (regex.test(host)) return true
  }
  return false
}

/**
 * 读取 Windows Internet Settings 里的系统代理。
 *
 * @returns {Promise<{ url: string, source: string, override: string } | null>}
 */
async function readWindowsSystemProxy() {
  if (process.platform !== 'win32') return null
  let output
  try {
    output = await run('reg.exe', ['query', REG_KEY])
  } catch {
    return null
  }
  /** @type {Record<string, string>} */
  const values = {}
  for (const line of String(output).split(/\r?\n/)) {
    const match = /^\s+(\S+)\s+REG_\w+\s+(.*)$/.exec(line)
    if (match) values[match[1]] = match[2].trim()
  }
  const enabled = values.ProxyEnable === '0x1' || values.ProxyEnable === '1'
  if (!enabled) return null
  const url = parseProxyServer(values.ProxyServer)
  if (!url) return null
  const override = values.ProxyOverride ?? ''
  if (matchesOverride(override, 'github.com') || matchesOverride(override, 'codeload.github.com')) {
    return null
  }
  return { url, source: 'windows-system', override }
}

/**
 * 环境变量代理（HTTPS_PROXY 等）。
 *
 * @returns {{ url: string, source: string, override: string } | null}
 */
function readEnvironmentProxy() {
  const env = process.env
  const candidates = [
    env.HTTPS_PROXY,
    env.https_proxy,
    env.HTTP_PROXY,
    env.http_proxy,
    env.ALL_PROXY,
    env.all_proxy,
  ]
  const url = candidates.find((value) => typeof value === 'string' && value.trim())
  if (!url) return null
  let normalized = url.trim()
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(normalized)) normalized = 'http://' + normalized
  const override = env.NO_PROXY ?? env.no_proxy ?? ''
  if (matchesOverride(override.replace(/,/g, ';'), 'github.com') || matchesOverride(override.replace(/,/g, ';'), 'codeload.github.com')) {
    return null
  }
  return { url: normalized, source: 'env', override }
}

/**
 * 探测当前生效的系统代理。
 *
 * @returns {Promise<{ url: string, source: string, override: string } | null>}
 */
export async function detectSystemProxy() {
  if (process.platform === 'win32') {
    const system = await readWindowsSystemProxy()
    if (system) {
      debugLog('[proxy] detected windows-system', redactProxyUrl(system.url))
      return system
    }
  }
  const env = readEnvironmentProxy()
  if (env) debugLog('[proxy] detected env', redactProxyUrl(env.url))
  return env
}

/**
 * 收集可能指向 DSH 安装目录的锚点。
 * Host 进程未必继承 CLI 的环境变量，所以还尝试 Electron 的 resourcesPath 与
 * 可执行文件所在目录（Desktop 的 app.asar 布局与源码 / 解包布局）。
 *
 * @returns {string[]}
 */
function installAnchors() {
  const anchors = new Set()
  const add = (value) => {
    if (typeof value === 'string' && value.trim()) anchors.add(path.resolve(value.trim()))
  }

  add(process.env.DSH_INSTALL_DIR)

  const resourceRoots = []
  if (typeof process.resourcesPath === 'string' && process.resourcesPath) resourceRoots.push(process.resourcesPath)
  try {
    const exeDir = path.dirname(process.execPath)
    resourceRoots.push(path.join(exeDir, 'resources'))
  } catch {
    /* ignore */
  }

  for (const resources of resourceRoots) {
    add(path.join(resources, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh'))
    add(path.join(resources, 'app', 'dsh', 'node_modules', '@deepseek-ai', 'dsh'))
    add(path.join(resources, 'dsh', 'node_modules', '@deepseek-ai', 'dsh'))
    add(path.join(resources, 'app.asar', 'dsh'))
  }

  // 以 @deepseek-ai/dsh 的上一级 node_modules 为锚点也可以解析 undici
  return [...anchors]
}

/**
 * 从 DSH 安装目录装载 undici（DSH 自带该依赖）。
 *
 * @returns {Promise<any | null>}
 */
let undiciDiagnostics = ''

export async function loadUndici() {
  if (undiciModule) return undiciModule

  const anchors = installAnchors()
  debugLog('[proxy] loadUndici anchors', anchors)
  const failures = []
  for (const anchor of anchors) {
    try {
      const requireFromDsh = createRequire(path.join(anchor, 'package.json'))
      undiciModule = requireFromDsh('undici')
      if (undiciModule) return undiciModule
    } catch (error) {
      failures.push(`${anchor}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (!undiciLoaded) {
    undiciLoaded = true
    try {
      undiciModule = await import('undici')
    } catch (error) {
      failures.push(`import('undici'): ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (undiciModule) return undiciModule

  // 直接按路径读取 app.asar 内的包（绕过 exports 解析）
  for (const anchor of anchors) {
    try {
      const candidate = path.join(anchor, '..', '..', '..', 'undici', 'index.js')
      const loaded = await import(pathToFileURL(path.resolve(candidate)).href)
      undiciModule = loaded.default ?? loaded
      if (undiciModule && typeof undiciModule.fetch === 'function') return undiciModule
    } catch (error) {
      failures.push(`file import under ${anchor}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  undiciDiagnostics = failures.slice(-4).join(' || ')
  debugLog('[proxy] loadUndici failed', undiciDiagnostics)
  return null
}

/**
 * 创建并缓存代理 dispatcher。
 *
 * @param {any} undici
 * @param {string} proxyUrl
 */
function agentFor(undici, proxyUrl) {
  const key = proxyUrl
  const cached = agents.get(key)
  if (cached) return cached
  let agent
  if (/^socks/i.test(proxyUrl) && typeof undici.Socks5ProxyAgent === 'function') {
    agent = new undici.Socks5ProxyAgent(proxyUrl)
  } else {
    agent = new undici.ProxyAgent(proxyUrl)
  }
  agents.set(key, agent)
  return agent
}

/**
 * 关闭并清理已缓存的代理 dispatcher（插件卸载时调用）。
 */
export async function closeProxyAgents() {
  const all = [...agents.values()]
  agents.clear()
  await Promise.allSettled(all.map((agent) => agent?.close?.()))
}

/**
 * 校验并规整用户填写的自定义代理地址。
 * 接受 host:port 形式（默认 http://），支持 http/https/socks5/socks5h。
 *
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeCustomProxy(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw Object.assign(new Error('a custom proxy address is required'), { code: 'invalid-proxy', status: 400 })
  }
  let text = value.trim()
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'http://' + text
  let parsed
  try {
    parsed = new URL(text)
  } catch {
    throw Object.assign(new Error('the custom proxy address is not a valid URL'), { code: 'invalid-proxy', status: 400 })
  }
  const protocol = parsed.protocol.toLowerCase()
  if (!['http:', 'https:', 'socks:', 'socks5:', 'socks5h:'].includes(protocol)) {
    throw Object.assign(new Error('the custom proxy address must start with http://, https://, socks5:// or socks5h://'), {
      code: 'invalid-proxy',
      status: 400,
    })
  }
  if (!parsed.hostname) {
    throw Object.assign(new Error('the custom proxy address has no host'), { code: 'invalid-proxy', status: 400 })
  }
  // undici 的 Socks5ProxyAgent 接受 socks5://（socks5h 的远端解析语义与之一致）
  if (protocol === 'socks5h:') parsed.protocol = 'socks5:'
  if (protocol === 'socks:') parsed.protocol = 'socks5:'
  return parsed.toString()
}

/**
 * 为 GitHub 下载选择 fetch 实现。
 *
 * options.mode:
 *   'system'（默认）跟随系统代理
 *   'custom'        使用 options.url 指定的代理
 *   'direct'        不使用代理
 *
 * @param {{ mode?: 'system' | 'custom' | 'direct', url?: string, logger?: any }} [options]
 * @returns {Promise<{ fetchImpl: typeof fetch, via: 'proxy' | 'direct', proxyLabel: string | null, proxySource: string | null }>}
 */
export async function resolveGithubFetch(options = {}) {
  const logger = options.logger
  const mode = options.mode === 'custom' ? 'custom' : options.mode === 'direct' ? 'direct' : 'system'

  if (mode === 'direct') {
    return { fetchImpl: globalThis.fetch, via: 'direct', proxyLabel: null, proxySource: null }
  }

  /** @type {{ url: string, source: string } | null} */
  let proxy
  if (mode === 'custom') {
    proxy = { url: normalizeCustomProxy(options.url), source: 'custom' }
  } else {
    const detected = await detectSystemProxy()
    if (!detected) {
      return { fetchImpl: globalThis.fetch, via: 'direct', proxyLabel: null, proxySource: null }
    }
    proxy = detected
  }

  const undici = await loadUndici()
  if (!undici || typeof undici.fetch !== 'function') {
    throw Object.assign(
      new Error(
        'no proxy-capable HTTP client (undici) is available in this DSH installation' +
          (undiciDiagnostics ? ` [${undiciDiagnostics}]` : ''),
      ),
      {
        code: 'proxy-unavailable',
        status: 500,
      },
    )
  }

  try {
    const agent = agentFor(undici, proxy.url)
    const fetchImpl = (input, init = {}) => undici.fetch(input, { ...init, dispatcher: agent })
    return {
      fetchImpl,
      via: 'proxy',
      proxyLabel: redactProxyUrl(proxy.url),
      proxySource: proxy.source,
    }
  } catch (error) {
    logger?.warn?.('[dsh-plugin-skills] could not create the proxy dispatcher:', error)
    throw Object.assign(
      new Error(`could not create the proxy dispatcher: ${error instanceof Error ? error.message : String(error)}`),
      { code: 'proxy-unavailable', status: 500 },
    )
  }
}
