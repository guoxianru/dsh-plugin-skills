/**
 * 只解析 SKILL.md 技能 frontmatter 用到的 YAML 子集。
 *
 * 支持顶层标量、引号、折叠/字面块（`>` / `|`）以及缩进续行。
 * 不需要完整 YAML（技能 frontmatter 的 name/description 等字段都是标量）。
 */

/** DSH 技能名语法（kebab-case）。 */
export const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidSkillName(value) {
  return typeof value === 'string' && SKILL_NAME_PATTERN.test(value)
}

/**
 * @param {string} value
 * @returns {string}
 */
function unquote(value) {
  const text = value.trim()
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    try {
      const parsed = JSON.parse(text)
      if (typeof parsed === 'string') return parsed
    } catch {
      /* 不是合法的 JSON 字符串时，退回去掉首尾引号 */
    }
    return text.slice(1, -1)
  }
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) {
    return text.slice(1, -1).replace(/''/g, "'")
  }
  return text
}

/**
 * 解析 YAML 布尔值的严格写法；无法识别时返回 undefined。
 * 与 DSH 本地技能提供方接受的写法一致。
 *
 * @param {unknown} value
 * @returns {boolean | undefined}
 */
export function parseBoolean(value) {
  if (typeof value !== 'string') return undefined
  const text = value.trim().toLowerCase()
  if (['true', 'yes', 'on', '1'].includes(text)) return true
  if (['false', 'no', 'off', '0'].includes(text)) return false
  return undefined
}

/**
 * 从 Markdown 文本读取 frontmatter。
 *
 * @param {string} text
 * @returns {{ data: Record<string, string> | null, body: string, error: string | null }}
 */
export function parseFrontmatter(text) {
  const source = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = source.split('\n')
  if (lines[0].trim() !== '---') {
    return { data: null, body: source, error: 'missing-frontmatter' }
  }
  let end = -1
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line === '---' || line === '...') {
      end = i
      break
    }
  }
  if (end < 0) {
    return { data: null, body: source, error: 'unterminated-frontmatter' }
  }

  const block = lines.slice(1, end)
  /** @type {Record<string, string>} */
  const data = {}

  for (let i = 0; i < block.length; i++) {
    const line = block[i]
    if (!line.trim() || /^\s*#/.test(line)) continue
    const match = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(line)
    if (!match) continue // 嵌套映射、列表项等与技能元数据无关的内容

    const key = match[1]
    const rest = match[2].trim()

    if (/^[|>][+-]?\d*$/.test(rest)) {
      // 块标量：一直收集到下一个顶层键或块结束
      const folded = rest[0] === '>'
      const collected = []
      let j = i + 1
      while (j < block.length && (block[j].trim() === '' || /^\s/.test(block[j]))) {
        collected.push(block[j])
        j++
      }
      i = j - 1

      let indent = Infinity
      for (const value of collected) {
        if (value.trim()) indent = Math.min(indent, value.match(/^\s*/)[0].length)
      }
      if (!Number.isFinite(indent)) indent = 0
      const stripped = collected.map((value) => (value.trim() === '' ? '' : value.slice(indent)))

      if (folded) {
        // 折叠块：单换行变空格，空行保留为段落之间的换行
        let text = ''
        let current = []
        let breaks = 0
        const flush = () => {
          if (current.length === 0) return
          if (text) text += '\n'.repeat(Math.max(1, breaks))
          text += current.join(' ')
          current = []
          breaks = 0
        }
        for (const value of stripped) {
          if (value.trim() === '') {
            flush()
            breaks += 1
          } else {
            current.push(value.trim())
          }
        }
        flush()
        data[key] = text.trim()
      } else {
        data[key] = stripped.join('\n').trim()
      }
      continue
    }

    if (rest === '') {
      data[key] = ''
      continue
    }

    // 普通标量：合并后续缩进的续行
    let value = rest
    let j = i + 1
    while (
      j < block.length &&
      block[j].trim() !== '' &&
      /^\s/.test(block[j]) &&
      !/^\s*[A-Za-z0-9_-]+\s*:/.test(block[j])
    ) {
      value += ' ' + block[j].trim()
      j++
    }
    i = j - 1
    data[key] = unquote(value.trim())
  }

  return { data, body: lines.slice(end + 1).join('\n'), error: null }
}

/**
 * 从 SKILL.md 文本得出一个技能摘要。没有有效 name/description 时返回错误。
 *
 * @param {string} text
 * @param {string | undefined} fallbackName 目录名或文件名（去掉 .md）
 * @returns {{ ok: true, skill: { name: string, description: string, whenToUse?: string, modelInvocable: boolean, userInvocable: boolean } } | { ok: false, reason: string }}
 */
export function describeSkillDocument(text, fallbackName) {
  const parsed = parseFrontmatter(text)
  if (parsed.error || !parsed.data) {
    return { ok: false, reason: parsed.error ?? 'invalid-frontmatter' }
  }
  const data = parsed.data

  const declaredName = typeof data.name === 'string' ? data.name.trim() : ''
  const name = isValidSkillName(declaredName)
    ? declaredName
    : isValidSkillName(fallbackName)
      ? fallbackName
      : ''
  if (!name) return { ok: false, reason: 'invalid-name' }

  const description = typeof data.description === 'string' ? data.description.trim() : ''
  if (!description) return { ok: false, reason: 'missing-description' }

  // 省略时允许被模型调用；显式禁用才关闭
  const disableModel = parseBoolean(data['disable-model-invocation'])
  const userInvocable = parseBoolean(data['user-invocable'])
  const whenToUse = typeof data.whenToUse === 'string' ? data.whenToUse.trim() : ''

  if (data['disable-model-invocation'] !== undefined && disableModel === undefined) {
    return { ok: false, reason: 'invalid-invocation-flag' }
  }
  if (data['user-invocable'] !== undefined && userInvocable === undefined) {
    return { ok: false, reason: 'invalid-invocation-flag' }
  }

  const summary = {
    name,
    description,
    modelInvocable: disableModel !== true,
    userInvocable: userInvocable !== false,
  }
  if (whenToUse) summary.whenToUse = whenToUse
  return { ok: true, skill: summary }
}
