/**
 * [INPUT]: 依赖 Node.js 测试、进程与文件系统 API，以及真实开发命令。
 * [OUTPUT]: 验证创建边界、草稿完成流程与技能校验退出码。
 * [POS]: tests/ 的命令行为测试；所有写入均位于临时工作区。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = fileURLToPath(new URL('../scripts/', import.meta.url));

async function workspace(t) {
  const base = await mkdtemp(join(tmpdir(), 'skills-commands-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const root = join(base, 'workspace');
  await mkdir(join(root, 'skills'), { recursive: true });
  return root;
}

function run(root, script, args = []) {
  const result = spawnSync(process.execPath, [join(scripts, script), ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 10_000,
  });
  assert.ifError(result.error);
  return result;
}

const validSkill = '---\nname: review-code\ndescription: 审查代码并给出修改建议。\n---\n\n# 代码审查\n\n读取变更并报告缺陷。\n';

async function writeSkill(root, directory = 'review-code', content = validSkill) {
  const target = join(root, 'skills', directory);
  await mkdir(target, { recursive: true });
  await writeFile(join(target, 'SKILL.md'), content);
}

test('空技能目录通过校验，并忽略目录地图', async (t) => {
  const root = await workspace(t);
  await writeFile(join(root, 'skills', 'AGENTS.md'), '# 技能地图\n');
  const result = run(root, 'check-skills.mjs');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /0/);
});

test('新建技能生成可完成的草稿和局部地图', async (t) => {
  const root = await workspace(t);
  const created = run(root, 'new-skill.mjs', ['review-code']);
  assert.equal(created.status, 0, created.stderr);
  const target = join(root, 'skills', 'review-code');
  assert.deepEqual((await readdir(target)).sort(), ['AGENTS.md', 'SKILL.md']);
  const draft = await readFile(join(target, 'SKILL.md'), 'utf8');
  assert.equal(run(root, 'check-skills.mjs').status, 1);
  await writeFile(join(target, 'SKILL.md'), draft
    .replace('{{description}}', '审查代码并给出修改建议。')
    .replace('{{instructions}}', '读取变更并报告缺陷。'));
  const checked = run(root, 'check-skills.mjs');
  assert.equal(checked.status, 0, checked.stderr);
});

test('非法名称和路径穿越不会创建文件', async (t) => {
  const root = await workspace(t);
  for (const name of ['../escape', join(root, 'escape'), 'BadName', '-bad', 'bad-', 'two--hyphens', 'a'.repeat(65)]) {
    const result = run(root, 'new-skill.mjs', [name]);
    assert.equal(result.status, 1, name);
    assert.match(result.stderr, /名称/);
  }
  assert.deepEqual(await readdir(join(root, 'skills')), []);
  assert.deepEqual(await readdir(root), ['skills']);
});

test('缺少名称或多余参数不会生成草稿', async (t) => {
  const root = await workspace(t);
  for (const args of [[], ['review-code', 'extra']]) {
    const result = run(root, 'new-skill.mjs', args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /用法/);
  }
  assert.deepEqual(await readdir(join(root, 'skills')), []);
});

test('重名操作保留已有文件', async (t) => {
  const root = await workspace(t);
  await writeSkill(root);
  const result = run(root, 'new-skill.mjs', ['review-code']);
  assert.equal(result.status, 1);
  assert.equal(await readFile(join(root, 'skills', 'review-code', 'SKILL.md'), 'utf8'), validSkill);
  assert.deepEqual(await readdir(join(root, 'skills', 'review-code')), ['SKILL.md']);
});

test('名称长度上限和数字名称可完成草稿', async (t) => {
  const root = await workspace(t);
  for (const name of ['a'.repeat(64), '123']) {
    const result = run(root, 'new-skill.mjs', [name]);
    assert.equal(result.status, 0, result.stderr);
    const file = join(root, 'skills', name, 'SKILL.md');
    const draft = await readFile(file, 'utf8');
    await writeFile(file, draft.replace('{{description}}', '描述用途。').replace('{{instructions}}', '执行技能步骤。'));
  }
  assert.equal(run(root, 'check-skills.mjs').status, 0);
});

test('合法 YAML 多行描述、CRLF 与可选资源通过校验', async (t) => {
  const root = await workspace(t);
  await writeSkill(root, 'review-code', '---\nname: review-code\ndescription: >\n  审查代码，\n  并给出修改建议。\nmetadata:\n  version: "1"\n---\n\n读取变更并报告缺陷。\n'.replaceAll('\n', '\r\n'));
  await mkdir(join(root, 'skills', 'review-code', 'references'));
  await writeFile(join(root, 'skills', 'review-code', 'references', 'guide.md'), '# 参考资料\n');
  const result = run(root, 'check-skills.mjs');
  assert.equal(result.status, 0, result.stderr);
});

test('无效技能报告文件位置和具体原因', async (t) => {
  const cases = [
    ['缺少 frontmatter', '# 代码审查\n正文。', /frontmatter/],
    ['损坏 YAML', '---\nname: [broken\n---\n正文。', /YAML/],
    ['重复 YAML 键', '---\nname: review-code\nname: review-code\ndescription: 代码审查。\n---\n正文。', /YAML/],
    ['非映射 YAML', '---\n- review-code\n---\n正文。', /映射/],
    ['缺少 name', '---\ndescription: 代码审查。\n---\n正文。', /name/],
    ['非法 name', validSkill.replace('name: review-code', 'name: Review-Code'), /name/],
    ['目录名不一致', validSkill.replace('name: review-code', 'name: other-skill'), /目录/],
    ['缺少 description', '---\nname: review-code\n---\n正文。', /description/],
    ['空 description', validSkill.replace('description: 审查代码并给出修改建议。', 'description: "  "'), /description/],
    ['非字符串 description', validSkill.replace('description: 审查代码并给出修改建议。', 'description: 42'), /description/],
    ['过长 description', validSkill.replace('审查代码并给出修改建议。', '文'.repeat(1025)), /description/],
    ['空正文', '---\nname: review-code\ndescription: 代码审查。\n---\n\n', /正文/],
    ['描述占位内容', validSkill.replace('审查代码并给出修改建议。', '{{description}}'), /模板/],
    ['正文占位内容', validSkill.replace('读取变更并报告缺陷。', '{{instructions}}'), /模板/],
  ];
  for (const [label, content, reason] of cases) {
    await t.test(label, async (t) => {
      const root = await workspace(t);
      await writeSkill(root, 'review-code', content);
      const result = run(root, 'check-skills.mjs');
      assert.equal(result.status, 1);
      assert.match(result.stderr, /skills\/review-code\/SKILL\.md/);
      assert.match(result.stderr, reason);
    });
  }
});

test('描述允许 1024 个字符', async (t) => {
  const root = await workspace(t);
  await writeSkill(root, 'review-code', validSkill.replace('审查代码并给出修改建议。', '文'.repeat(1024)));
  assert.equal(run(root, 'check-skills.mjs').status, 0);
});

test('缺少入口的技能目录校验失败', async (t) => {
  const root = await workspace(t);
  await mkdir(join(root, 'skills', 'unfinished'));
  const result = run(root, 'check-skills.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /skills\/unfinished\/SKILL\.md/);
});

test('重复技能名校验失败', async (t) => {
  const root = await workspace(t);
  await writeSkill(root);
  await writeSkill(root, 'other-directory');
  const result = run(root, 'check-skills.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /重复/);
});

test('标准目录外的技能入口不能被静默忽略', async (t) => {
  const root = await workspace(t);
  await mkdir(join(root, 'templates'));
  await writeFile(join(root, 'templates', 'SKILL.md'), validSkill);
  await writeFile(join(root, 'SKILL.md'), validSkill);
  const result = run(root, 'check-skills.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /templates\/SKILL\.md/);
  assert.match(result.stderr, /skills\/<name>/);
});

test('依赖目录与 Git 元数据不参与技能发现检查', async (t) => {
  const root = await workspace(t);
  for (const directory of ['node_modules/dependency', '.git/example']) {
    await mkdir(join(root, directory), { recursive: true });
    await writeFile(join(root, directory, 'SKILL.md'), validSkill);
  }
  assert.equal(run(root, 'check-skills.mjs').status, 0);
});

test('符号链接技能根目录不能把新文件写到目录外', async (t) => {
  const root = await workspace(t);
  const outside = join(root, '..', 'outside');
  await mkdir(outside);
  await rm(join(root, 'skills'), { recursive: true });
  await symlink(outside, join(root, 'skills'), 'dir');
  const created = run(root, 'new-skill.mjs', ['review-code']);
  assert.equal(created.status, 1);
  assert.deepEqual(await readdir(outside), []);
  const checked = run(root, 'check-skills.mjs');
  assert.equal(checked.status, 1);
});
