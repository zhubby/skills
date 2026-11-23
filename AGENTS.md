# Skills - 面向多种 agent 的个人技能库

Node.js >=22.20.0 + npm 10.9.4 + skills 1.9.0 + yaml 2.9.1。
开发与 CI 使用 Node.js 22.22.0。

## 目录地图

- `skills/`：可分发技能。每个技能使用独立目录。
- `templates/`：技能草稿模板。模板不参与技能发现。
- `scripts/`：新建命令、校验命令和共享名称规则。
- `tests/`：命令行为测试和官方 CLI 分发测试。
- `.github/`：GitHub Actions 工作流。

## 根文件

- `AGENTS.md`：项目定位、目录地图与开发约定。
- `README.md`：安装说明、开发命令与技能编写流程。
- `LICENSE`：MIT 许可证。
- `package.json`：开发命令、Node.js 要求与精确依赖版本。
- `package-lock.json`：开发依赖锁文件。
- `.nvmrc`：开发与 CI 的 Node.js 版本。
- `.gitignore`：排除依赖目录与本机生成文件。

## 开发约定

- 正式技能只放在 `skills/<name>/SKILL.md`。
- `name` 使用 1–64 个小写字母、数字或单连字符。
- 目录名与 frontmatter 的 `name` 必须一致。
- 保持技能自包含。脚本不得依赖本机绝对路径。
- 按需添加 `scripts/`、`references/`、`assets/`。
- agent 专用元数据是可选资源。
- 新建命令生成草稿。填写模板后再执行校验。
- 代码变更先检查 L3，再检查所属 L2 与本地图。
- 新增技能后，更新技能目录地图与 README 的状态说明。
- 执行 `npm run check` 验证变更。
- 项目通过 GitHub 分发。npm 工程仅提供开发工具。

保持地图最小、稳定、可导航。记录精确依赖版本。
