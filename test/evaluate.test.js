import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, outcome } from '../src/evaluate.js';
import { knownPolicies } from '../src/policy.js';
import { markdownReport, textReport } from '../src/report.js';

const rulesOf = (slug) => knownPolicies().find((p) => p.slug === slug).rules;
const claudeCommit = {
  sha: 'abc1234def',
  message: 'Fix parser\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>',
};
const plainCommit = { sha: 'fff0000aaa', message: 'Fix parser edge case' };
const footer = 'Fixes the parser.\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)';

test('AI Disallowed: an AI trailer is a violation', () => {
  const r = evaluate(rulesOf('ai-disallowed'), { body: 'Fixes the parser.', commits: [claudeCommit] });
  assert.equal(outcome(r), 'violation');
  const f = r.findings.find((f) => f.rule === 'any-ai');
  assert.equal(f.evidence[0].where, 'commit abc1234');
});

test('AI Disallowed: nothing to see passes, but reviewer items remain', () => {
  const r = evaluate(rulesOf('ai-disallowed'), { body: 'Fixes the parser.', commits: [plainCommit] });
  assert.equal(outcome(r), 'pass');
  assert.ok(r.findings.some((f) => f.level === 'manual' && f.rule === 'human-authorship'));
});

test('AI Allowed: AI signatures are fine', () => {
  const r = evaluate(rulesOf('ai-allowed'), { body: footer, commits: [claudeCommit] });
  assert.equal(outcome(r), 'pass');
});

test('Human Voice: AI code is fine, a stock footer in the description is a notice', () => {
  const codeOnly = evaluate(rulesOf('human-voice'), { body: 'I fixed the parser.', commits: [claudeCommit] });
  assert.equal(outcome(codeOnly), 'pass');
  const withFooter = evaluate(rulesOf('human-voice'), { body: footer, commits: [plainCommit] });
  assert.equal(outcome(withFooter), 'notice');
  assert.ok(withFooter.findings.some((f) => f.rule === 'raw-ai-output'));
});

test('Human Responsible: notes about AI tools are not wanted', () => {
  const r = evaluate(rulesOf('human-responsible'), { body: 'I fixed the parser.', commits: [claudeCommit] });
  assert.equal(outcome(r), 'violation');
  assert.ok(r.findings.some((f) => f.rule === 'ai-disclosure' && f.type === 'forbids'));
});

test('requires ai-disclosure: a plain-words note satisfies it', () => {
  const rules = { permits: [], requires: ['ai-disclosure'], forbids: [] };
  assert.equal(outcome(evaluate(rules, { body: 'Small fix.' })), 'notice');
  assert.equal(outcome(evaluate(rules, { body: 'Small fix.\n\nAI disclosure: none, no AI tools were used.' })), 'pass');
  assert.equal(outcome(evaluate(rules, { body: 'Small fix. I used Claude to draft the test.' })), 'pass');
  assert.equal(outcome(evaluate(rules, { body: 'x', commits: [claudeCommit] })), 'pass');
});

test('guidelines: untouched template and unticked checklist; empty is not flagged', () => {
  const rules = { permits: [], requires: ['guidelines'], forbids: [] };
  assert.equal(outcome(evaluate(rules, { body: '' })), 'pass');
  const template = '## What\n\n- [ ] I ran the tests';
  assert.match(evaluate(rules, { body: template, template }).findings[0].message, /template, unchanged/);
  assert.match(evaluate(rules, { body: 'Change\n- [ ] tests\n- [ ] docs', template: 'other' }).findings[0].message, /None of the 2/);
  assert.equal(outcome(evaluate(rules, { body: 'Change\n- [x] tests\n- [ ] docs' })), 'pass');
});

test('reports name the policy, the evidence and the limits', () => {
  const policy = { found: true, file: 'AI_POLICY.md', source: 'permalink', policy: { slug: 'ai-disallowed', version: '1.0.0', name: 'AI Disallowed', url: 'https://ai-policy.dev/policies/ai-disallowed/1.0.0' }, rules: rulesOf('ai-disallowed'), warnings: [] };
  const r = evaluate(policy.rules, { body: 'x', commits: [claudeCommit] });
  const md = markdownReport(policy, r);
  assert.match(md, /\[AI Disallowed 1\.0\.0\]\(https:\/\/ai-policy\.dev\/policies\/ai-disallowed\/1\.0\.0\)/);
  assert.match(md, /commit abc1234/);
  assert.match(md, /does not mean no AI was used/);
  assert.match(textReport(policy, r), /DOES NOT MATCH/);
});

test('real case: fast-check #7792 added an AI note under a policy that forbids them', () => {
  // https://github.com/dubzzz/fast-check/pull/7792 (closed without merge)
  const body = 'Docs-only change; each new link was checked and loads (HTTP 200).\n\n_This PR was prepared with AI assistance (Claude Code)._';
  const commits = [{ sha: '0000000aaaa', message: 'Fix Svelte tutorial link\n\nAssisted-by: Claude Code' }];
  const r = evaluate(rulesOf('human-responsible'), { body, commits });
  assert.equal(outcome(r), 'violation');
  assert.ok(r.findings.find((f) => f.rule === 'ai-disclosure').evidence.length >= 1);
});
