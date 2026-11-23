# scripts/
> L2 | Parent: ../AGENTS.md

## 成员列表

- `AGENTS.md`：命令目录地图与依赖方向。
- `skill-utils.mjs`：共享技能名称规则，供两个命令调用。
- `new-skill.mjs`：读取模板，在当前工作目录创建技能草稿与 L2 地图。
- `check-skills.mjs`：校验技能目录、YAML 与正文，拒绝未填写模板和越界布局。

命令以当前工作目录作为仓库根目录。
`npm run` 自动将工作目录设为项目根目录。
模板路径由新建命令自身的位置确定。
校验命令只读取文件，不改写内容。
两个命令都以退出码 1 表示失败。

[PROTOCOL]: Update this header on change, then check AGENTS.md
