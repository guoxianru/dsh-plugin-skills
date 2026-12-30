window.__ModuleLoader__.load({
  id: '@guoxianru/dsh-plugin-skills',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-plugin-skills'
    const PANEL_ID = 'dsh-plugin-skills'
    const API_BASE = '/dsh-plugin-skills/api'
    const PROXY_STORAGE_KEY = 'dsh-plugin-skills.proxy'
    const PAGE_SIZE = 60

    // ---------------------------------------------------------------------
    // 字典（zh / en 必须拥有完全相同的键）
    // ---------------------------------------------------------------------

    const zh = {
      'nav.label': '技能管理',
      'page.title': '技能管理',
      'page.lead': '扫描本地技能，或从 GitHub 仓库安装新技能到用户技能目录。',
      'page.rescan': '重新扫描',
      'page.scanning': '正在扫描',
      'stats.summary': '{skills} 个技能 · {roots} 个扫描位置',
      'search.placeholder': '搜索技能名称或描述',
      'search.aria': '搜索本地技能',
      'search.count': '显示 {shown} / {matched}',
      'search.countAll': '{total} 个技能',
      'list.title': '本地技能',
      'list.empty.title': '尚未发现本地技能',
      'list.empty.body': '把技能目录放进 {path}，或在上方粘贴一个 GitHub 仓库地址来安装。',
      'list.empty.filtered.title': '没有匹配的技能',
      'list.empty.filtered.body': '没有找到与「{query}」相关的技能。试试其它关键词，或清空搜索。',
      'list.empty.filtered.action': '清空搜索',
      'list.showMore': '显示更多（剩余 {count} 个）',
      'list.source.user': '用户技能',
      'list.source.pool': '技能池',
      'list.source.custom': '自定义目录',
      'list.badge.modelDisabled': '模型不可调用',
      'list.badge.modelOnly': '仅模型调用',
      'roots.title': '扫描位置',
      'roots.missing': '不存在',
      'roots.count': '{count} 个技能',
      'roots.installTarget': '安装目标',
      'install.title': '从 GitHub 安装',
      'install.desc': '粘贴仓库地址，自动发现其中的 SKILL.md 并复制到用户技能目录。',
      'install.label': 'GitHub 仓库地址',
      'install.placeholder': 'https://github.com/owner/repo 或 owner/repo',
      'install.button': '安装技能',
      'install.installing': '正在安装',
      'install.advanced': '更多选项',
      'install.ref': '分支或标签',
      'install.refPlaceholder': '留空使用默认分支',
      'install.subdir': '仅限子目录',
      'install.subdirPlaceholder': '例如 skills/pdf',
      'install.overwrite': '覆盖已存在的同名技能',
      'install.overwriteHint': '不勾选时会跳过已安装的同名技能。',
      'install.help': '支持仓库地址，或带 /tree/<分支>/<目录> 的 GitHub 链接。',
      'install.proxy.label': 'GitHub 网络',
      'install.proxy.system': '跟随系统代理',
      'install.proxy.systemActive': '系统代理：{proxy}',
      'install.proxy.systemInactive': '未检测到系统代理',
      'install.proxy.custom': '自定义代理',
      'install.proxy.direct': '不使用代理（直连）',
      'install.proxy.url': '代理地址',
      'install.proxy.urlPlaceholder': 'http://127.0.0.1:7890 或 socks5://127.0.0.1:1080',
      'install.proxy.hint': '代理只用于本插件的 GitHub 下载，不影响其它功能。',
      'install.proxy.customMissing': '使用自定义代理时，请填写代理地址。',
      'install.emptyUrl': '请先输入 GitHub 仓库地址。',
      'install.failed': '安装失败',
      'install.result.success': '已安装 {count} 个技能',
      'install.result.partial': '已安装 {count} 个技能，跳过 {skipped} 个',
      'install.result.none': '没有安装任何技能',
      'install.result.scanned': '找到 {count} 个 SKILL.md',
      'install.result.skippedList': '未安装的项目',
      'install.result.dest': '写入 {path}',
      'install.result.viaProxy': '经代理 {proxy}',
      'install.result.direct': '直连下载',
      'install.result.files': '{count} 个文件',
      'install.result.singleRoot': '检测到仓库根目录（或指定子目录）的 SKILL.md，已按单个技能安装。',
      'sources.title': '仓库来源',
      'sources.desc': '从 GitHub 安装时自动记录仓库。更新会重新下载并覆盖同名技能目录（包括本地修改）；移除来源不删除技能。',
      'sources.empty': '还没有仓库来源。安装技能后，来源会记录在这里。',
      'sources.count': '{count} 个来源',
      'sources.updateAll': '全部更新',
      'sources.updatingAll': '正在全部更新',
      'sources.update': '更新',
      'sources.updateHint': '重新下载并覆盖该仓库的技能（包括本地修改）',
      'sources.updating': '更新中',
      'sources.remove': '移除来源',
      'sources.refreshFailed': '已应用更改，但刷新列表失败，请点「重新扫描」重试。',
      'sources.allUpdatedFull': '全部更新完成：{updated} 个已更新，{added} 个新增，{unchanged} 个无变化，{skipped} 个被跳过，{missing} 个源中已不存在。',
      'sources.removeHint': '只移除来源记录，不删除已安装的技能。',
      'sources.defaultBranch': '默认分支',
      'sources.branch': '分支 {ref}',
      'sources.subdir': '目录 {subdir}',
      'sources.skillCount': '{count} 个技能',
      'sources.updatedAt': '上次更新 {time}',
      'sources.summary.updated': '{count} 个已更新',
      'sources.summary.added': '{count} 个新增',
      'sources.summary.unchanged': '{count} 个无变化',
      'sources.summary.upToDate': '无变化',
      'sources.summary.missing': '{count} 个源中已不存在（本地保留）',
      'sources.summary.skipped': '{count} 个被跳过',
      'sources.updateFailed': '更新失败：{message}',
      'sources.removed': '已移除来源，已安装的技能保留。',
      'sources.removeFailed': '移除来源失败：{message}',
      'sources.allUpdated': '全部更新完成：{updated} 个已更新，{added} 个新增，{unchanged} 个无变化。',
      'sources.allPartial': '已更新 {ok} 个来源，{failed} 个失败。',
      'sources.allFailed': '全部更新失败：{message}',
      'err.source-not-found': '这个仓库来源已不存在，可能已被移除。',
      'err.invalid-source-id': '缺少仓库来源标识。',
      'error.loadTitle': '无法加载本地技能',
      'error.loadHint': '请稍后重试。',
      'error.retry': '重试',
      'error.network': '无法连接 Host API，请确认插件已启用。',
      'error.generic': '操作失败，请稍后重试。',
      'err.invalid-url': '这不是有效的 GitHub 仓库地址。',
      'err.invalid-ref': '分支或标签名称无效。',
      'err.invalid-subdir': '子目录路径无效。',
      'err.not-found': '找不到这个仓库、分支或标签。',
      'err.download-failed': '无法下载仓库归档，请检查网络或代理设置。',
      'err.http-error': 'GitHub 返回了错误。',
      'err.too-large': '仓库归档过大，已停止下载。',
      'err.bad-zip': '仓库归档不是有效的 ZIP。',
      'err.zip64-unsupported': '暂不支持 ZIP64 归档。',
      'err.no-skills': '仓库中没有找到 SKILL.md。',
      'err.no-skills-in-subdir': '指定子目录中没有找到 SKILL.md。',
      'err.invalid-proxy': '自定义代理地址无效。',
      'err.proxy-unavailable': '无法使用代理：当前环境缺少代理组件。',
      'err.unauthorized': '登录状态已失效，请刷新页面后重试。',
      'err.method-not-allowed': '不支持的请求方法。',
      'err.body-too-large': '请求内容太大。',
      'err.invalid-json': '请求格式无效。',
      'err.internal': '服务器内部错误。',
      'err.not-found-route': '接口不存在，请确认插件版本。',
      'error.staleList': '刷新失败，下面显示的是上次扫描的结果。',
      'roots.error': '目录读取失败',
      'warnings.title': '{count} 个条目未解析',
      'warnings.short': '{count} 个未解析',
      'warn.root-read-failed': '无法读取目录',
      'warn.read-failed': '无法读取文件',
      'reason.missing-frontmatter': '缺少 frontmatter',
      'reason.unterminated-frontmatter': 'frontmatter 未闭合',
      'reason.invalid-name': '技能名无效',
      'reason.missing-description': '缺少 description',
      'reason.invalid-invocation-flag': '调用开关取值无效',
      'install.refreshFailed': '安装完成，但刷新本地技能列表失败。请点「重新扫描」重试。',
      'skip.entry-too-large': 'ZIP 条目过大',
      'skip.zip64-unsupported': '不支持 ZIP64 归档',
      'skip.exists': '同名技能已存在',
      'skip.invalid-skill': 'SKILL.md 无效',
      'skip.duplicate-name': '仓库内存在同名技能',
      'skip.unsafe-path': '路径不安全',
      'skip.too-many-files': '文件数量过多',
      'skip.too-large': '文件过大',
      'skip.unsupported-compression': '不支持的 ZIP 压缩方式',
      'skip.bad-zip': 'ZIP 条目损坏',
      'skip.write-failed': '写入失败',
      'skip.encrypted-entry': '加密的 ZIP 条目',
    }

    const en = {
      'nav.label': 'Skill manager',
      'page.title': 'Skill manager',
      'page.lead': 'Scan local skills, or install new ones from GitHub repositories into your user skills directory.',
      'page.rescan': 'Rescan',
      'page.scanning': 'Scanning',
      'stats.summary': '{skills} skills · {roots} scan locations',
      'search.placeholder': 'Search skill names or descriptions',
      'search.aria': 'Search local skills',
      'search.count': 'Showing {shown} / {matched}',
      'search.countAll': '{total} skills',
      'list.title': 'Local skills',
      'list.empty.title': 'No local skills yet',
      'list.empty.body': 'Put skill folders under {path}, or paste a GitHub repository address above to install one.',
      'list.empty.filtered.title': 'No matching skills',
      'list.empty.filtered.body': 'Nothing matches “{query}”. Try another keyword or clear the search.',
      'list.empty.filtered.action': 'Clear search',
      'list.showMore': 'Show more ({count} remaining)',
      'list.source.user': 'User skills',
      'list.source.pool': 'Skill pool',
      'list.source.custom': 'Custom folder',
      'list.badge.modelDisabled': 'Not model-invocable',
      'list.badge.modelOnly': 'Model-only',
      'roots.title': 'Scan locations',
      'roots.missing': 'Not present',
      'roots.count': '{count} skills',
      'roots.installTarget': 'Install target',
      'install.title': 'Install from GitHub',
      'install.desc': 'Paste a repository address to discover its SKILL.md files and copy them into your user skills directory.',
      'install.label': 'GitHub repository address',
      'install.placeholder': 'https://github.com/owner/repo or owner/repo',
      'install.button': 'Install skills',
      'install.installing': 'Installing',
      'install.advanced': 'More options',
      'install.ref': 'Branch or tag',
      'install.refPlaceholder': 'Empty uses the default branch',
      'install.subdir': 'Limit to subdirectory',
      'install.subdirPlaceholder': 'e.g. skills/pdf',
      'install.overwrite': 'Overwrite skills with the same name',
      'install.overwriteHint': 'When unchecked, existing skills with the same name are skipped.',
      'install.help': 'Accepts repository addresses and GitHub /tree/<branch>/<directory> links.',
      'install.proxy.label': 'GitHub network',
      'install.proxy.system': 'Use system proxy',
      'install.proxy.systemActive': 'System proxy: {proxy}',
      'install.proxy.systemInactive': 'No system proxy detected',
      'install.proxy.custom': 'Custom proxy',
      'install.proxy.direct': 'No proxy (direct)',
      'install.proxy.url': 'Proxy address',
      'install.proxy.urlPlaceholder': 'http://127.0.0.1:7890 or socks5://127.0.0.1:1080',
      'install.proxy.hint': 'The proxy is used only for this plugin’s GitHub downloads.',
      'install.proxy.customMissing': 'Enter a proxy address to use a custom proxy.',
      'install.emptyUrl': 'Enter a GitHub repository address first.',
      'install.failed': 'Install failed',
      'install.result.success': 'Installed {count} skills',
      'install.result.partial': 'Installed {count} skills, skipped {skipped}',
      'install.result.none': 'Nothing was installed',
      'install.result.scanned': 'Found {count} SKILL.md files',
      'install.result.skippedList': 'Not installed',
      'install.result.dest': 'Written to {path}',
      'install.result.viaProxy': 'via proxy {proxy}',
      'install.result.direct': 'downloaded directly',
      'install.result.files': '{count} files',
      'install.result.singleRoot': 'A SKILL.md exists at the repository root (or the selected subdirectory), so the whole repository is installed as one skill.',
      'sources.title': 'Repository sources',
      'sources.desc': 'Repositories installed from GitHub are recorded automatically. Updating re-downloads and overwrites same-name skill folders (including local edits); removing a source keeps the skills.',
      'sources.empty': 'No repository sources yet. Installing skills records the repository here.',
      'sources.count': '{count} sources',
      'sources.updateAll': 'Update all',
      'sources.updatingAll': 'Updating all',
      'sources.update': 'Update',
      'sources.updateHint': 'Re-download and overwrite this repository’s skills (including local changes)',
      'sources.updating': 'Updating',
      'sources.remove': 'Remove source',
      'sources.refreshFailed': 'Changes were applied, but refreshing the list failed. Use Rescan to retry.',
      'sources.allUpdatedFull': 'All sources updated: {updated} updated, {added} new, {unchanged} unchanged, {skipped} skipped, {missing} missing from repository.',
      'sources.removeHint': 'Removes the source record only; installed skills are kept.',
      'sources.defaultBranch': 'default branch',
      'sources.branch': 'branch {ref}',
      'sources.subdir': 'folder {subdir}',
      'sources.skillCount': '{count} skills',
      'sources.updatedAt': 'Last updated {time}',
      'sources.summary.updated': '{count} updated',
      'sources.summary.added': '{count} added',
      'sources.summary.unchanged': '{count} unchanged',
      'sources.summary.upToDate': 'up to date',
      'sources.summary.missing': '{count} missing from the repository (kept locally)',
      'sources.summary.skipped': '{count} skipped',
      'sources.updateFailed': 'Update failed: {message}',
      'sources.removed': 'Source removed; installed skills were kept.',
      'sources.removeFailed': 'Could not remove the source: {message}',
      'sources.allUpdated': 'All sources updated: {updated} updated, {added} new, {unchanged} unchanged.',
      'sources.allPartial': 'Updated {ok} sources; {failed} failed.',
      'sources.allFailed': 'Update all failed: {message}',
      'err.source-not-found': 'This repository source no longer exists; it may have been removed.',
      'err.invalid-source-id': 'The repository source id is missing.',
      'error.loadTitle': 'Could not load local skills',
      'error.loadHint': 'Please try again in a moment.',
      'error.retry': 'Retry',
      'error.network': 'Could not reach the Host API. Check that the plugin is enabled.',
      'error.generic': 'The operation failed. Please try again.',
      'err.invalid-url': 'That is not a valid GitHub repository address.',
      'err.invalid-ref': 'The branch or tag name is invalid.',
      'err.invalid-subdir': 'The subdirectory path is invalid.',
      'err.not-found': 'The repository, branch or tag could not be found.',
      'err.download-failed': 'Could not download the repository archive. Check your network or proxy settings.',
      'err.http-error': 'GitHub returned an error.',
      'err.too-large': 'The repository archive is too large; the download was stopped.',
      'err.bad-zip': 'The repository archive is not a valid ZIP file.',
      'err.zip64-unsupported': 'ZIP64 archives are not supported yet.',
      'err.no-skills': 'No SKILL.md was found in this repository.',
      'err.no-skills-in-subdir': 'No SKILL.md was found in the requested subdirectory.',
      'err.invalid-proxy': 'The custom proxy address is invalid.',
      'err.proxy-unavailable': 'The proxy could not be used: a proxy component is missing from this installation.',
      'err.unauthorized': 'Your session has expired. Refresh the page and try again.',
      'err.method-not-allowed': 'That request method is not supported.',
      'err.body-too-large': 'The request body is too large.',
      'err.invalid-json': 'The request body is not valid JSON.',
      'err.internal': 'Internal server error.',
      'err.not-found-route': 'The API route does not exist. Check the plugin version.',
      'error.staleList': 'Refresh failed. Showing results from the previous scan.',
      'roots.error': 'Could not read folder',
      'warnings.title': '{count} entries could not be read',
      'warnings.short': '{count} unparsed',
      'warn.root-read-failed': 'Could not read folder',
      'warn.read-failed': 'Could not read file',
      'reason.missing-frontmatter': 'Missing frontmatter',
      'reason.unterminated-frontmatter': 'Unterminated frontmatter',
      'reason.invalid-name': 'Invalid skill name',
      'reason.missing-description': 'Missing description',
      'reason.invalid-invocation-flag': 'Invalid invocation flag',
      'install.refreshFailed': 'Installed, but the local skill list could not be refreshed. Use Rescan to retry.',
      'skip.entry-too-large': 'ZIP entry too large',
      'skip.zip64-unsupported': 'ZIP64 archives are not supported',
      'skip.exists': 'A skill with this name already exists',
      'skip.invalid-skill': 'Invalid SKILL.md',
      'skip.duplicate-name': 'Duplicate skill name in the repository',
      'skip.unsafe-path': 'Unsafe path',
      'skip.too-many-files': 'Too many files',
      'skip.too-large': 'Files too large',
      'skip.unsupported-compression': 'Unsupported ZIP compression',
      'skip.bad-zip': 'Damaged ZIP entry',
      'skip.write-failed': 'Write failed',
      'skip.encrypted-entry': 'Encrypted ZIP entry',
    }

    // ---------------------------------------------------------------------
    // 小工具
    // ---------------------------------------------------------------------

    function tr(t, key, vars) {
      let text = t(key)
      if (!vars) return text
      return String(text).replace(/\{(\w+)\}/g, (whole, name) =>
        Object.prototype.hasOwnProperty.call(vars, name) && vars[name] !== undefined && vars[name] !== null
          ? String(vars[name])
          : whole,
      )
    }

    function hasText(t, key) {
      return t(key) !== key
    }

    function errorText(t, error) {
      if (!error) return ''
      const code = typeof error.code === 'string' ? error.code : 'generic'
      const key = 'err.' + code
      let text = hasText(t, key) ? t(key) : ''
      if (!text) {
        text = error.message ? String(error.message) : t('error.generic')
        return text
      }
      if ((code === 'http-error' || code === 'proxy-unavailable') && error.message) text += ' (' + error.message + ')'
      return text
    }

    function skipText(t, code) {
      const key = 'skip.' + code
      return hasText(t, key) ? t(key) : code || t('error.generic')
    }

    function reasonText(t, code) {
      const reason = 'reason.' + code
      if (hasText(t, reason)) return t(reason)
      const warning = 'warn.' + code
      if (hasText(t, warning)) return t(warning)
      return code || ''
    }

    function skipDetailText(t, item) {
      if (!item || !item.detail) return ''
      if (item.code === 'invalid-skill') return reasonText(t, item.detail)
      return item.detail
    }

    function sourceLabel(t, kind) {
      if (kind === 'user') return t('list.source.user')
      if (kind === 'pool') return t('list.source.pool')
      return t('list.source.custom')
    }

    function rootLabel(t, root) {
      if (root && typeof root.label === 'string' && root.label) return root.label
      return sourceLabel(t, root && root.kind)
    }

    function readProxyPrefs() {
      try {
        const raw = window.localStorage.getItem(PROXY_STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          const mode = parsed && ['system', 'custom', 'direct'].includes(parsed.mode) ? parsed.mode : 'system'
          const url = parsed && typeof parsed.url === 'string' ? parsed.url : ''
          return { mode, url }
        }
      } catch {
        /* 存储不可用时使用默认值 */
      }
      return { mode: 'system', url: '' }
    }

    function writeProxyPrefs(prefs) {
      try {
        window.localStorage.setItem(PROXY_STORAGE_KEY, JSON.stringify(prefs))
      } catch {
        /* 存储不可用时仅保留本次会话的设置 */
      }
    }

    async function readApiResponse(response) {
      let payload = null
      try {
        payload = await response.json()
      } catch {
        /* 非 JSON 响应按失败处理 */
      }
      if (!response.ok || !payload || payload.ok !== true) {
        const info = payload && payload.error && typeof payload.error === 'object' ? payload.error : {}
        const error = new Error(info.message || 'HTTP ' + response.status)
        error.code = typeof info.code === 'string' ? info.code : 'http-' + response.status
        throw error
      }
      return payload
    }

    async function apiOverview() {
      const response = await fetch(API_BASE + '/overview', {
        method: 'GET',
        headers: { accept: 'application/json' },
        cache: 'no-store',
      })
      return readApiResponse(response)
    }

    async function apiInstall(body) {
      const response = await fetch(API_BASE + '/install', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      return readApiResponse(response)
    }

    async function apiSourceUpdate(body) {
      const response = await fetch(API_BASE + '/sources/update', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      return readApiResponse(response)
    }

    async function apiSourceRemove(body) {
      const response = await fetch(API_BASE + '/sources/remove', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      return readApiResponse(response)
    }

    function sourceDisplayName(source) {
      return source.owner + '/' + source.repo
    }

    function formatLocalTime(value) {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return String(value)
      try {
        return date.toLocaleString()
      } catch {
        return date.toISOString()
      }
    }

    function sourceUpdateSummary(t, source, payload) {
      const changes = payload && payload.changes && typeof payload.changes === 'object' ? payload.changes : {}
      const updated = Array.isArray(changes.updated) ? changes.updated : []
      const added = Array.isArray(changes.added) ? changes.added : []
      const unchanged = Array.isArray(changes.unchanged) ? changes.unchanged : []
      const missing = Array.isArray(payload.missing) ? payload.missing : []
      const skipped = Array.isArray(payload.skipped) ? payload.skipped : []

      const parts = []
      if (updated.length > 0) parts.push(tr(t, 'sources.summary.updated', { count: updated.length }))
      if (added.length > 0) parts.push(tr(t, 'sources.summary.added', { count: added.length }))
      if (unchanged.length > 0) parts.push(tr(t, 'sources.summary.unchanged', { count: unchanged.length }))
      if (parts.length === 0) parts.push(t('sources.summary.upToDate'))
      if (missing.length > 0) parts.push(tr(t, 'sources.summary.missing', { count: missing.length }))
      if (skipped.length > 0) parts.push(tr(t, 'sources.summary.skipped', { count: skipped.length }))
      return sourceDisplayName(source) + ' — ' + parts.join(' · ')
    }

    // ---------------------------------------------------------------------
    // 小图标与组件
    // ---------------------------------------------------------------------

    function Spinner() {
      return h('span', { className: 'dps-spinner', 'aria-hidden': 'true' })
    }

    function RefreshIcon() {
      return h(
        'svg',
        {
          className: 'dps-icon',
          viewBox: '0 0 16 16',
          width: 14,
          height: 14,
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('path', {
          d: 'M13.1 8a5.1 5.1 0 1 1-1.5-3.6',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: '1.4',
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M13.4 2.6v3.1h-3.1',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: '1.4',
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function SkillsIcon({ size }) {
      const edge = typeof size === 'number' && size > 0 ? size : 16
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: edge,
          height: edge,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: '1.35',
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('path', { d: 'M8 1.9 13.1 4.5 8 7.1 2.9 4.5Z' }),
        h('path', { d: 'M2.9 7.4 8 10 13.1 7.4' }),
        h('path', { d: 'M2.9 10.3 8 12.9 13.1 10.3' }),
      )
    }

    function SkillRow({ t, skill }) {
      const badges = [
        h(
          'span',
          {
            key: 'source',
            className: 'dps-badge' + (skill.rootKind === 'user' ? ' dps-badge-user' : ''),
          },
          sourceLabel(t, skill.rootKind),
        ),
      ]
      if (skill.modelInvocable === false) {
        badges.push(h('span', { key: 'model', className: 'dps-badge' }, t('list.badge.modelDisabled')))
      }
      if (skill.userInvocable === false) {
        badges.push(h('span', { key: 'user', className: 'dps-badge' }, t('list.badge.modelOnly')))
      }

      return h(
        'li',
        { className: 'dps-skill', title: skill.path },
        h(
          'div',
          { className: 'dps-skill-body' },
          h(
            'div',
            { className: 'dps-skill-head' },
            h('span', { className: 'dps-skill-name' }, skill.name),
            h('span', { className: 'dps-skill-badges' }, badges),
            h('span', { className: 'dps-skill-rel' }, skill.relative),
          ),
          h('p', { className: 'dps-skill-desc', title: skill.description }, skill.description),
        ),
      )
    }

    function RootsInfo({ t, data }) {
      const roots = Array.isArray(data.roots) ? data.roots : []
      const present = roots.filter((root) => root.exists).length
      return h(
        'details',
        { className: 'dps-roots' },
        h(
          'summary',
          { className: 'dps-roots-summary' },
          t('roots.title'),
          ' ',
          h('span', { className: 'dps-muted' }, '(' + present + '/' + roots.length + ')'),
        ),
        h(
          'ul',
          { className: 'dps-roots-list' },
          roots.map((root) =>
            h(
              'li',
              { key: root.id, className: 'dps-root' },
              h(
                'span',
                { className: 'dps-badge' + (root.kind === 'user' ? ' dps-badge-user' : '') },
                rootLabel(t, root),
              ),
              h('code', { className: 'dps-root-path', title: root.path }, root.path),
              root.error
                ? h('span', { className: 'dps-root-state dps-warning-text', title: root.error }, t('roots.error'))
                : h(
                    'span',
                    { className: 'dps-muted dps-root-state' },
                    root.exists ? tr(t, 'roots.count', { count: root.count }) : t('roots.missing'),
                  ),
            ),
          ),
        ),
      )
    }

    function WarningsInfo({ t, data }) {
      const warnings = Array.isArray(data.warnings) ? data.warnings : []
      const count = typeof data.warningCount === 'number' ? data.warningCount : warnings.length
      if (count === 0) return null
      return h(
        'details',
        { className: 'dps-roots dps-warnings' },
        h('summary', { className: 'dps-roots-summary' }, tr(t, 'warnings.title', { count })),
        h(
          'ul',
          { className: 'dps-warning-list' },
          warnings.map((warning, index) =>
            h(
              'li',
              { key: index, className: 'dps-warning-item' },
              h('code', { className: 'dps-warning-path', title: warning.path }, warning.path),
              ' — ',
              h('span', {}, reasonText(t, warning.code) || t('warn.read-failed')),
              warning.detail ? h('span', { className: 'dps-muted' }, ' (' + warning.detail + ')') : null,
            ),
          ),
        ),
      )
    }

    function SkipList({ t, skipped }) {
      if (!skipped || skipped.length === 0) return null
      return h(
        'ul',
        { className: 'dps-skip-list' },
        skipped.map((item, index) =>
          h(
            'li',
            { key: item.name + ':' + index, className: 'dps-skip-item' },
            h('code', { className: 'dps-skip-name' }, item.name || item.dir || '?'),
            ' — ',
            h('span', {}, skipText(t, item.code)),
            skipDetailText(t, item) ? h('span', { className: 'dps-muted' }, ' (' + skipDetailText(t, item) + ')') : null,
          ),
        ),
      )
    }

    function InstallResult({ t, result, installRoot, refreshFailed }) {
      const installed = Array.isArray(result.installed) ? result.installed : []
      const skipped = Array.isArray(result.skipped) ? result.skipped : []
      const count = installed.length
      const title =
        count > 0
          ? skipped.length > 0
            ? tr(t, 'install.result.partial', { count, skipped: skipped.length })
            : tr(t, 'install.result.success', { count })
          : t('install.result.none')

      const transport = result.transport && typeof result.transport === 'object' ? result.transport : null
      const viaProxy = transport && transport.via === 'proxy' && transport.proxy

      return h(
        'div',
        {
          className: 'dps-result ' + (count > 0 ? 'dps-result-success' : 'dps-result-warn'),
          role: 'status',
          'aria-live': 'polite',
        },
        h(
          'div',
          { className: 'dps-result-head' },
          h('strong', { className: 'dps-result-title' }, title),
          h('span', { className: 'dps-result-meta' }, tr(t, 'install.result.scanned', { count: result.scanned || 0 })),
        ),
        result.single === true
          ? h('p', { className: 'dps-result-message dps-result-note' }, t('install.result.singleRoot'))
          : null,
        count > 0
          ? h(
              'ul',
              { className: 'dps-chips' },
              installed.map((item) =>
                h(
                  'li',
                  { key: item.name, className: 'dps-chip', title: item.path + ' · ' + tr(t, 'install.result.files', { count: item.files }) },
                  item.name,
                ),
              ),
            )
          : null,
        skipped.length > 0
          ? count > 0
            ? h(
                'details',
                { className: 'dps-skips' },
                h('summary', {}, tr(t, 'install.result.skippedList') + ' · ' + skipped.length),
                h(SkipList, { t, skipped }),
              )
            : h(SkipList, { t, skipped })
          : null,
        refreshFailed
          ? h('p', { className: 'dps-result-message', role: 'alert' }, t('install.refreshFailed'))
          : null,
        h(
          'div',
          { className: 'dps-result-foot' },
          viaProxy ? h('span', { className: 'dps-badge' }, tr(t, 'install.result.viaProxy', { proxy: transport.proxy })) : null,
          installRoot ? h('span', { className: 'dps-muted dps-result-dest', title: installRoot }, tr(t, 'install.result.dest', { path: installRoot })) : null,
        ),
      )
    }

    function SourcesSection({ t, sources, busyIds, busyAll, activeId, notice, onUpdate, onUpdateAll, onRemove }) {
      const count = sources.length
      const anyBusy = busyAll || Object.keys(busyIds).length > 0

      return h(
        'section',
        { className: 'dps-card dps-sources', 'aria-labelledby': 'dps-sources-title' },
        h(
          'div',
          { className: 'dps-list-head' },
          h(
            'div',
            { className: 'dps-sources-heading' },
            h('h2', { id: 'dps-sources-title', className: 'dps-card-title' }, t('sources.title')),
            count > 0 ? h('span', { className: 'dps-list-meta' }, tr(t, 'sources.count', { count })) : null,
          ),
          count > 0
            ? h(
                'button',
                { type: 'button', className: 'dps-button', onClick: onUpdateAll, disabled: anyBusy },
                busyAll ? h(Spinner) : null,
                h('span', {}, busyAll ? t('sources.updatingAll') : t('sources.updateAll')),
              )
            : null,
        ),
        h('p', { className: 'dps-card-desc dps-sources-desc' }, t('sources.desc')),

        notice
          ? h(
              'div',
              {
                className:
                  'dps-result ' +
                  (notice.tone === 'error'
                    ? 'dps-result-error'
                    : notice.tone === 'warn'
                      ? 'dps-result-warn'
                      : 'dps-result-success'),
                role: 'status',
                'aria-live': 'polite',
              },
              h('p', { className: 'dps-source-notice' }, notice.text),
            )
          : null,

        count === 0
          ? h('p', { className: 'dps-hint dps-sources-empty' }, t('sources.empty'))
          : h(
              'ul',
              { className: 'dps-source-list' },
              sources.map((source) => {
                const busy = Boolean(busyIds[source.id]) || (busyAll && activeId === source.id)
                const branch = source.ref
                  ? tr(t, 'sources.branch', { ref: source.ref })
                  : t('sources.defaultBranch')
                const skillNames = Array.isArray(source.skills) ? source.skills : []
                return h(
                  'li',
                  { key: source.id, className: 'dps-source' },
                  h(
                    'div',
                    { className: 'dps-source-main' },
                    h(
                      'div',
                      { className: 'dps-source-title' },
                      h(
                        'span',
                        {
                          className: 'dps-source-repo',
                          title: 'https://github.com/' + source.owner + '/' + source.repo,
                        },
                        sourceDisplayName(source),
                      ),
                      h('span', { className: 'dps-badge' }, branch),
                      source.subdir
                        ? h('span', { className: 'dps-badge' }, tr(t, 'sources.subdir', { subdir: source.subdir }))
                        : null,
                    ),
                    h(
                      'div',
                      { className: 'dps-source-skills' },
                      skillNames.map((name) => h('code', { key: name, className: 'dps-chip dps-chip-small' }, name)),
                    ),
                    h(
                      'div',
                      { className: 'dps-source-foot dps-muted' },
                      tr(t, 'sources.skillCount', { count: skillNames.length }),
                      ' · ',
                      tr(t, 'sources.updatedAt', { time: formatLocalTime(source.updatedAt) }),
                    ),
                  ),
                  h(
                    'div',
                    { className: 'dps-source-actions' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dps-button',
                        title: t('sources.updateHint'),
                        onClick: () => onUpdate(source),
                        disabled: anyBusy,
                        'aria-busy': busy ? 'true' : 'false',
                      },
                      busy ? h(Spinner) : null,
                      h('span', {}, busy ? t('sources.updating') : t('sources.update')),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dps-button dps-button-quiet',
                        onClick: () => onRemove(source),
                        disabled: anyBusy,
                        title: t('sources.removeHint'),
                      },
                      t('sources.remove'),
                    ),
                  ),
                )
              }),
            ),
      )
    }

    // ---------------------------------------------------------------------
    // 页面
    // ---------------------------------------------------------------------

    function SkillsPage({ t }) {
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState(null)
      const [query, setQuery] = useState('')
      const [limit, setLimit] = useState(PAGE_SIZE)

      const [url, setUrl] = useState('')
      const [ref, setRef] = useState('')
      const [subdir, setSubdir] = useState('')
      const [overwrite, setOverwrite] = useState(false)
      const [proxyPrefs, setProxyPrefs] = useState(readProxyPrefs)
      const [advancedOpen, setAdvancedOpen] = useState(false)

      const [installing, setInstalling] = useState(false)
      const [installError, setInstallError] = useState(null)
      const [installResult, setInstallResult] = useState(null)
      const [installRefreshFailed, setInstallRefreshFailed] = useState(false)

      const [sourceBusyIds, setSourceBusyIds] = useState({})
      const [sourceBusyAll, setSourceBusyAll] = useState(false)
      const [sourceActiveId, setSourceActiveId] = useState(null)
      const [sourceNotice, setSourceNotice] = useState(null)

      const loadSeq = useRef(0)
      const installSeq = useRef(0)
      const urlRef = useRef(null)
      const proxyUrlRef = useRef(null)

      const load = useCallback(async () => {
        const seq = ++loadSeq.current
        setLoading(true)
        setLoadError(null)
        try {
          const payload = await apiOverview()
          if (seq !== loadSeq.current) return false
          setData(payload)
          return true
        } catch (error) {
          if (seq === loadSeq.current) {
            setLoadError({ code: error && error.code ? error.code : 'network', message: error && error.message ? error.message : String(error) })
          }
          return false
        } finally {
          if (seq === loadSeq.current) setLoading(false)
        }
      }, [])

      useEffect(() => {
        load()
        return () => {
          loadSeq.current++
          installSeq.current++
        }
      }, [load])

      useEffect(() => {
        writeProxyPrefs(proxyPrefs)
      }, [proxyPrefs])

      useEffect(() => {
        setLimit(PAGE_SIZE)
      }, [query])

      const skills = data && Array.isArray(data.skills) ? data.skills : []
      const roots = data && Array.isArray(data.roots) ? data.roots : []
      const presentRoots = roots.filter((root) => root.exists).length
      const systemProxy = data && data.systemProxy && typeof data.systemProxy === 'object' ? data.systemProxy : null
      const installRoot = data && typeof data.installRoot === 'string' ? data.installRoot : ''
      const sources = data && Array.isArray(data.sources) ? data.sources : []

      const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        if (!q) return skills
        return skills.filter((skill) => {
          const haystack = [skill.name, skill.description, skill.whenToUse, skill.relative].filter(Boolean).join('\n').toLowerCase()
          return haystack.includes(q)
        })
      }, [skills, query])

      const visible = filtered.slice(0, limit)
      const remaining = Math.max(0, filtered.length - visible.length)

      function chooseProxyMode(mode) {
        setProxyPrefs((prefs) => ({ ...prefs, mode }))
      }

      function changeProxyUrl(value) {
        setProxyPrefs((prefs) => ({ ...prefs, url: value }))
      }

      function proxyChoice() {
        return proxyPrefs.mode === 'custom'
          ? { mode: 'custom', url: proxyPrefs.url.trim() }
          : { mode: proxyPrefs.mode === 'direct' ? 'direct' : 'system' }
      }

      async function onSubmit(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (installing) return

        const trimmedUrl = url.trim()
        if (!trimmedUrl) {
          setInstallError({ code: 'empty-url' })
          setInstallResult(null)
          setInstallRefreshFailed(false)
          if (urlRef.current && typeof urlRef.current.focus === 'function') urlRef.current.focus()
          return
        }
        if (proxyPrefs.mode === 'custom' && !proxyPrefs.url.trim()) {
          setInstallError({ code: 'custom-proxy-missing' })
          setInstallResult(null)
          setInstallRefreshFailed(false)
          setAdvancedOpen(true)
          if (proxyUrlRef.current && typeof proxyUrlRef.current.focus === 'function') proxyUrlRef.current.focus()
          return
        }

        const seq = ++installSeq.current
        setInstalling(true)
        setInstallError(null)
        setInstallResult(null)
        setInstallRefreshFailed(false)
        setSourceNotice(null)
        try {
          const payload = await apiInstall({
            url: trimmedUrl,
            ref: ref.trim() || undefined,
            subdir: subdir.trim() || undefined,
            overwrite,
            proxy: proxyChoice(),
          })
          if (seq !== installSeq.current) return
          setInstallResult(payload)
          const refreshed = await load()
          if (seq === installSeq.current) setInstallRefreshFailed(!refreshed)
        } catch (error) {
          if (seq === installSeq.current) {
            setInstallError({ code: error && error.code ? error.code : 'network', message: error && error.message ? error.message : String(error) })
          }
        } finally {
          if (seq === installSeq.current) setInstalling(false)
        }
      }

      function clearSearch() {
        setQuery('')
      }

      function setSourceBusy(id, busy) {
        setSourceBusyIds((prev) => {
          const next = { ...prev }
          if (busy) next[id] = true
          else delete next[id]
          return next
        })
      }

      async function handleSourceUpdate(source) {
        if (sourceBusyAll || sourceBusyIds[source.id]) return
        setSourceNotice(null)
        setSourceBusy(source.id, true)
        try {
          const payload = await apiSourceUpdate({ id: source.id, proxy: proxyChoice() })
          const hasIssues =
            (Array.isArray(payload.skipped) && payload.skipped.length > 0) ||
            (Array.isArray(payload.missing) && payload.missing.length > 0)
          if (payload.source && payload.source.id) {
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    sources: (prev.sources || []).map((item) =>
                      item.id === payload.source.id ? payload.source : item,
                    ),
                  }
                : prev,
            )
          }
          const refreshed = await load()
          const text =
            sourceUpdateSummary(t, source, payload) + (refreshed ? '' : ' — ' + t('sources.refreshFailed'))
          setSourceNotice({ tone: refreshed ? (hasIssues ? 'warn' : 'success') : 'warn', text })
        } catch (error) {
          setSourceNotice({ tone: 'error', text: tr(t, 'sources.updateFailed', { message: errorText(t, error) }) })
        } finally {
          setSourceBusy(source.id, false)
        }
      }

      async function handleSourceUpdateAll() {
        if (sourceBusyAll || sources.length === 0) return
        setSourceNotice(null)
        setSourceBusyAll(true)
        let updated = 0
        let added = 0
        let unchanged = 0
        let skipped = 0
        let missing = 0
        let ok = 0
        const failures = []
        const updatedRecords = []
        try {
          for (const source of sources.slice()) {
            setSourceActiveId(source.id)
            try {
              const payload = await apiSourceUpdate({ id: source.id, proxy: proxyChoice() })
              const changes = payload && payload.changes && typeof payload.changes === 'object' ? payload.changes : {}
              updated += Array.isArray(changes.updated) ? changes.updated.length : 0
              added += Array.isArray(changes.added) ? changes.added.length : 0
              unchanged += Array.isArray(changes.unchanged) ? changes.unchanged.length : 0
              skipped += Array.isArray(payload.skipped) ? payload.skipped.length : 0
              missing += Array.isArray(payload.missing) ? payload.missing.length : 0
              if (payload.source && payload.source.id) updatedRecords.push(payload.source)
              ok += 1
            } catch (error) {
              failures.push(sourceDisplayName(source) + ': ' + errorText(t, error))
            }
          }
          if (updatedRecords.length > 0) {
            setData((prev) => {
              if (!prev) return prev
              const byId = new Map(updatedRecords.map((record) => [record.id, record]))
              return { ...prev, sources: (prev.sources || []).map((item) => byId.get(item.id) || item) }
            })
          }
          const refreshed = await load()
          if (failures.length === 0) {
            const clean = skipped === 0 && missing === 0
            const text =
              tr(t, 'sources.allUpdatedFull', { updated, added, unchanged, skipped, missing }) +
              (refreshed ? '' : ' — ' + t('sources.refreshFailed'))
            setSourceNotice({ tone: clean && refreshed ? 'success' : 'warn', text })
          } else {
            setSourceNotice({
              tone: 'error',
              text:
                tr(t, 'sources.allPartial', { ok, failed: failures.length }) +
                ' ' +
                failures.join('; ') +
                (refreshed ? '' : ' — ' + t('sources.refreshFailed')),
            })
          }
        } finally {
          setSourceBusyAll(false)
          setSourceActiveId(null)
        }
      }

      async function handleSourceRemove(source) {
        if (sourceBusyAll || sourceBusyIds[source.id]) return
        setSourceNotice(null)
        setSourceBusy(source.id, true)
        try {
          await apiSourceRemove({ id: source.id })
          setData((prev) =>
            prev ? { ...prev, sources: (prev.sources || []).filter((item) => item.id !== source.id) } : prev,
          )
          const refreshed = await load()
          setSourceNotice({
            tone: refreshed ? 'success' : 'warn',
            text: t('sources.removed') + (refreshed ? '' : ' ' + t('sources.refreshFailed')),
          })
        } catch (error) {
          setSourceNotice({ tone: 'error', text: tr(t, 'sources.removeFailed', { message: errorText(t, error) }) })
        } finally {
          setSourceBusy(source.id, false)
        }
      }

      const proxyHint =
        proxyPrefs.mode === 'system'
          ? systemProxy && systemProxy.active && systemProxy.label
            ? tr(t, 'install.proxy.systemActive', { proxy: systemProxy.label })
            : t('install.proxy.systemInactive')
          : null

      const urlInvalid = installError && installError.code === 'empty-url'
      const proxyUrlInvalid = installError && installError.code === 'custom-proxy-missing'

      return h(
        'div',
        { className: 'dps-root' },
        h(
          'div',
          { className: 'dps-page' },
          h(
            'header',
            { className: 'dps-head' },
            h(
              'div',
              { className: 'dps-head-text' },
              h('h1', { className: 'dps-title' }, t('page.title')),
              h('p', { className: 'dps-lead' }, t('page.lead')),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dps-button',
                onClick: load,
                disabled: loading,
                'aria-busy': loading ? 'true' : 'false',
              },
              loading ? h(Spinner) : h(RefreshIcon),
              h('span', {}, loading ? t('page.scanning') : t('page.rescan')),
            ),
          ),

          h(
            'section',
            { className: 'dps-card dps-install', 'aria-labelledby': 'dps-install-title' },
            h(
              'div',
              { className: 'dps-card-head' },
              h('h2', { id: 'dps-install-title', className: 'dps-card-title' }, t('install.title')),
              h('p', { className: 'dps-card-desc' }, t('install.desc')),
            ),
            h(
              'form',
              { className: 'dps-form', onSubmit, noValidate: true },
              h('label', { className: 'dps-label', htmlFor: 'dps-install-url' }, t('install.label')),
              h(
                'div',
                { className: 'dps-install-row' },
                h('input', {
                  id: 'dps-install-url',
                  ref: urlRef,
                  className: 'dps-input',
                  type: 'text',
                  value: url,
                  placeholder: t('install.placeholder'),
                  autoComplete: 'off',
                  spellCheck: 'false',
                  disabled: installing,
                  'aria-invalid': urlInvalid ? 'true' : undefined,
                  'aria-describedby': urlInvalid ? 'dps-url-hint dps-url-error' : 'dps-url-hint',
                  onChange: (event) => {
                    setUrl(event.target.value)
                    if (installError && installError.code === 'empty-url') setInstallError(null)
                  },
                }),
                h(
                  'button',
                  {
                    type: 'submit',
                    className: 'dps-button dps-primary',
                    disabled: installing,
                    'aria-busy': installing ? 'true' : 'false',
                  },
                  installing ? h(Spinner) : null,
                  h('span', {}, installing ? t('install.installing') : t('install.button')),
                ),
              ),
              h('p', { className: 'dps-hint', id: 'dps-url-hint' }, t('install.help')),
              urlInvalid
                ? h('p', { id: 'dps-url-error', className: 'dps-field-error', role: 'alert' }, t('install.emptyUrl'))
                : null,

              h(
                'details',
                {
                  className: 'dps-details',
                  open: advancedOpen,
                  onToggle: (event) => setAdvancedOpen(event.currentTarget.open),
                },
                h('summary', { className: 'dps-details-summary' }, t('install.advanced')),
                h(
                  'div',
                  { className: 'dps-advanced' },
                  h(
                    'label',
                    { className: 'dps-field' },
                    h('span', { className: 'dps-field-label' }, t('install.ref')),
                    h('input', {
                      className: 'dps-input',
                      type: 'text',
                      value: ref,
                      placeholder: t('install.refPlaceholder'),
                      autoComplete: 'off',
                      spellCheck: 'false',
                      disabled: installing,
                      onChange: (event) => setRef(event.target.value),
                    }),
                  ),
                  h(
                    'label',
                    { className: 'dps-field' },
                    h('span', { className: 'dps-field-label' }, t('install.subdir')),
                    h('input', {
                      className: 'dps-input',
                      type: 'text',
                      value: subdir,
                      placeholder: t('install.subdirPlaceholder'),
                      autoComplete: 'off',
                      spellCheck: 'false',
                      disabled: installing,
                      onChange: (event) => setSubdir(event.target.value),
                    }),
                  ),
                  h(
                    'label',
                    { className: 'dps-field' },
                    h('span', { className: 'dps-field-label' }, t('install.proxy.label')),
                    h(
                      'select',
                      {
                        className: 'dps-input dps-select',
                        value: proxyPrefs.mode,
                        disabled: installing,
                        onChange: (event) => chooseProxyMode(event.target.value),
                      },
                      h('option', { value: 'system' }, t('install.proxy.system')),
                      h('option', { value: 'custom' }, t('install.proxy.custom')),
                      h('option', { value: 'direct' }, t('install.proxy.direct')),
                    ),
                  ),
                  proxyPrefs.mode === 'custom'
                    ? h(
                        'label',
                        { className: 'dps-field' },
                        h('span', { className: 'dps-field-label' }, t('install.proxy.url')),
                        h('input', {
                          id: 'dps-proxy-url',
                          ref: proxyUrlRef,
                          className: 'dps-input',
                          type: 'text',
                          value: proxyPrefs.url,
                          placeholder: t('install.proxy.urlPlaceholder'),
                          autoComplete: 'off',
                          spellCheck: 'false',
                          disabled: installing,
                          'aria-invalid': proxyUrlInvalid ? 'true' : undefined,
                          'aria-describedby': proxyUrlInvalid ? 'dps-proxy-hint dps-proxy-error' : 'dps-proxy-hint',
                          onChange: (event) => {
                            changeProxyUrl(event.target.value)
                            if (installError && installError.code === 'custom-proxy-missing') setInstallError(null)
                          },
                        }),
                        proxyUrlInvalid
                          ? h(
                              'span',
                              { id: 'dps-proxy-error', className: 'dps-field-error', role: 'alert' },
                              t('install.proxy.customMissing'),
                            )
                          : null,
                      )
                    : null,
                ),
                proxyHint ? h('p', { className: 'dps-hint' }, proxyHint) : null,
                h('p', { className: 'dps-hint', id: 'dps-proxy-hint' }, t('install.proxy.hint')),
                h(
                  'label',
                  { className: 'dps-check' },
                  h('input', {
                    type: 'checkbox',
                    checked: overwrite,
                    disabled: installing,
                    onChange: (event) => setOverwrite(event.target.checked),
                  }),
                  h('span', {}, t('install.overwrite')),
                ),
                h('p', { className: 'dps-hint dps-hint-after' }, t('install.overwriteHint')),
              ),
            ),

            installError && !urlInvalid && !proxyUrlInvalid
              ? h(
                  'div',
                  { className: 'dps-result dps-result-error', role: 'alert' },
                  h('strong', { className: 'dps-result-title' }, t('install.failed')),
                  h('p', { className: 'dps-result-message' }, errorText(t, installError)),
                )
              : null,

            installResult
              ? h(InstallResult, { t, result: installResult, installRoot, refreshFailed: installRefreshFailed })
              : null,
          ),

          data
            ? h(SourcesSection, {
                t,
                sources,
                busyIds: sourceBusyIds,
                busyAll: sourceBusyAll,
                activeId: sourceActiveId,
                notice: sourceNotice,
                onUpdate: handleSourceUpdate,
                onUpdateAll: handleSourceUpdateAll,
                onRemove: handleSourceRemove,
              })
            : null,

          h(
            'section',
            { className: 'dps-card dps-list', 'aria-labelledby': 'dps-list-title' },
            h(
              'div',
              { className: 'dps-list-head' },
              h('h2', { id: 'dps-list-title', className: 'dps-card-title' }, t('list.title')),
              data
                ? h(
                    'span',
                    { className: 'dps-list-meta' },
                    tr(t, 'stats.summary', { skills: skills.length, roots: presentRoots }) +
                      (data.warningCount > 0 ? ' · ' + tr(t, 'warnings.short', { count: data.warningCount }) : ''),
                  )
                : null,
            ),

            data
              ? h(
                  'div',
                  { className: 'dps-search-row' },
                  h('input', {
                    className: 'dps-input dps-search',
                    type: 'search',
                    value: query,
                    placeholder: t('search.placeholder'),
                    'aria-label': t('search.aria'),
                    spellCheck: 'false',
                    onChange: (event) => setQuery(event.target.value),
                  }),
                  h(
                    'span',
                    { className: 'dps-muted dps-search-count' },
                    query.trim()
                      ? tr(t, 'search.count', { shown: visible.length, matched: filtered.length })
                      : tr(t, 'search.countAll', { total: skills.length }),
                  ),
                )
              : null,

            data && loadError
              ? h(
                  'div',
                  { className: 'dps-inline-error dps-list-alert', role: 'alert' },
                  h('span', {}, t('error.staleList') + ' ' + errorText(t, loadError) + ' '),
                  h(
                    'button',
                    { type: 'button', className: 'dps-link-button', onClick: load },
                    t('error.retry'),
                  ),
                )
              : null,

            loadError && !data
              ? h(
                  'div',
                  { className: 'dps-state', role: 'alert' },
                  h('p', { className: 'dps-state-title' }, t('error.loadTitle')),
                  h('p', { className: 'dps-state-text' }, errorText(t, loadError)),
                  h(
                    'button',
                    { type: 'button', className: 'dps-button dps-state-action', onClick: load },
                    t('error.retry'),
                  ),
                )
              : null,

            !data && loading
              ? h(
                  'div',
                  { className: 'dps-state', role: 'status' },
                  h('p', { className: 'dps-state-title' }, h(Spinner), ' ', t('page.scanning') + '…'),
                )
              : null,

            data && skills.length === 0
              ? h(
                  'div',
                  { className: 'dps-state' },
                  h('p', { className: 'dps-state-title' }, t('list.empty.title')),
                  h('p', { className: 'dps-state-text' }, tr(t, 'list.empty.body', { path: data.installRoot })),
                )
              : null,

            data && skills.length > 0 && filtered.length === 0
              ? h(
                  'div',
                  { className: 'dps-state' },
                  h('p', { className: 'dps-state-title' }, t('list.empty.filtered.title')),
                  h('p', { className: 'dps-state-text' }, tr(t, 'list.empty.filtered.body', { query: query.trim() })),
                  h(
                    'button',
                    { type: 'button', className: 'dps-button dps-state-action', onClick: clearSearch },
                    t('list.empty.filtered.action'),
                  ),
                )
              : null,

            data && visible.length > 0
              ? h(
                  'ul',
                  { className: 'dps-skill-list' },
                  visible.map((skill) => h(SkillRow, { key: skill.root + ':' + skill.path, t, skill })),
                )
              : null,

            data && remaining > 0
              ? h(
                  'div',
                  { className: 'dps-more' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dps-button',
                      onClick: () => setLimit((value) => value + PAGE_SIZE),
                    },
                    tr(t, 'list.showMore', { count: remaining }),
                  ),
                )
              : null,

            data
              ? h(
                  'div',
                  { className: 'dps-list-foot' },
                  h(RootsInfo, { t, data }),
                  h(WarningsInfo, { t, data }),
                )
              : null,
          ),
        ),
      )
    }

    // ---------------------------------------------------------------------
    // 样式（仅使用 --dsw-alias-* 主题变量；卸载时移除）
    // ---------------------------------------------------------------------

    const CSS = `
.dps-root {
  box-sizing: border-box;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.5;
}
.dps-root *, .dps-root *::before, .dps-root *::after { box-sizing: border-box; }
.dps-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: 28px clamp(20px, 4vw, 48px) 56px;
  min-height: 100%;
}
html[data-platform='darwin'] .dps-page {
  padding-top: calc(28px + var(--dsh-frame-top-clearance, 0px));
  padding-left: calc(clamp(20px, 4vw, 48px) + var(--dsh-frame-leading-clearance, 0px));
}
.dps-root h1, .dps-root h2, .dps-root p { margin: 0; }
.dps-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.dps-head-text { min-width: 0; }
.dps-title { font-size: 20px; font-weight: 500; line-height: 28px; }
.dps-lead { margin-top: 6px !important; max-width: 620px; font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.dps-card {
  background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
}
.dps-install { padding: 18px clamp(16px, 2.4vw, 24px) 20px; }
.dps-card-head { display: flex; flex-direction: column; gap: 4px; }
.dps-card-title { font-size: 15px; font-weight: 600; line-height: 22px; }
.dps-card-desc { font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.dps-label { display: block; margin: 16px 0 6px; font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.dps-form { min-width: 0; }
.dps-install-row { display: flex; gap: 8px; align-items: stretch; }
.dps-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.4;
  outline: none;
}
.dps-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.7; }
.dps-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dps-input:disabled { opacity: 0.6; }
.dps-select { flex: 1 1 auto; padding-right: 4px; cursor: pointer; }
.dps-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: none;
  height: 34px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}
.dps-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.dps-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dps-button:disabled { opacity: 0.55; cursor: default; }
.dps-primary { border-color: var(--dsw-alias-label-primary); background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-base); }
.dps-primary:hover:not(:disabled) { background: var(--dsw-alias-label-primary); opacity: 0.88; }
.dps-icon { flex: none; }
.dps-hint { margin-top: 8px !important; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.dps-muted { color: var(--dsw-alias-label-secondary); }
.dps-details { margin-top: 12px; }
.dps-details-summary { width: fit-content; cursor: pointer; font-size: 12px; color: var(--dsw-alias-label-secondary); user-select: none; }
.dps-details-summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 4px; }
.dps-advanced { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.dps-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dps-field-label { font-size: 12px; }
.dps-check { display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 12.5px; cursor: pointer; }
.dps-check input { width: 14px; height: 14px; margin: 0; accent-color: var(--dsw-alias-brand-primary); }
.dps-hint-after { margin-top: 4px !important; }
.dps-result { margin-top: 14px; padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; font-size: 12.5px; line-height: 1.55; }
.dps-result-success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent); }
.dps-result-warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent); }
.dps-result-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); }
.dps-result-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 12px; }
.dps-result-title { font-size: 13px; font-weight: 600; }
.dps-result-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dps-result-message { margin-top: 4px !important; color: var(--dsw-alias-state-error-primary); }
.dps-result-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 8px; font-size: 12px; }
.dps-result-dest { overflow-wrap: anywhere; }
.dps-chips { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 0; padding: 0; }
.dps-chip { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; background: var(--dsw-alias-bg-base); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; }
.dps-skips { margin-top: 8px; }
.dps-skips summary { cursor: pointer; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dps-skip-list { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 3px; font-size: 12px; }
.dps-skip-item { overflow-wrap: anywhere; }
.dps-skip-name { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; }
.dps-list { overflow: hidden; }
.dps-list-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; padding: 16px clamp(16px, 2.4vw, 24px) 0; }
.dps-list-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dps-search-row { display: flex; align-items: center; gap: 12px; padding: 12px clamp(16px, 2.4vw, 24px) 8px; }
.dps-search { flex: 1 1 auto; height: 34px; }
.dps-search-count { flex: none; white-space: nowrap; font-size: 12px; }
.dps-skill-list { list-style: none; margin: 0; padding: 0 8px 6px; }
.dps-skill { padding: 11px 12px; border-radius: 8px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dps-skill:first-child { border-top-color: transparent; }
.dps-skill:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); }
.dps-skill-body { min-width: 0; }
.dps-skill-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; }
.dps-skill-name { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.dps-skill-badges { display: inline-flex; flex-wrap: wrap; gap: 4px; }
.dps-badge { display: inline-flex; align-items: center; height: 19px; padding: 0 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1; white-space: nowrap; }
.dps-badge-user { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); color: var(--dsw-alias-brand-primary); }
.dps-skill-rel { margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 45%; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dps-skill-desc { margin-top: 4px !important; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 12.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.dps-more { display: flex; justify-content: center; padding: 4px 16px 14px; }
.dps-list-foot { padding: 4px clamp(16px, 2.4vw, 24px) 16px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dps-sources { padding-bottom: 4px; }
.dps-sources > .dps-result { margin-left: clamp(16px, 2.4vw, 24px); margin-right: clamp(16px, 2.4vw, 24px); }
.dps-sources-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; min-width: 0; }
.dps-sources-desc { padding: 0 clamp(16px, 2.4vw, 24px); margin-top: 4px !important; }
.dps-sources-empty { padding: 0 clamp(16px, 2.4vw, 24px) 12px; margin-top: 10px !important; }
.dps-source-notice { margin: 0 !important; overflow-wrap: anywhere; }
.dps-source-list { list-style: none; margin: 0; padding: 0 8px 6px; }
.dps-source { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 11px 12px; border-radius: 8px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dps-source:first-child { border-top-color: transparent; }
.dps-source:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); }
.dps-source-main { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.dps-source-title { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.dps-source-repo { font-size: 13px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.dps-source-skills { display: flex; flex-wrap: wrap; gap: 4px 6px; }
.dps-chip-small { height: 19px; padding: 0 6px; font-size: 11px; }
.dps-source-foot { font-size: 11.5px; }
.dps-source-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; }
.dps-button-quiet { border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary); }
.dps-button-quiet:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.dps-result-note { color: var(--dsw-alias-label-secondary) !important; }
.dps-roots { margin-top: 10px; }
.dps-roots-summary { width: fit-content; cursor: pointer; font-size: 12px; color: var(--dsw-alias-label-secondary); user-select: none; }
.dps-roots-summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 4px; }
.dps-roots-list { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.dps-root { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 12px; }
.dps-root-path { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.dps-root-state { font-size: 11.5px; }
.dps-state { padding: 36px 20px 42px; text-align: center; }
.dps-state-title { font-size: 14px; font-weight: 600; line-height: 1.5; }
.dps-state-text { max-width: 500px; margin: 6px auto 0 !important; font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.dps-state-action { margin-top: 14px; }
.dps-inline-error { margin-top: 8px !important; font-size: 12px; color: var(--dsw-alias-state-error-primary); }
.dps-list-alert { margin: 0 clamp(16px, 2.4vw, 24px) 8px !important; padding: 8px 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, var(--dsw-alias-border-l1)); border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, transparent); }
.dps-field-error { display: block; margin-top: 4px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-state-error-primary); }
.dps-warning-text { color: var(--dsw-alias-state-warn-primary); }
.dps-warning-list { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 12px; }
.dps-warning-item { overflow-wrap: anywhere; }
.dps-warning-path { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.dps-warnings .dps-roots-summary { color: var(--dsw-alias-state-warn-primary); }
.dps-link-button { padding: 0; border: none; background: none; color: var(--dsw-alias-brand-primary); font: inherit; cursor: pointer; text-decoration: underline; }
.dps-link-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 2px; }
.dps-spinner {
  display: inline-block;
  width: 13px;
  height: 13px;
  flex: none;
  border: 2px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 30%, transparent);
  border-top-color: var(--dsw-alias-label-primary);
  border-radius: 50%;
  animation: dps-spin 0.75s linear infinite;
  vertical-align: -2px;
}
.dps-primary .dps-spinner { border-color: color-mix(in srgb, var(--dsw-alias-bg-base) 30%, transparent); border-top-color: var(--dsw-alias-bg-base); }
@keyframes dps-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .dps-spinner { animation-duration: 1.8s; } }
@media (max-width: 640px) {
  .dps-advanced { grid-template-columns: minmax(0, 1fr); }
  .dps-install-row { flex-wrap: wrap; }
  .dps-install-row .dps-input { flex-basis: 100%; }
  .dps-install-row .dps-button { width: 100%; }
  .dps-head { flex-wrap: wrap; }
  .dps-skill-rel { display: none; }
  .dps-search-row { flex-wrap: wrap; gap: 6px; }
  .dps-source { flex-direction: column; }
  .dps-source-actions { justify-content: flex-start; }
}
@media (hover: none) {
  .dps-skill:hover { background: transparent; }
}
`

    function installStyles() {
      if (typeof document === 'undefined' || !document.head) return () => {}
      const style = document.createElement('style')
      style.setAttribute('data-dsh-plugin-skills', '')
      style.textContent = CSS
      document.head.appendChild(style)
      return () => {
        if (style.parentNode) style.parentNode.removeChild(style)
      }
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-plugin-skills: locale')
      ctx.effect(() => installStyles(), 'dsh-plugin-skills: styles')

      // 主面板：key 与侧栏条目 id 必须相同
      ctx.slots.inject('main', () =>
        ctx.slots.register(
          {
            name: 'main',
            key: PANEL_ID,
            locale: NS,
          },
          SkillsPage,
        ),
      )

      // 左侧栏的全局入口：宿主负责按钮、标签与折叠态提示
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 14,
            label: () => ctx.locale.bind(NS)('nav.label'),
            locale: NS,
          },
          SkillsIcon,
        ),
      )
    }

    return {
      name: '@guoxianru/dsh-plugin-skills',
      inject: ['slots', 'locale'],
      apply,
    }
  },
})
