# dsh-plugin-skills

在 DSH 左侧栏增加一个 **技能管理** 面板：扫描本地技能目录，并从 GitHub 仓库把技能安装到用户技能目录。

A left-sidebar **Skill manager** panel for DeepSeek Harness: scan local skill folders and install skills from GitHub repositories into the user skills directory.

npm 包名：`@guoxianru/dsh-plugin-skills` ｜ 源码仓库：[guoxianru/dsh-plugin-skills](https://github.com/guoxianru/dsh-plugin-skills)

## 功能

- **本地技能扫描**：读取每个扫描根目录的直属技能并显示名称、描述、来源与路径。
  - 用户技能：`<DSH_HOME>/skills`（安装目标，也是 DSH `skill-filesystem` 提供方的 user-dsh 根）
  - 技能池：`<DSH_HOME>/resource-pool/library/skills`（存在时只读展示）
  - 额外根：插件配置 `extraRoots`
  - 支持 `<root>/<name>/SKILL.md` 目录技能与 `<root>/<name>.md` 单文件技能。
- **从 GitHub 安装**：粘贴仓库地址（`owner/repo`、`https://github.com/owner/repo`，或带 `/tree/<分支>/<目录>` 的链接），自动下载仓库 ZIP、查找 `SKILL.md`，把每个技能所在目录（包括脚本、参考资料、资产）完整写入 `<DSH_HOME>/skills/<name>/`。
  - **单技能规则**：若仓库根（或用户指定的子目录）自身含 `SKILL.md`，整个仓库/目录按一个技能安装（`manyuegong33/r0crawl_skills` → 1 个 `r0crawl-skills`）；否则递归发现其中所有独立技能（`lwjjike/xbsReverseSkill` → 5 个；`anthropics/skills` → 20 个）。
  - 「更多选项」可限定分支/标签、子目录，或覆盖同名技能。
  - 同名技能默认跳过；仓库内同名技能只取第一个。
  - 错误、跳过原因、单技能说明与安装结果都会显示在面板里。
- **仓库来源与更新**：安装成功后自动记录仓库来源（owner/repo、分支/标签、子目录、已安装技能）到 `<DSH_HOME>/dsh-plugin-skills/sources.json`。「仓库来源」区域列出所有来源，可单个 **更新** 或 **全部更新**：重新下载该仓库并覆盖安装，用文件内容摘要区分「已更新 / 新增 / 无变化」，并提示仓库中已不存在的技能（本地文件保留）。**移除来源** 只删除来源记录，不删除已安装的技能。
- **GitHub 网络代理**：默认跟随系统代理（Windows 的 Internet Settings，或环境变量 `HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY`）。「更多选项 → GitHub 网络」也可选择 **自定义代理**（`http://`、`https://`、`socks5://`、`socks5h://`）或 **直连**。自定义代理只用于本插件的 GitHub 下载，保存在浏览器 localStorage 中；安装、更新与全部更新共用同一个代理选择。
- 中英文界面，跟随 DSH 的语言与主题（仅使用 `--dsw-alias-*` 主题变量）。

安装完成后，新技能位于 DSH 的用户技能根，会被本地 `skill-filesystem` 技能提供方发现；新会话或在下一个模型步骤即可在技能目录里看到。

## 安装

### 从 npm 安装（推荐）

在 DSH 的 **插件 → 添加插件** 中输入包名：

```text
@guoxianru/dsh-plugin-skills
```

或使用插件管理器的 `install_bundle` 安装该包。从 npm 注册表安装后，DSH 插件详情页会出现「版本信息」：

- 自动检查 npm 上的新版本，列表出现更新标记，详情页显示「可更新到 x.y.z」；
- 点击 **更新** 并在确认框中确认，即可原地升级（无需手动卸载重装）。

### 从本地或 GitHub 安装

- **本地目录**：在 DSH 的 **插件 → 添加插件** 里选择本仓库目录（或使用插件管理器安装该路径，bundle 名 `@guoxianru/dsh-plugin-skills`）。
- **GitHub**：地址填 `https://github.com/guoxianru/dsh-plugin-skills`。Git 安装不显示 npm 版本更新，需要卸载后重新安装最新提交。

安装后会在左侧栏出现「技能管理」入口，点击打开主面板。

要求：DSH `^0.4.0-rc.1`（v1.2.0 起适配 DSH 0.4.x；仍在 DSH 0.3.x 的用户请使用 `v1.1.0` 标签）；Host 与 Client 都不需要安装额外依赖（没有第三方运行时依赖）。

## 使用

1. 点击左侧栏「技能管理」，面板会扫描本地技能并显示数量与列表，可用搜索框按名称或描述过滤。
2. 将 GitHub 仓库地址粘贴到「GitHub 仓库地址」，点击「安装技能」。
   - 只装某个目录：粘贴 `https://github.com/owner/repo/tree/main/skills/pdf`，或在「更多选项 → 仅限子目录」中填写 `skills/pdf`。
   - 如果仓库访问失败：在「更多选项 → GitHub 网络」选择「自定义代理」并填入 `http://127.0.0.1:7890` 之类的地址后重试。
3. 安装结束后列表自动刷新；「已安装」列出新技能，「未安装」列出被跳过的项及原因。命中单技能规则时结果里会说明「已按单个技能安装」。
4. 安装成功会在「仓库来源」区出现一条来源记录（owner/repo、分支、技能列表、更新时间）。
   点该来源的「更新」会重新下载并覆盖安装；点「全部更新」按顺序更新所有来源；点「移除来源」只删记录。
   更新结果会显示更新/新增/无变化的技能数量，失败原因也会显示。

## 配置（可选）

在 profile 的 `cordis.patch.yml` 中针对 `dsh-plugin-skills` 这一行设置 `config`：

```yaml
- id: dsh-plugin-skills
  name: '@guoxianru/dsh-plugin-skills'
  config:
    # 不写时：$DSH_HOME，再退回 ~/.dsh
    dshHome: 'D:\\path\\to\\.dsh'
    # 不写时：<dshHome>/skills
    installRoot: 'D:\\path\\to\\.dsh\\skills'
    # 来源存储所在目录；不写时：<dshHome>/dsh-plugin-skills（其中 sources.json）
    dataDir: 'D:\\path\\to\\.dsh\\dsh-plugin-skills'
    # 额外的本地扫描根（只读）；也接受 { path, label } 对象
    extraRoots:
      - 'D:\\Projects\\my-skills'
```

## 限制与说明

- 只扫描一级目录：`<root>/<name>/SKILL.md` 与 `<root>/<name>.md`；递归嵌套的 SKILL.md 不会被当作本地技能列出。
- GitHub 安装一次下载整个仓库的 ZIP（上限 80 MiB），解包后每个技能上限 800 个文件 / 40 MiB；ZIP64 归档不支持。
- 只支持公开的 `github.com` 仓库的 codeload ZIP；不读取 GitHub API token。
- ZIP 条目的路径会做安全检查（拒绝 `..`、绝对路径、符号链接），解压到安装目录下的临时目录后再改名；同名覆盖前会整体删除旧目录。
- 不会写入 `$DSH_HOME/skills` 之外的本地技能位置（技能池只读扫描）；来源记录只写入 `<dataDir>/sources.json`。
- 更新会覆盖同一来源的全部已记录技能；仓库中已不存在的技能不会自动删除本地文件（报告为「源中已不存在」）。
- 来源记录按 `owner/repo + ref + subdir` 唯一；同一仓库不同分支或子目录算不同来源。
- GitHub 下载使用 Node 的 `fetch`；启用代理时使用 DSH 安装目录自带的 `undici` 的 `ProxyAgent` / `Socks5ProxyAgent`。
- Host 侧诊断日志写到系统临时目录的 `dsh-plugin-skills-debug.log`（不记录凭据，代理地址只记脱敏值）。

## 开发

```powershell
node --check index.js
node --check client.js
node --test test/*.test.mjs
node test/install-smoke.mjs https://github.com/anthropics/skills   # 真实 GitHub 下载冒烟（写到临时目录）
```

- `index.js` —— Host 插件：注册 WebServer 前缀路由 `/dsh-plugin-skills`
- `src/scan.js`、`src/frontmatter.js` —— 本地扫描与 frontmatter 解析
- `src/zip.js`、`src/github.js` —— ZIP 读取与 GitHub 安装（含根 SKILL.md 单技能规则）
- `src/sources.js` —— 仓库来源存储、技能目录摘要、按来源更新
- `src/proxy.js` —— 系统代理检测与自定义代理
- `client.js` —— 左侧栏图标、主面板（React，通过 `window.__ModuleLoader__` 注册）
- `locale/*.json` —— 插件管理器显示的标题与说明

HTTP API（同源，需已通过 WebServer 认证）：

- `GET /dsh-plugin-skills/api/overview` —— 扫描结果 + `sources` 来源列表
- `POST /dsh-plugin-skills/api/install`，JSON 请求体：`{ url, ref?, subdir?, overwrite?, proxy?: { mode: 'system'|'custom'|'direct', url? } }`
- `POST /dsh-plugin-skills/api/sources/update`，`{ id, proxy? }` —— 返回 `{ source, changes: { updated, added, unchanged }, missing, skipped, transport }`
- `POST /dsh-plugin-skills/api/sources/remove`，`{ id }` —— 只删来源记录，返回 `{ removed }`

## 发布新版本

1. 修改 `package.json` 的 `version`（例如 `1.3.1`）并提交、推送到 GitHub（`vX.Y.Z` 标签可选）。
2. 在已登录 npm 的环境执行：

   ```powershell
   npm.cmd publish --access public
   ```

3. 已安装旧版本的用户在 DSH **插件** 页面等待自动检查（或点刷新）后，点击「更新」即可升级。

> 说明：包名使用 npm org 作用域 `@guoxianru/dsh-plugin-skills`（与 GitHub 仓库同名）。如果以后迁移到其它包名，需要同步修改 `package.json` 的 `name`、`client.js` 的 `__ModuleLoader__.load` 的 `id` 以及 `cordis.patch.yml` 的 `name`。

## License

[Apache-2.0](LICENSE)

源码仓库：<https://github.com/guoxianru/dsh-plugin-skills>
