/**
 * 手动冒烟：从一个真实的 GitHub 仓库（anthropics/skills）安装到临时目录，
 * 然后扫描该目录确认技能可见。不会碰真实的 $DSH_HOME。
 *
 *   node test/install-smoke.mjs [github url]
 */
import os from 'node:os'
import path from 'node:path'
import { mkdtemp, readdir, rm } from 'node:fs/promises'

import { installFromGithub } from '../src/github.js'
import { scanLocalSkills } from '../src/scan.js'

const input = process.argv[2] || 'https://github.com/anthropics/skills'
const installRoot = await mkdtemp(path.join(os.tmpdir(), 'dps-smoke-'))

try {
  const started = Date.now()
  const result = await installFromGithub({ input, installRoot })
  console.log(JSON.stringify(result, null, 2))
  console.log(`installed=${result.installed.length} skipped=${result.skipped.length} in ${Date.now() - started}ms`)

  const scanned = await scanLocalSkills({ dshHome: path.dirname(installRoot), installRoot })
  console.log(`scan skills=${scanned.skills.length} warnings=${scanned.warningCount}`)
  console.log('first skills:', scanned.skills.slice(0, 3).map((skill) => skill.name).join(', '))
  console.log('top entries:', (await readdir(installRoot)).slice(0, 30).join(', '))
} finally {
  await rm(installRoot, { recursive: true, force: true })
}
