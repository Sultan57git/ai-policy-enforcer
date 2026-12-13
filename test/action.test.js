import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/action.js';
import { COMMENT_MARKER } from '../src/report.js';

const b64 = (s) => Buffer.from(s).toString('base64');
const policyText = '# AI Contribution Policy\n\nBased on https://ai-policy.dev/policies/ai-disallowed/1.0.0 .\n';

function fakeApi({ files = {}, commits = [], comments = [] } = {}) {
  const calls = [];
  const api = async (method, path, body) => {
    calls.push({ method, path, body });
    const content = path.match(/\/contents\/(.+)\?ref=/);
    if (method === 'GET' && content) {
      const file = files[decodeURIComponent(content[1])];
      return file == null ? null : { type: 'file', content: b64(file) };
    }
    if (method === 'GET' && /\/pulls\/\d+\/commits/.test(path)) return path.includes('page=1') ? commits : [];
    if (method === 'GET' && /\/issues\/\d+\/comments/.test(path)) return path.includes('page=1') ? comments : [];
    return {};
  };
  return { api, calls };
}

const event = (body = 'A fix.') => ({
  repository: { full_name: 'o/r' },
  pull_request: { number: 7, title: 'Fix', body, user: { login: 'someone', type: 'User' }, base: { ref: 'main' } },
});
const aiCommit = { sha: 'abc1234', commit: { message: 'x\n\nCo-Authored-By: Claude <noreply@anthropic.com>', author: { name: 'A', email: 'a@x' } }, author: { login: 'someone' } };

test('posts one comment on a violation, read from the base branch only', async () => {
  const { api, calls } = fakeApi({ files: { 'AI_POLICY.md': policyText }, commits: [aiCommit] });
  const out = await run({ event: event(), api, options: { comment: 'true', label: 'ai-policy' }, log: () => {} });
  assert.equal(out.result, 'violation');
  assert.ok(calls.every((c) => !c.path.includes('/contents/') || c.path.endsWith('?ref=main')));
  const post = calls.find((c) => c.method === 'POST' && c.path.endsWith('/issues/7/comments'));
  assert.ok(post.body.body.startsWith(COMMENT_MARKER));
  assert.ok(calls.some((c) => c.method === 'POST' && c.path.endsWith('/labels')));
});

test('updates its earlier comment instead of adding another', async () => {
  const { api, calls } = fakeApi({ files: { 'AI_POLICY.md': policyText }, commits: [], comments: [{ id: 99, body: `${COMMENT_MARKER}\nold` }] });
  const out = await run({ event: event(), api, options: { comment: 'true' }, log: () => {} });
  assert.equal(out.result, 'pass');
  assert.ok(calls.some((c) => c.method === 'PATCH' && c.path.endsWith('/comments/99')));
  assert.ok(!calls.some((c) => c.method === 'POST'));
});

test('stays quiet on a pass with no earlier comment', async () => {
  const { api, calls } = fakeApi({ files: { 'AI_POLICY.md': policyText } });
  await run({ event: event(), api, options: { comment: 'true' }, log: () => {} });
  assert.ok(!calls.some((c) => c.method !== 'GET'));
});

test('no policy means nothing to do', async () => {
  const { api } = fakeApi();
  const out = await run({ event: event(), api, options: {}, log: () => {} });
  assert.equal(out.result, 'no-policy');
});

test('a read-only token does not fail the check', async () => {
  const { api: base } = fakeApi({ files: { 'AI_POLICY.md': policyText }, commits: [aiCommit] });
  const api = async (method, path, body) => {
    if (method !== 'GET') throw Object.assign(new Error('forbidden'), { status: 403 });
    return base(method, path, body);
  };
  const logs = [];
  const out = await run({ event: event(), api, options: { comment: 'true' }, log: (s) => logs.push(s) });
  assert.equal(out.result, 'violation');
  assert.ok(logs.some((l) => l.includes('pull_request_target')));
});

test('ignored authors are skipped', async () => {
  const { api } = fakeApi({ files: { 'AI_POLICY.md': policyText } });
  const out = await run({ event: event(), api, options: { 'ignore-authors': 'someone' }, log: () => {} });
  assert.equal(out.result, 'skipped');
});

test('maintainers and non-agent bots are skipped by default', async () => {
  const { api } = fakeApi({ files: { 'AI_POLICY.md': policyText }, commits: [aiCommit] });
  const member = event();
  member.pull_request.author_association = 'MEMBER';
  assert.equal((await run({ event: member, api, options: {}, log: () => {} })).result, 'skipped');
  assert.equal((await run({ event: member, api, options: { 'check-maintainers': 'true', comment: 'false' }, log: () => {} })).result, 'violation');
  const bot = event();
  bot.pull_request.user = { login: 'renovate[bot]', type: 'Bot' };
  assert.equal((await run({ event: bot, api, options: {}, log: () => {} })).result, 'skipped');
});

test('falls back to the default branch policy for pull requests into other branches', async () => {
  const calls = [];
  const api = async (method, path) => {
    calls.push(path);
    if (path.includes('/contents/AI_POLICY.md?ref=main')) return { type: 'file', content: b64(policyText) };
    if (/\/pulls\/\d+\/commits/.test(path)) return path.includes('page=1') ? [aiCommit] : [];
    return null;
  };
  const e = event();
  e.repository.default_branch = 'main';
  e.pull_request.base.ref = 'rust-rewrite';
  const out = await run({ event: e, api, options: { comment: 'false' }, log: () => {} });
  assert.equal(out.result, 'violation');
  assert.match(out.report, /AI_POLICY\.md \(on main\)/);
});
