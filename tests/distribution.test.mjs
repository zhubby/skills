/**
 * [INPUT]: 依赖锁定版本的 skills CLI、真实模板和 Node.js 临时文件 API。
 * [OUTPUT]: 验证模板不会被发现，完成的技能可被发现并安装到两个 agent。
 * [POS]: tests/ 的分发边界测试；源码、安装结果与 CLI 状态均写入临时目录。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, cp, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = fileURLToPath(import.meta.resolve('skills/bin/cli.mjs'));

async function fixture(t) {
  const base = await mkdtemp(join(tmpdir(), 'skills-distribution-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const source = join(base, 'source');
  const consumer = join(base, 'consumer');
  await mkdir(join(source, 'skills'), { recursive: true });
  await mkdir(consumer);
  await cp(join(root, 'templates'), join(source, 'templates'), { recursive: true });
  for (const file of ['AGENTS.md', 'README.md', 'skills/AGENTS.md']) {
    await copyFile(join(root, file), join(source, file));
  }
  return { base, source, consumer };
}

function run(command, args, cwd, base) {
  const result = spawnSync(process.execPath, [command, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 20_000,
    env: {
      ...process.env,
      CI: '1',
      DISABLE_TELEMETRY: '1',
      DO_NOT_TRACK: '1',
      FORCE_COLOR: '0',
      NODE_DISABLE_COMPILE_CACHE: '1',
      XDG_STATE_HOME: join(base, 'state'),
    },
  });
  assert.ifError(result.error);
  return result;
}

test('官方 CLI 在空库中不会把模板当成技能，包括完整深度搜索', async (t) => {
  const { base, source, consumer } = await fixture(t);
  for (const options of [[], ['--full-depth']]) {
    const result = run(cli, ['add', source, '--list', ...options], consumer, base);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout + result.stderr, /No (?:valid )?skills found/);
  }
  assert.deepEqual(await readdir(consumer), []);
});

test('完成的技能可列出并完整复制到 Codex 和 Claude Code 项目目录', async (t) => {
  const { base, source, consumer } = await fixture(t);
  const generated = run(join(root, 'scripts', 'new-skill.mjs'), ['distribution-smoke'], source, base);
  assert.equal(generated.status, 0, generated.stderr);
  const skill = join(source, 'skills', 'distribution-smoke');
  const draft = await readFile(join(skill, 'SKILL.md'), 'utf8');
  const content = draft
    .replace('{{description}}', '分发测试使用的临时技能。')
    .replace('{{instructions}}', '读取 [参考资料](references/guide.md) 后给出建议。');
  await writeFile(join(skill, 'SKILL.md'), content);
  await mkdir(join(skill, 'references'));
  await writeFile(join(skill, 'references', 'guide.md'), '# 分发参考资料\n');
  const checked = run(join(root, 'scripts', 'check-skills.mjs'), [], source, base);
  assert.equal(checked.status, 0, checked.stderr);

  const listed = run(cli, ['add', source, '--list'], consumer, base);
  assert.equal(listed.status, 0, listed.stdout + listed.stderr);
  assert.match(listed.stdout, /distribution-smoke/);
  assert.deepEqual(await readdir(consumer), []);

  const installed = run(cli, [
    'add', source, '--skill', 'distribution-smoke',
    '--agent', 'codex', 'claude-code', '--yes', '--copy',
  ], consumer, base);
  assert.equal(installed.status, 0, installed.stdout + installed.stderr);
  for (const directory of ['.agents/skills/distribution-smoke', '.claude/skills/distribution-smoke']) {
    const target = join(consumer, directory);
    assert.equal((await lstat(target)).isSymbolicLink(), false);
    assert.equal(await readFile(join(target, 'SKILL.md'), 'utf8'), content);
    assert.equal(await readFile(join(target, 'references', 'guide.md'), 'utf8'), '# 分发参考资料\n');
    assert.equal(await readFile(join(target, 'AGENTS.md'), 'utf8'), await readFile(join(skill, 'AGENTS.md'), 'utf8'));
  }
  const lock = JSON.parse(await readFile(join(consumer, 'skills-lock.json'), 'utf8'));
  assert.ok(lock.skills['distribution-smoke']);
  assert.equal(await readFile(join(skill, 'SKILL.md'), 'utf8'), content);
});
