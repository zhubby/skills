/**
 * [INPUT]: 依赖技能模板、共享名称规则和 Node.js 文件系统 API。
 * [OUTPUT]: 在当前工作目录生成技能草稿和 L2 地图；失败时返回退出码 1。
 * [POS]: scripts/ 的新建命令；不生成可选资源或覆盖已有目录。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isSkillName } from './skill-utils.mjs';

try {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    throw new Error('用法：npm run skill:new -- <name>');
  }
  const [name] = args;
  if (!isSkillName(name)) {
    throw new Error('技能名称须为 1–64 个小写字母、数字或单连字符，且不能以连字符开头或结尾。');
  }
  const template = await readFile(new URL('../templates/SKILL.md.template', import.meta.url), 'utf8');
  const skillsRoot = join(process.cwd(), 'skills');
  await mkdir(skillsRoot, { recursive: true });
  if (!(await lstat(skillsRoot)).isDirectory()) {
    throw new Error('skills 必须是实际目录，不能是符号链接。');
  }
  const target = join(skillsRoot, name);
  try {
    await mkdir(target);
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error(`skills/${name} 已存在，拒绝覆盖。`);
    }
    throw error;
  }
  const map = `# ${name}/
> L2 | Parent: ../AGENTS.md

## 成员列表

- \`AGENTS.md\`：技能局部地图。
- \`SKILL.md\`：技能用途、触发条件与执行步骤。

按实际用途添加脚本、参考资料或素材。
新增资源时，在此列出其职责与依赖方向。

[PROTOCOL]: Update this header on change, then check AGENTS.md
`;
  try {
    await writeFile(join(target, 'SKILL.md'), template.replaceAll('{{name}}', name), { flag: 'wx' });
    await writeFile(join(target, 'AGENTS.md'), map, { flag: 'wx' });
  } catch (error) {
    await rm(target, { recursive: true, force: true });
    throw error;
  }
  process.stdout.write(`已创建 skills/${name}/。\n填写描述与正文，并更新 skills/AGENTS.md 后，运行 npm run check。\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
