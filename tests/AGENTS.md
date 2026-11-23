# tests/
> L2 | Parent: ../AGENTS.md

## 成员列表

- `AGENTS.md`：测试目录地图与隔离边界。
- `commands.test.mjs`：通过真实进程验证新建命令与校验命令。
- `distribution.test.mjs`：用锁定版本的官方 CLI 验证空库发现及项目级安装。

测试使用系统临时目录。
临时技能不写入仓库。
分发测试关闭遥测，不使用全局安装选项。
测试完成后删除临时工作区。

[PROTOCOL]: Update this header on change, then check AGENTS.md
