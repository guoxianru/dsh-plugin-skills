import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { crc32 } from 'node:zlib'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'

import { describeSkillDocument, parseBoolean, parseFrontmatter } from '../src/frontmatter.js'
import { scanLocalSkills } from '../src/scan.js'
import { parseGithubInput, installFromGithub, zipUrlCandidates } from '../src/github.js'
import { readZipDirectory } from '../src/zip.js'
import { normalizeCustomProxy } from '../src/proxy.js'
import {
  digestSkillDirectory,
  readSourceStore,
  recordInstalledSource,
  removeSourceRecord,
  sourceIdFor,
  updateSourceFromGithub,
} from '../src/sources.js'

/** 构造一个仅 store（不压缩）的最小 ZIP，用于离线测试。 */
function makeZip(entries) {
  const localParts = []
  const centralParts = []
  let offset = 0
  for (const { name, data } of entries) {
    const nameBuffer = Buffer.from(name, 'utf8')
    const dataBuffer = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8')
    const checksum = crc32(dataBuffer) >>> 0

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(checksum, 14)
    local.writeUInt32LE(dataBuffer.length, 18)
    local.writeUInt32LE(dataBuffer.length, 22)
    local.writeUInt16LE(nameBuffer.length, 26)
    local.writeUInt16LE(0, 28)

    localParts.push(local, nameBuffer, dataBuffer)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(checksum, 16)
    central.writeUInt32LE(dataBuffer.length, 20)
    central.writeUInt32LE(dataBuffer.length, 24)
    central.writeUInt16LE(nameBuffer.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, nameBuffer)

    offset += 30 + nameBuffer.length + dataBuffer.length
  }

  const centralBuffer = Buffer.concat(centralParts)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralBuffer.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralBuffer, end])
}

const skill = (name, description = 'Does useful things.') => `---
name: ${name}
description: ${description}
---

# ${name}
`

test('parseFrontmatter handles plain, quoted, folded and literal values', () => {
  const doc = `---
name: my-skill
description: >
  Does many things
  for you.

  And more.
whenToUse: "When: needed"
user-invocable: no
---

# Body
`
  const parsed = parseFrontmatter(doc)
  assert.equal(parsed.error, null)
  assert.equal(parsed.data.name, 'my-skill')
  assert.equal(parsed.data.description, 'Does many things for you.\nAnd more.')
  assert.equal(parsed.data.whenToUse, 'When: needed')
  assert.equal(parseBoolean(parsed.data['user-invocable']), false)
  assert.match(parsed.body, /# Body/)

  const literal = parseFrontmatter('---\nname: a\ndescription: |\n  line one\n  line two\n---\n')
  assert.equal(literal.data.description, 'line one\nline two')
  assert.equal(parseFrontmatter('no frontmatter').error, 'missing-frontmatter')
  assert.equal(parseFrontmatter('---\nname: x\n').error, 'unterminated-frontmatter')
})

test('describeSkillDocument validates names and descriptions', () => {
  const ok = describeSkillDocument(skill('alpha'), 'fallback')
  assert.equal(ok.ok, true)
  assert.equal(ok.skill.name, 'alpha')
  assert.equal(ok.skill.modelInvocable, true)
  assert.equal(ok.skill.userInvocable, true)

  const fallback = describeSkillDocument('---\nname: Bad_Name\ndescription: x\n---\n', 'good-name')
  assert.equal(fallback.ok, true)
  assert.equal(fallback.skill.name, 'good-name')

  assert.equal(describeSkillDocument('---\nname: alpha\n---\n', 'alpha').ok, false)
  assert.equal(describeSkillDocument('---\nname: alpha\ndescription: x\ndisable-model-invocation: maybe\n---\n', 'alpha').ok, false)
})

test('scanLocalSkills scans direct directory and flat-file skills', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dps-scan-'))
  try {
    const userRoot = path.join(root, 'skills')
    await mkdir(path.join(userRoot, 'alpha'), { recursive: true })
    await writeFile(path.join(userRoot, 'alpha', 'SKILL.md'), skill('alpha', 'Alpha skill'))
    await writeFile(path.join(userRoot, 'flat-skill.md'), skill('flat-skill', 'Flat skill'))
    await mkdir(path.join(userRoot, 'broken'), { recursive: true })
    await writeFile(path.join(userRoot, 'broken', 'SKILL.md'), '---\nname: broken\n---\n')
    await mkdir(path.join(userRoot, 'nested', 'deeper'), { recursive: true })
    await writeFile(path.join(userRoot, 'nested', 'deeper', 'SKILL.md'), skill('nested', 'Not top-level'))

    const result = await scanLocalSkills({ dshHome: root, installRoot: userRoot, extraRoots: [] })
    assert.deepEqual(result.skills.map((entry) => entry.name), ['alpha', 'flat-skill'])
    assert.equal(result.skills[0].rootKind, 'user')
    assert.equal(result.skills[0].relative, 'alpha/SKILL.md')
    assert.ok(result.warningCount >= 1)
    const user = result.roots.find((entry) => entry.id === 'user')
    assert.equal(user.exists, true)
    assert.equal(user.count, 2)
    const pool = result.roots.find((entry) => entry.id === 'pool')
    assert.equal(pool.exists, false)

    const extra = await scanLocalSkills({
      dshHome: root,
      installRoot: userRoot,
      extraRoots: [{ id: 'custom-0', kind: 'custom', path: userRoot, label: 'Dup' }],
    })
    assert.equal(extra.roots.filter((entry) => entry.path === userRoot).length, 1, 'duplicate roots are removed')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('GitHub input parsing', () => {
  assert.deepEqual(parseGithubInput('acme/demo'), { owner: 'acme', repo: 'demo', ref: '', subdir: '' })
  assert.deepEqual(parseGithubInput('https://github.com/acme/demo/tree/main/skills/pdf'), {
    owner: 'acme',
    repo: 'demo',
    ref: 'main',
    subdir: 'skills/pdf',
  })
  assert.deepEqual(parseGithubInput('https://github.com/acme/demo.git'), {
    owner: 'acme',
    repo: 'demo',
    ref: '',
    subdir: '',
  })
  assert.throws(() => parseGithubInput('https://gitlab.com/acme/demo'), /github\.com/)
  assert.throws(() => parseGithubInput(''), /required/)
  assert.deepEqual(zipUrlCandidates({ owner: 'acme', repo: 'demo', ref: '' })[0], 'https://codeload.github.com/acme/demo/zip/HEAD')
})

test('ZIP reading and GitHub install work offline with a fake fetch', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dps-github-'))
  try {
    const zip = makeZip([
      { name: 'demo-main/skills/one/SKILL.md', data: skill('one', 'One skill') },
      { name: 'demo-main/skills/one/scripts/run.ps1', data: 'echo hi' },
      { name: 'demo-main/skills/two/SKILL.md', data: skill('two', 'Two skill') },
      { name: 'demo-main/skills/broken/SKILL.md', data: '---\nname: broken\n---\n' },
      { name: 'demo-main/README.md', data: 'readme' },
    ])
    assert.equal(readZipDirectory(zip).length, 5)

    const calls = []
    const fetchImpl = async (url) => {
      calls.push(url)
      return new Response(zip, { status: 200, headers: { 'content-type': 'application/zip' } })
    }

    const first = await installFromGithub({ input: 'https://github.com/acme/demo', installRoot: root, fetchImpl })
    assert.deepEqual(first.installed.map((entry) => entry.name).sort(), ['one', 'two'])
    assert.equal(first.skipped.length, 1)
    assert.equal(first.skipped[0].name, 'broken')
    assert.equal(first.skipped[0].code, 'invalid-skill')
    assert.match(calls[0], /codeload\.github\.com\/acme\/demo\/zip\/HEAD/)
    assert.equal(
      await readFile(path.join(root, 'one', 'scripts', 'run.ps1'), 'utf8'),
      'echo hi',
    )

    const again = await installFromGithub({ input: 'acme/demo', installRoot: root, fetchImpl })
    assert.equal(again.installed.length, 0)
    assert.ok(again.skipped.some((entry) => entry.code === 'exists'))

    const overwrite = await installFromGithub({ input: 'acme/demo', installRoot: root, fetchImpl, overwrite: true })
    assert.equal(overwrite.installed.length, 2)

    const subdir = await installFromGithub({
      input: 'https://github.com/acme/demo',
      subdir: 'skills/two',
      installRoot: root,
      fetchImpl,
      overwrite: true,
    })
    assert.deepEqual(subdir.installed.map((entry) => entry.name), ['two'])

    const emptyZip = makeZip([{ name: 'demo-main/README.md', data: 'no skill' }])
    await assert.rejects(
      () => installFromGithub({ input: 'acme/demo', installRoot: root, fetchImpl: async () => new Response(emptyZip, { status: 200 }) }),
      (error) => error.code === 'no-skills',
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('custom proxy URLs are validated', () => {
  assert.equal(normalizeCustomProxy('127.0.0.1:7890'), 'http://127.0.0.1:7890/')
  assert.equal(normalizeCustomProxy('socks5h://127.0.0.1:1080'), 'socks5://127.0.0.1:1080')
  assert.match(normalizeCustomProxy('https://proxy.example:8443'), /^https:\/\/proxy\.example:8443\//)
  assert.throws(() => normalizeCustomProxy('ftp://example:21'), (error) => error.code === 'invalid-proxy')
  assert.throws(() => normalizeCustomProxy(''), (error) => error.code === 'invalid-proxy')
})

test('a repository-level SKILL.md turns the whole repository into one skill', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dps-root-skill-'))
  try {
    const zip = makeZip([
      { name: 'r0-main/SKILL.md', data: skill('root-skill', 'Root skill') },
      { name: 'r0-main/skills/nested-one/SKILL.md', data: skill('nested-one', 'Nested one') },
      { name: 'r0-main/skills/nested-two/SKILL.md', data: skill('nested-two', 'Nested two') },
      { name: 'r0-main/scripts/run.ps1', data: 'echo hi' },
    ])
    const fetchImpl = async () => new Response(zip, { status: 200 })
    const result = await installFromGithub({ input: 'acme/r0', installRoot: root, fetchImpl })
    assert.equal(result.single, true)
    assert.equal(result.scanned, 1)
    assert.deepEqual(result.installed.map((entry) => entry.name), ['root-skill'])
    assert.equal(result.installed[0].files, 4, 'the whole repository is the skill payload')
    assert.equal(await readFile(path.join(root, 'root-skill', 'skills', 'nested-one', 'SKILL.md'), 'utf8'), skill('nested-one', 'Nested one'))

    // 指定子目录时，子目录自身有 SKILL.md 也会按单个技能处理
    const scoped = await installFromGithub({ input: 'acme/r0', subdir: 'skills/nested-one', installRoot: root, fetchImpl })
    assert.equal(scoped.single, true)
    assert.deepEqual(scoped.installed.map((entry) => entry.name), ['nested-one'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('repository sources persist and can be updated with change detection', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dps-sources-'))
  try {
    const installRoot = path.join(root, 'skills')
    const storeFile = path.join(root, 'data', 'sources.json')
    const v1 = makeZip([
      { name: 'demo-main/skills/one/SKILL.md', data: skill('one', 'Version one') },
      { name: 'demo-main/skills/two/SKILL.md', data: skill('two', 'Two stays') },
    ])
    const v2 = makeZip([
      { name: 'demo-main/skills/one/SKILL.md', data: skill('one', 'Version two') },
      { name: 'demo-main/skills/two/SKILL.md', data: skill('two', 'Two stays') },
      { name: 'demo-main/skills/three/SKILL.md', data: skill('three', 'Brand new') },
    ])
    const v3 = makeZip([
      { name: 'demo-main/skills/one/SKILL.md', data: skill('one', 'Version two') },
    ])

    let answer = v1
    const fetchImpl = async () => new Response(answer, { status: 200 })
    const first = await installFromGithub({ input: 'acme/demo', installRoot, fetchImpl })
    assert.deepEqual(first.installed.map((entry) => entry.name).sort(), ['one', 'two'])

    const record = await recordInstalledSource(storeFile, {
      owner: 'acme',
      repo: 'demo',
      ref: '',
      subdir: '',
      skills: first.installed.map((entry) => entry.name),
    })
    assert.equal(record.id, sourceIdFor({ owner: 'acme', repo: 'demo', ref: '', subdir: '' }))
    assert.notEqual(record.id, sourceIdFor({ owner: 'acme', repo: 'demo', ref: 'main', subdir: '' }))
    assert.equal((await readSourceStore(storeFile)).sources.length, 1)

    const beforeOne = await digestSkillDirectory(path.join(installRoot, 'one'))
    answer = v2
    const second = await updateSourceFromGithub({ file: storeFile, id: record.id, installRoot, fetchImpl })
    assert.deepEqual(second.changes.updated, ['one'])
    assert.deepEqual(second.changes.added, ['three'])
    assert.deepEqual(second.changes.unchanged, ['two'])
    assert.deepEqual(second.source.skills.sort(), ['one', 'three', 'two'])
    assert.notEqual(await digestSkillDirectory(path.join(installRoot, 'one')), beforeOne)
    assert.match(await readFile(path.join(installRoot, 'one', 'SKILL.md'), 'utf8'), /Version two/)

    const third = await updateSourceFromGithub({ file: storeFile, id: record.id, installRoot, fetchImpl })
    assert.deepEqual(third.changes.updated, [])
    assert.deepEqual(third.changes.added, [])
    assert.deepEqual(third.changes.unchanged.sort(), ['one', 'three', 'two'])

    answer = v3
    const fourth = await updateSourceFromGithub({ file: storeFile, id: record.id, installRoot, fetchImpl })
    assert.deepEqual(fourth.changes.unchanged, ['one'])
    assert.deepEqual(fourth.missing.sort(), ['three', 'two'])
    assert.deepEqual(fourth.source.skills, ['one'])

    // 被跳过的技能仍在仓库里：保留来源记录，不算 missing
    const brokenOne = makeZip([{ name: 'demo-main/skills/one/SKILL.md', data: '---\nname: one\n---\n' }])
    answer = brokenOne
    const fifth = await updateSourceFromGithub({ file: storeFile, id: record.id, installRoot, fetchImpl })
    assert.equal(fifth.skipped.length, 1)
    assert.deepEqual(fifth.missing, [])
    assert.deepEqual(fifth.source.skills, ['one'])
    assert.deepEqual(fifth.changes.unchanged, [])

    assert.equal(await removeSourceRecord(storeFile, record.id), true)
    assert.equal(await removeSourceRecord(storeFile, record.id), false)
    assert.equal((await readSourceStore(storeFile)).sources.length, 0)
    assert.ok(await readFile(path.join(installRoot, 'one', 'SKILL.md'), 'utf8'), 'removing a source keeps installed skills')
    await assert.rejects(
      () => updateSourceFromGithub({ file: storeFile, id: record.id, installRoot, fetchImpl }),
      (error) => error.code === 'source-not-found',
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
