/**
 * [INPUT]: 依赖 yaml、共享名称规则与当前工作目录内的技能文件。
 * [OUTPUT]: 输出校验计数及文件诊断；无效技能或越界布局返回退出码 1。
 * [POS]: scripts/ 的只读校验命令；由本地开发和 GitHub CI 共用。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { lstat, readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { parseDocument } from 'yaml';
import { isSkillName } from './skill-utils.mjs';

const root = process.cwd();
const errors = [];
const names = new Map();
let count = 0;

function report(file, message) {
  const location = relative(root, file).split(sep).join('/');
  errors.push(`${location}: ${message}`);
}

async function checkSkill(directory) {
  const file = join(root, 'skills', directory, 'SKILL.md');
  let source;
  try {
    source = (await readFile(file, 'utf8')).replaceAll('\r\n', '\n');
  } catch (error) {
    report(file, `无法读取技能入口：${error.message}`);
    return;
  }
  count += 1;
  if (!isSkillName(directory)) {
    report(file, '技能目录名称须为 1–64 个小写字母、数字或单连字符。');
  }
  if (/\{\{(?:name|description|instructions)\}\}/u.test(source)) {
    report(file, '存在未填写的模板标记。');
    return;
  }
  const sections = source.match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/u);
  if (!sections) {
    report(file, '必须以 YAML frontmatter 开头，并用 --- 分隔正文。');
    return;
  }
  const document = parseDocument(sections[1]);
  if (document.errors.length > 0) {
    report(file, `YAML 无效：${document.errors.map((error) => error.message).join('；')}`);
    return;
  }
  let metadata;
  try {
    metadata = document.toJS();
  } catch (error) {
    report(file, `YAML 无效：${error.message}`);
    return;
  }
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    report(file, 'YAML frontmatter 必须是字段映射。');
    return;
  }
  if (!isSkillName(metadata.name)) {
    report(file, 'name 须为 1–64 个小写字母、数字或单连字符。');
  } else {
    if (metadata.name !== directory) {
      report(file, 'name 必须与技能目录名称一致。');
    }
    if (names.has(metadata.name)) {
      report(file, `技能 name 重复，首次出现于 ${names.get(metadata.name)}。`);
    } else {
      names.set(metadata.name, `skills/${directory}/SKILL.md`);
    }
  }
  if (typeof metadata.description !== 'string'
    || metadata.description.trim().length === 0
    || Array.from(metadata.description).length > 1024) {
    report(file, 'description 必须是 1–1024 个字符的非空字符串。');
  }
  if (sections[2].trim().length === 0) {
    report(file, '技能正文不能为空。');
  }
}

async function checkLayout(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const file = join(directory, entry.name);
    if (entry.isDirectory() && entry.name !== '.git' && entry.name !== 'node_modules') {
      await checkLayout(file);
    } else if (entry.isFile() && entry.name === 'SKILL.md') {
      const parts = relative(root, file).split(sep);
      if (parts.length !== 3 || parts[0] !== 'skills') {
        report(file, '技能入口只允许放在 skills/<name>/SKILL.md。');
      }
    }
  }
}

try {
  if (process.argv.length !== 2) {
    throw new Error('用法：npm run skills:check');
  }
  const skillsRoot = join(root, 'skills');
  if (!(await lstat(skillsRoot)).isDirectory()) {
    throw new Error('skills 必须是实际目录，不能是符号链接。');
  }
  const entries = await readdir(skillsRoot, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));
  for (const entry of entries) {
    if (entry.isDirectory()) {
      await checkSkill(entry.name);
    } else if (entry.isSymbolicLink()) {
      report(join(skillsRoot, entry.name), '技能目录成员不能是符号链接。');
    }
  }
  await checkLayout(root);
  if (errors.length > 0) {
    process.stderr.write(`${errors.join('\n')}\n技能校验失败：${errors.length} 个问题。\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`技能校验通过：${count} 个技能。\n`);
  }
} catch (error) {
  process.stderr.write(`技能校验失败：${error.message}\n`);
  process.exitCode = 1;
}
