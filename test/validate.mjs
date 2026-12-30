/** 清单与静态资源自检（不需要 DSH 运行）。 */
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
console.log('package:', pkg.name, pkg.version, 'engines:', JSON.stringify(pkg.engines.dsh))

const missing = []
for (const [key, target] of Object.entries(pkg.exports)) {
  if (key.includes('*')) continue
  const file = path.join(root, target.replace(/^\.\//, ''))
  if (!fs.existsSync(file)) missing.push(key + ' → ' + target)
}
for (const file of ['cordis.patch.yml', 'client.js', 'index.js', 'icon.svg', 'README.md']) {
  if (!fs.existsSync(path.join(root, file))) missing.push(file)
}
console.log(missing.length ? 'MISSING: ' + missing.join(', ') : 'all exported files exist')

for (const locale of ['zh', 'en']) {
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'locale', locale + '.json'), 'utf8')).meta
  console.log(locale, ':', meta.title, '|', meta.description.length, 'chars')
}

const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
console.log('icon bytes:', fs.statSync(path.join(root, 'icon.svg')).size, 'viewBox 36:', icon.includes('viewBox="0 0 36 36"'))

const client = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
const requires = [...client.matchAll(/require\(['"]([^'"]+)['"]/g)].map((match) => match[1])
console.log('client requires:', JSON.stringify(requires))
if (requires.some((name) => name !== 'react')) console.log('UNEXPECTED client dependency')

const moduleId = /window\.__ModuleLoader__\.load\(\{\s*id:\s*'([^']+)'/.exec(client)?.[1]
console.log('client module id:', moduleId, moduleId === pkg.name ? '(matches package name)' : '(MISMATCH!)')
const patchText = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
console.log('patch name matches package:', patchText.includes(`name: '${pkg.name}'`))
console.log('patch row id kept:', patchText.includes('id: dsh-plugin-skills'))

// 字典键对齐
const zhKeys = [...client.matchAll(/^      '([^']+)':/gm)].map((match) => match[1])
const enStart = client.indexOf('const en = {')
const enEnd = client.indexOf('\n    }\n', enStart)
const zhEnd = client.indexOf('const en = {')
const zhBlock = client.slice(client.indexOf('const zh = {'), zhEnd)
const enBlock = client.slice(enStart, enEnd)
const keysOf = (block) => [...block.matchAll(/^      '([^']+)':/gm)].map((match) => match[1])
const kz = keysOf(zhBlock)
const ke = keysOf(enBlock)
console.log('locale keys:', kz.length, ke.length, JSON.stringify(kz.filter((k) => !ke.includes(k))), JSON.stringify(ke.filter((k) => !kz.includes(k))))
