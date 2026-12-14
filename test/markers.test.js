import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSignals, findDisclosure, isAgentLogin, MARKERS } from '../src/markers.js';

const tools = (pr) => findSignals(pr).map((s) => s.id);
const commit = (message, extra = {}) => ({ commits: [{ sha: '1234567890', message, ...extra }] });

// Each case is a format checked against the linked source in src/markers.js.
const CASES = [
  ['claude-code-trailer', commit('x\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')],
  ['claude-code-trailer', commit('x\n\nCo-authored-by: Claude <noreply@anthropic.com>')],
  ['claude-code-footer', { body: 'Text\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)' }],
  ['codex-trailer', commit('x\n\nCo-authored-by: Codex <noreply@openai.com>')],
  ['codex-trailer', commit('x\n\nCo-authored-by: Codex <codex@openai.com>')],
  ['codex-footer', { body: 'Generated with [Codex](https://openai.com/codex/).' }],
  ['copilot-agent-trailer', commit('x\n\nCo-authored-by: copilot-swe-agent[bot] <198982749+Copilot@users.noreply.github.com>')],
  ['cursor-made-with', commit('x\n\nMade-with: Cursor')],
  ['cursor-trailer', commit('x\n\nCo-authored-by: Cursor <cursoragent@cursor.com>')],
  ['aider-trailer', commit('x\n\nCo-authored-by: aider (gpt-5) <aider@aider.chat>')],
  ['aider-author', commit('x', { authorName: 'Jane Doe (aider)' })],
  ['devin-trailer', commit('x\n\nCo-Authored-By: Devin AI <158243242+devin-ai-integration[bot]@users.noreply.github.com>')],
  ['devin-footer', { body: 'Link to Devin session: https://app.devin.ai/sessions/abc' }],
  ['openhands-trailer', commit('x\n\nCo-authored-by: openhands <openhands@all-hands.dev>')],
  ['jules-footer', { body: '*PR created automatically by Jules for task [1](https://jules.google.com/task/1) started by @u*' }],
  ['amp-trailer', commit('x\n\nAmp-Thread-ID: https://ampcode.com/threads/T-0000')],
  ['lovable-trailer', commit('x\n\nCo-authored-by: Lovable <159125892+lovable-dev[bot]@users.noreply.github.com>')],
  ['lovable-trailer', commit('x\n\nX-Lovable-Edit-ID: edt-725548a2-a6b1-4d81-b79b-7d74ccbcb0c9')],
  ['lovable-agent', commit('x', { authorLogin: 'lovable-dev[bot]', authorName: 'gpt-engineer-app[bot]' })],
  ['assisted-by-trailer', commit('x\n\nAssisted-by: Claude Code')],
];

for (const [id, pr] of CASES) {
  test(`detects ${id}`, () => assert.ok(tools(pr).includes(id), JSON.stringify(findSignals(pr))));
}

test('agent accounts', () => {
  for (const login of ['Copilot', 'devin-ai-integration[bot]', 'google-labs-jules[bot]', 'cursor[bot]', 'claude[bot]', 'openhands-agent', 'coderabbitai[bot]', 'lovable-dev[bot]', 'gpt-engineer-app[bot]']) {
    assert.ok(isAgentLogin(login), login);
  }
  for (const login of ['renovate[bot]', 'dependabot[bot]', 'copilot-fan', 'octocat']) assert.ok(!isAgentLogin(login), login);
  assert.deepEqual(tools({ author: { login: 'devin-ai-integration[bot]' } }), ['devin-agent']);
});

test('ordinary text is not flagged', () => {
  const pr = {
    title: 'Fix Claude API client retry',
    body: 'This fixes how we call the Claude and Codex APIs. Co-authored-by: Jane <jane@example.com>\n\nTested with cursor movement keys.',
    commits: [{ sha: 'a', message: 'Fix\n\nCo-authored-by: Jane Doe <jane@example.com>\nSigned-off-by: Jane Doe <jane@example.com>' }],
  };
  assert.deepEqual(findSignals(pr), []);
  assert.deepEqual(findDisclosure(pr), []);
});

test('every marker has a source link', () => {
  for (const m of MARKERS) assert.match(m.source, /^https:\/\//, m.id);
});

test('cursor as a programming word is not an AI note', () => {
  for (const body of [
    'Switch the list endpoint to using cursor pagination.',
    'Using cursor-based paging instead of offsets.',
    'This uses Cursor pagination for the feed.',
    'Fixed the bug by using cursors from the driver.',
  ]) assert.deepEqual(findDisclosure({ body }), [], body);
});

test('Cursor the tool is still an AI note', () => {
  for (const body of ['I used Cursor to write the tests.', 'Written with Cursor and checked by hand.', 'Generated with Lovable.']) {
    assert.equal(findDisclosure({ body }).length, 1, body);
  }
});
