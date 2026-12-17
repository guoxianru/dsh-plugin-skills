/**
 * 轻量诊断日志：写到系统临时目录，便于排查 Host 侧问题。
 * 不含凭据；代理地址只记录脱敏后的值。
 */
import { appendFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const DEBUG_LOG = path.join(os.tmpdir(), 'dsh-plugin-skills-debug.log')

/**
 * @param {...unknown} parts
 */
export function debugLog(...parts) {
  let line
  try {
    line = parts
      .map((part) => {
        if (typeof part === 'string') return part
        if (part instanceof Error) return part.stack || part.message
        try {
          return JSON.stringify(part)
        } catch {
          return String(part)
        }
      })
      .join(' ')
  } catch {
    line = 'log format failure'
  }
  try {
    appendFileSync(DEBUG_LOG, `${new Date().toISOString()} ${line}\n`)
  } catch {
    /* 诊断日志失败不应影响业务 */
  }
}
