# Skills

个人 agent 技能库。采用 [Agent Skills](https://agentskills.io/specification) 格式，通过 [skills CLI](https://github.com/vercel-labs/skills) 从 GitHub 分发，供 Codex、Claude Code、Cursor 等 agent 使用。

当前包含 **3 个可安装技能**：

- `3dprint`：独立的 FDM 3D 打印技能，覆盖建模与修改、多盘 3MF、材料映射、局部绒毛、预设来源与重开参数检查、设备发送及成品评估。按现场可用的 CAD、切片器和设备接口执行，无需专用项目框架。
- `bailian-imagegen`：用阿里云百炼千问图像模型生成和编辑位图。支持文本、参考图、同一提示词的多个变体及本地 PNG 输出。运行需要 Python 3 和对应地域的 `DASHSCOPE_API_KEY`。
- `makerworld`：复用已登录的 MakerWorld 中国站浏览器，查找、比较和推荐 3D 打印模型；审计发布素材、上传源模型或打印配置，排查配置拒绝，并核验草稿及发布状态。已核验原创源模型公开；打印配置已取得拒绝原因并完成本地修复，修订文件重传接受、配置公开及二次创作流程尚未验证。

## 安装技能

需要 Node.js ≥22.20.0。使用复数形式的 `npx skills`。

```bash
# 列出本地仓库中的技能
npx skills add /path/to/skills --list

# 为目标项目中的 Codex 和 Claude Code 安装本地技能
npx skills add /path/to/skills --skill makerworld --agent codex claude-code
```

在目标项目目录执行上述命令，将 `/path/to/skills` 替换为本地技能库的绝对路径。

通过 GitHub 安装：

```bash
# 列出 GitHub 仓库中的技能
npx skills add zhubby/skills --list

# 交互选择技能及目标 agent
npx skills add zhubby/skills

# 为当前项目中的 Codex 和 Claude Code 安装 MakerWorld 技能
npx skills add zhubby/skills --skill makerworld --agent codex claude-code

# 为当前项目安装 3D 打印技能
npx skills add zhubby/skills --skill 3dprint --agent codex claude-code

# 为当前用户全局安装
npx skills add zhubby/skills --skill makerworld --global
```

`npx skills` 负责选择目标 agent 和安装路径。本仓库只维护一份技能源文件。

## 开发

开发与 CI 使用 `.nvmrc` 指定的 Node.js 22.22.0。

```bash
git clone https://github.com/zhubby/skills.git
cd skills
nvm use
npm ci
npm run check
```

未使用 nvm 时，直接安装相同版本的 Node.js。

| 命令 | 用途 |
| --- | --- |
| `npm run skill:new -- my-skill` | 从模板生成技能草稿与局部地图 |
| `npm run skills:check` | 只读校验技能内容与目录布局 |
| `npm test` | 运行命令测试和官方 CLI 分发测试 |
| `npm run check` | 执行全部校验与测试 |

GitHub Actions 在 push 和 pull request 时执行 `npm ci` 与 `npm run check`。

## 添加技能

1. 运行 `npm run skill:new -- my-skill`。
2. 编辑生成的 `SKILL.md`，填写 `{{description}}` 和 `{{instructions}}`。描述应说明能力和触发条件；正文只写完成任务所需的步骤与约束。
3. 按需添加脚本、参考资料、素材或 agent 元数据。不要为未使用的资源创建空目录。
4. 更新技能自身和 `skills/` 的 `AGENTS.md`。添加脚本时，补齐 L3 文件头；新增目录时，补齐 L2 地图。
5. 更新本 README 的技能数量和可用技能说明，执行 `npm run check`。
6. 提交并推送到 GitHub 后，通过 `npx skills add zhubby/skills` 安装。

技能目录结构：

```text
skills/
├── AGENTS.md
└── my-skill/
    ├── AGENTS.md
    ├── SKILL.md
    ├── scripts/       # 按需添加
    ├── references/    # 按需添加
    ├── assets/        # 按需添加
    └── agents/        # 按需添加 agent 专用元数据
```

`SKILL.md` 必须以 YAML frontmatter 开头，至少包含 `name` 与 `description`，并有非空正文。名称为 1–64 个小写字母、数字或单连字符，不能以连字符开头或结尾，必须与目录名一致。描述长度为 1–1024 个字符。校验器保留可选字段，不把技能绑定到某一种 agent。

草稿含有未填写的模板标记时，校验失败。空技能目录校验通过。正式技能只允许放在 `skills/<name>/SKILL.md`，技能目录不使用符号链接。

`templates/SKILL.md.template` 使用独立文件名，避免被官方 CLI 的递归发现机制当成技能。测试技能及项目级安装均在系统临时目录中创建，完成后删除。

## 仓库结构

- `skills/`：可分发技能，当前包含 `3dprint`、`bailian-imagegen` 与 `makerworld`。
- `templates/`：技能草稿模板。
- `scripts/`：新建与校验命令。
- `tests/`：命令行为和分发测试。
- `.github/workflows/`：持续集成。
- `AGENTS.md`：项目地图与开发约定。

npm 工程标记为 `private`，仅提供开发工具。分发来源是 GitHub，无需发布 npm 包。

## 许可证

[MIT](LICENSE)
