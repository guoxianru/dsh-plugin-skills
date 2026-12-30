/**
 * dsh-plugin-skills —— Host 半侧。
 *
 * 在 Web GUI 的同一源下提供 JSON 路由：
 *   GET  /dsh-plugin-skills/api/overview         扫描本地技能根目录 + 仓库来源
 *   POST /dsh-plugin-skills/api/install          从 GitHub 仓库 ZIP 安装技能
 *   POST /dsh-plugin-skills/api/sources/update   按来源重新下载并覆盖安装
 *   POST /dsh-plugin-skills/api/sources/remove   移除来源记录（不删技能）
 *
 * 路由注册在 webServer 上（默认要求已通过认证的浏览器 Peer）。
 * 扫描/下载/解压/写入全部在本进程完成；不依赖第三方包。
 */

import path from 'node:path'
import os from 'node:os'

import { normalizeExtraRoots, scanLocalSkills } from './src/scan.js'
import { installFromGithub } from './src/github.js'
import { closeProxyAgents, detectSystemProxy, redactProxyUrl, resolveGithubFetch } from './src/proxy.js'
import { debugLog } from './src/debug-log.js'
import {
  readSourceStore,
  recordInstalledSource,
  removeSourceRecord,
  sourcesFilePath,
  updateSourceFromGithub,
} from './src/sources.js'

/** Cordis 插件名。 */
export const name = '@guoxianru/dsh-plugin-skills'

/** HTTP 路由前缀（绝对路径，无尾斜杠）。 */
export const ROUTE_PREFIX = '/dsh-plugin-skills'

/** 安装请求 JSON 的体积上限。 */
const MAX_REQUEST_BYTES = 64 * 1024

/**
 * 解析 DSH 配置根：显式 config.dshHome → $DSH_HOME → ~/.dsh。
 *
 * @param {{ dshHome?: unknown }} config
 * @returns {string}
 */
export function resolveDshHome(config = {}) {
  if (typeof config.dshHome === 'string' && config.dshHome.trim()) return path.resolve(config.dshHome.trim())
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.trim()) return path.resolve(fromEnv.trim())
  return path.join(os.homedir(), '.dsh')
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} payload
 */
function sendJson(res, status, payload) {
  if (res.headersSent) {
    try {
      res.end()
    } catch {
      /* 连接可能已断开 */
    }
    return
  }
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/**
 * 读取请求 JSON，超过上限直接报错。
 *
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<any>}
 */
async function readJsonBody(req) {
  /** @type {Buffer[]} */
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > MAX_REQUEST_BYTES) {
      const error = new Error('request body is too large')
      error.status = 413
      error.code = 'body-too-large'
      throw error
    }
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    const error = new Error('request body is not valid JSON')
    error.status = 400
    error.code = 'invalid-json'
    throw error
  }
}

/**
 * 从请求体读取代理选择（mode + url）。
 *
 * @param {any} payload
 * @returns {{ mode: 'system' | 'custom' | 'direct', url: string }}
 */
function readProxyChoice(payload) {
  const proxyInput = payload && payload.proxy && typeof payload.proxy === 'object' ? payload.proxy : {}
  return {
    mode: proxyInput.mode === 'custom' ? 'custom' : proxyInput.mode === 'direct' ? 'direct' : 'system',
    url: typeof proxyInput.url === 'string' ? proxyInput.url : '',
  }
}

/**
 * 构造 API 路由的请求处理器。
 *
 * @param {{ dshHome: string, installRoot: string, extraRoots: any[], sourcesFile: string, logger?: any }} deps
 */
export function createRequestHandler(deps) {
  const { dshHome, installRoot, extraRoots, sourcesFile, logger } = deps

  /** 安装串行化：避免并发请求同时替换同名技能目录。 */
  let installChain = Promise.resolve()
  /**
   * @template T
   * @param {() => Promise<T>} task
   * @returns {Promise<T>}
   */
  function serialize(task) {
    const run = installChain.then(task, task)
    installChain = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  return async function handle(req, res, peer) {
    const method = String(req.method ?? 'GET').toUpperCase()
    let pathname = '/'
    try {
      pathname = new URL(req.url ?? '/', 'http://dsh.invalid').pathname.replace(/\/+$/, '') || '/'
    } catch {
      sendJson(res, 400, { ok: false, error: { code: 'bad-request', message: 'invalid request URL' } })
      return
    }

    try {
      if (!peer) {
        sendJson(res, 401, { ok: false, error: { code: 'unauthorized', message: 'authentication required' } })
        return
      }

      if (pathname === `${ROUTE_PREFIX}/api/overview`) {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use GET' } })
          return
        }
        const scanned = await scanLocalSkills({ dshHome, installRoot, extraRoots })
        let systemProxy = { active: false, label: null, source: null }
        try {
          const active = await detectSystemProxy()
          if (active) systemProxy = { active: true, label: redactProxyUrl(active.url), source: active.source }
        } catch (error) {
          logger?.warn?.('[dsh-plugin-skills] could not detect the system proxy:', error)
        }
        /** @type {any[]} */
        let sources = []
        let sourceStoreError = null
        try {
          sources = (await readSourceStore(sourcesFile)).sources
        } catch (error) {
          sourceStoreError = error instanceof Error ? error.message : String(error)
          debugLog('[sources] could not read store', sourceStoreError)
        }
        sendJson(res, 200, {
          ok: true,
          ...scanned,
          systemProxy,
          sources,
          ...(sourceStoreError ? { sourceStoreError } : {}),
        })
        return
      }

      if (pathname === `${ROUTE_PREFIX}/api/install`) {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use POST' } })
          return
        }
        const payload = await readJsonBody(req)
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          sendJson(res, 400, { ok: false, error: { code: 'invalid-json', message: 'request body must be a JSON object' } })
          return
        }
        const proxyChoice = readProxyChoice(payload)

        const result = await serialize(async () => {
          debugLog('[install] request', { proxyMode: proxyChoice.mode, hasProxyUrl: proxyChoice.url.length > 0 })
          const transport = await resolveGithubFetch({ mode: proxyChoice.mode, url: proxyChoice.url, logger })
          debugLog('[install] transport', {
            via: transport.via,
            proxyLabel: transport.proxyLabel,
            proxySource: transport.proxySource,
          })
          const installed = await installFromGithub({
            input: typeof payload.url === 'string' ? payload.url : '',
            ref: typeof payload.ref === 'string' ? payload.ref : undefined,
            subdir: typeof payload.subdir === 'string' ? payload.subdir : undefined,
            overwrite: payload.overwrite === true,
            installRoot,
            fetchImpl: transport.fetchImpl,
          })
          installed.transport = {
            via: transport.via,
            proxy: transport.proxyLabel,
            source: transport.proxySource,
          }
          if (installed.installed.length > 0) {
            try {
              const record = await recordInstalledSource(sourcesFile, {
                owner: installed.repo.owner,
                repo: installed.repo.repo,
                ref: installed.repo.ref || '',
                subdir: installed.repo.subdir || '',
                skills: installed.installed.map((item) => item.name),
              })
              installed.source = record
            } catch (error) {
              installed.sourceError = error instanceof Error ? error.message : String(error)
              debugLog('[sources] could not record installed source', installed.sourceError)
            }
          }
          return installed
        })
        logger?.info?.(
          `[dsh-plugin-skills] GitHub ${result.repo.owner}/${result.repo.repo}: installed ${result.installed.length}, skipped ${result.skipped.length}`,
        )
        sendJson(res, 200, result)
        return
      }

      if (pathname === `${ROUTE_PREFIX}/api/sources/update`) {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use POST' } })
          return
        }
        const payload = await readJsonBody(req)
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          sendJson(res, 400, { ok: false, error: { code: 'invalid-json', message: 'request body must be a JSON object' } })
          return
        }
        const id = typeof payload.id === 'string' ? payload.id.trim() : ''
        if (!id) {
          sendJson(res, 400, { ok: false, error: { code: 'invalid-source-id', message: 'a source id is required' } })
          return
        }
        const proxyChoice = readProxyChoice(payload)
        const updated = await serialize(async () => {
          debugLog('[source-update] request', { id, proxyMode: proxyChoice.mode })
          const transport = await resolveGithubFetch({ mode: proxyChoice.mode, url: proxyChoice.url, logger })
          const result = await updateSourceFromGithub({
            file: sourcesFile,
            id,
            installRoot,
            fetchImpl: transport.fetchImpl,
          })
          result.transport = { via: transport.via, proxy: transport.proxyLabel, source: transport.proxySource }
          return result
        })
        logger?.info?.(
          `[dsh-plugin-skills] source ${id}: updated ${updated.changes.updated.length}, added ${updated.changes.added.length}, unchanged ${updated.changes.unchanged.length}`,
        )
        sendJson(res, 200, { ok: true, ...updated })
        return
      }

      if (pathname === `${ROUTE_PREFIX}/api/sources/remove`) {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use POST' } })
          return
        }
        const payload = await readJsonBody(req)
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          sendJson(res, 400, { ok: false, error: { code: 'invalid-json', message: 'request body must be a JSON object' } })
          return
        }
        const id = typeof payload.id === 'string' ? payload.id.trim() : ''
        if (!id) {
          sendJson(res, 400, { ok: false, error: { code: 'invalid-source-id', message: 'a source id is required' } })
          return
        }
        const removed = await serialize(() => removeSourceRecord(sourcesFile, id))
        sendJson(res, 200, { ok: true, removed })
        return
      }

      sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'unknown route' } })
    } catch (error) {
      const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 600 ? error.status : 500
      const code = typeof error?.code === 'string' ? error.code : 'internal'
      const message = error instanceof Error ? error.message : String(error)
      debugLog('[http] error', status, code, error instanceof Error ? error.stack || error.message : String(error))
      if (status >= 500) logger?.warn?.('[dsh-plugin-skills] request failed:', error)
      sendJson(res, status, { ok: false, error: { code, message } })
    }
  }
}

/**
 * 挂载 Host 插件。
 *
 * @param {any} ctx Cordis Context
 * @param {{ dshHome?: string, installRoot?: string, extraRoots?: unknown[], dataDir?: string }} [config]
 */
export function apply(ctx, config = {}) {
  const dshHome = resolveDshHome(config)
  const installRoot =
    typeof config.installRoot === 'string' && config.installRoot.trim()
      ? path.resolve(config.installRoot.trim())
      : path.join(dshHome, 'skills')
  const extraRoots = normalizeExtraRoots(config.extraRoots)
  const dataDir =
    typeof config.dataDir === 'string' && config.dataDir.trim()
      ? path.resolve(config.dataDir.trim())
      : path.join(dshHome, 'dsh-plugin-skills')
  const sourcesFile = sourcesFilePath(dataDir)

  debugLog('[host] apply', {
    dshHome,
    installRoot,
    extraRoots: extraRoots.map((root) => root.path),
    sourcesFile,
    envInstallDir: process.env.DSH_INSTALL_DIR ?? null,
    resourcesPath: process.resourcesPath ?? null,
    electron: process.versions.electron ?? null,
    node: process.versions.node ?? null,
    execPath: process.execPath,
    cwd: process.cwd(),
  })

  const handle = createRequestHandler({
    dshHome,
    installRoot,
    extraRoots,
    sourcesFile,
    get logger() {
      return ctx.logger
    },
  })

  // 插件卸载时关闭缓存下来的代理 dispatcher。
  ctx.effect(() => () => {
    void closeProxyAgents()
  }, 'dsh-plugin-skills: proxy lifecycle')

  // webServer 是可选的：CLI / headless 组合没有它时插件仍然能加载，只是不提供 HTTP 界面。
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const webServer = webCtx.webServer
      const dispose = webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        handler: (req, res, peer) => {
          handle(req, res, peer).catch((error) => {
            ctx.logger?.warn?.('[dsh-plugin-skills] unhandled request error:', error)
            sendJson(res, 500, {
              ok: false,
              error: { code: 'internal', message: error instanceof Error ? error.message : String(error) },
            })
          })
        },
      })
      ctx.logger?.info?.(`[dsh-plugin-skills] API available at ${ROUTE_PREFIX} (install root: ${installRoot})`)
      return () => {
        dispose()
      }
    }, 'dsh-plugin-skills: HTTP routes')
  })
}
