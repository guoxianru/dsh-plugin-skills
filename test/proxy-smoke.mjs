/**
 * 代理冒烟：打印检测到的系统代理，并通过选中的传输方式请求 GitHub API。
 *
 *   ELECTRON_RUN_AS_NODE=1 <electron> test/proxy-smoke.mjs [system|custom|direct] [proxy url]
 *
 * 需要 DSH_INSTALL_DIR 才能从 DSH 安装目录装载 undici。
 */
import { detectSystemProxy, resolveGithubFetch } from '../src/proxy.js'

const mode = process.argv[2] || 'system'
const url = process.argv[3] || ''

try {
  const detected = await detectSystemProxy()
  console.log('detected:', detected ? { source: detected.source, url: detected.url } : null)

  const transport = await resolveGithubFetch({ mode, url, logger: console })
  console.log('transport:', { via: transport.via, proxyLabel: transport.proxyLabel, proxySource: transport.proxySource })

  const response = await transport.fetchImpl('https://api.github.com/zen', {
    headers: { 'user-agent': 'dsh-plugin-skills' },
    signal: AbortSignal.timeout(30000),
  })
  console.log('status:', response.status, 'body:', (await response.text()).slice(0, 160))
} catch (error) {
  console.error('FAILED:', error?.code || '', error?.message || error)
  process.exitCode = 1
}
