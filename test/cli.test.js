import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGhCommand } from '../src/cli.js';

const BIN = fileURLToPath(new URL('../bin/ai-policy-enforcer.js', import.meta.url));

function repo(policy) {
  const dir = mkdtempSync(join(tmpdir(), 'ape-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'commit.gpgsign', 'false');
  writeFileSync(join(dir, 'AI_POLICY.md'), policy);
  git('add', '.');
  git('commit', '-q', '-m', 'policy');
  git('checkout', '-q', '-b', 'feature');
  return { dir, git };
}

const DISALLOWED = 'Based on https://ai-policy.dev/policies/ai-disallowed/1.0.0 .\n';

test('check: finds an AI trailer on the branch and exits 1', () => {
  const { dir, git } = repo(DISALLOWED);
  writeFileSync(join(dir, 'a.txt'), 'a');
  git('add', '.');
  git('commit', '-q', '-m', 'change\n\nCo-Authored-By: Claude <noreply@anthropic.com>');
  const r = spawnSync(process.execPath, [BIN, 'check', '--base', 'main'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /DOES NOT MATCH/);
  const ok = spawnSync(process.execPath, [BIN, 'check', '--base', 'main', '--fail-on', 'never', '--json'], { cwd: dir, encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).outcome, 'violation');
});

test('hook: denies gh pr create when the branch breaks the policy', () => {
  const { dir, git } = repo(DISALLOWED);
  git('branch', '-q', 'origin-main', 'main');
  writeFileSync(join(dir, 'a.txt'), 'a');
  git('add', '.');
  git('commit', '-q', '-m', 'change\n\nCo-Authored-By: Claude <noreply@anthropic.com>');
  git('update-ref', 'refs/remotes/origin/main', 'main');
  const input = JSON.stringify({ tool_name: 'Bash', cwd: dir, tool_input: { command: 'gh pr create --title "Fix" --body "Fixes it"' } });
  const r = spawnSync(process.execPath, [BIN, 'hook'], { input, encoding: 'utf8' });
  assert.equal(r.status, 0);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /any-ai/);
});

test('hook: ignores other commands and bad input', () => {
  const other = spawnSync(process.execPath, [BIN, 'hook'], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls' } }), encoding: 'utf8' });
  assert.equal(other.status, 0);
  assert.equal(other.stdout, '');
  const bad = spawnSync(process.execPath, [BIN, 'hook'], { input: 'not json', encoding: 'utf8' });
  assert.equal(bad.status, 0);
});

test('parseGhCommand reads title, body and body file', () => {
  assert.deepEqual(parseGhCommand(`cd x && gh pr create --title "A b" --body 'It "works"'`), { title: 'A b', body: 'It "works"' });
  assert.deepEqual(parseGhCommand('gh pr create -t T -F body.md; echo done'), { title: 'T', bodyFile: 'body.md' });
  assert.deepEqual(parseGhCommand('gh pr create --body=Hi --fill'), { body: 'Hi', fill: true });
  assert.equal(parseGhCommand('gh pr view 3'), null);
});
