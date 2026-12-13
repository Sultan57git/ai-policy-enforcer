import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findPolicy, identify, knownPolicies } from '../src/policy.js';
import { parseFrontmatter } from '../src/frontmatter.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

test('bundles the four ai-policy.dev policies with their rules', () => {
  const slugs = knownPolicies().map((p) => `${p.slug}@${p.version}`);
  assert.deepEqual(slugs, ['ai-allowed@1.0.0', 'ai-disallowed@1.0.0', 'human-responsible@1.0.0', 'human-voice@1.0.0']);
  const disallowed = knownPolicies().find((p) => p.slug === 'ai-disallowed');
  assert.deepEqual(disallowed.rules, { permits: [], requires: ['guidelines', 'human-authorship'], forbids: ['any-ai'] });
});

test('parses frontmatter with quoted values and inline lists', () => {
  const { data, body } = parseFrontmatter("---\nname: X\nversion: '1.2.3'\nrules:\n  forbids: [any-ai, agents]\n---\n# Body\n");
  assert.equal(data.version, '1.2.3');
  assert.deepEqual(data.rules.forbids, ['any-ai', 'agents']);
  assert.equal(body, '# Body\n');
});

test('Vitest policy: recognised from its ai-policy.dev link', () => {
  const r = identify(fixture('vitest-dev_vitest.AI_POLICY.md'));
  assert.equal(r.source, 'permalink');
  assert.equal(r.policy.slug, 'human-voice');
  assert.equal(r.policy.version, '1.0.0');
});

test('NetBox policy: recognised from its ai-policy.dev link', () => {
  const r = identify(fixture('netbox-community_netbox.AI_POLICY.md'));
  assert.equal(r.source, 'permalink');
  assert.equal(r.policy.slug, 'human-voice');
});

test('TanStack Query policy has no versioned link, so it is recognised by its text', () => {
  const r = identify(fixture('TanStack_query.AI_POLICY.md'));
  assert.equal(r.source, 'text-match');
  assert.equal(r.policy.slug, 'human-voice');
});

test('frontmatter rules in the repository win', () => {
  const r = identify('---\nrules:\n  forbids: [agents]\n  requires: [ai-disclosure]\n---\nOur policy.');
  assert.equal(r.source, 'frontmatter');
  assert.deepEqual(r.rules, { permits: [], requires: ['ai-disclosure'], forbids: ['agents'] });
});

test('unknown rule ids are reported, not guessed', () => {
  const warnings = [];
  const r = identify('---\nrules:\n  forbids: [robots]\n---\n', warnings);
  assert.deepEqual(r.rules.forbids, []);
  assert.match(warnings[0], /Unknown rule "robots"/);
});

test('a link to an unknown version falls back with a warning', () => {
  const warnings = [];
  const r = identify('Based on https://ai-policy.dev/policies/ai-disallowed/9.0.0 .', warnings);
  assert.equal(r.policy.version, '1.0.0');
  assert.match(warnings[0], /does not know yet/);
});

test('an unrelated CONTRIBUTING.md is not treated as a policy', () => {
  assert.equal(identify('# Contributing\n\nRun the tests before you open a pull request, please.\n'), null);
});

test('findPolicy searches AI_POLICY.md before CONTRIBUTING.md and accepts overrides', async () => {
  const files = { 'CONTRIBUTING.md': fixture('vitest-dev_vitest.AI_POLICY.md') };
  const found = await findPolicy(async (p) => files[p] ?? null);
  assert.equal(found.file, 'CONTRIBUTING.md');
  const over = await findPolicy(async () => null, { override: 'ai-disallowed' });
  assert.equal(over.source, 'override');
  assert.deepEqual(over.rules.forbids, ['any-ai']);
  const custom = await findPolicy(async () => null, { override: 'forbids=agents;requires=guidelines' });
  assert.deepEqual(custom.rules, { permits: [], requires: ['guidelines'], forbids: ['agents'] });
  const none = await findPolicy(async () => null);
  assert.equal(none.found, false);
});

test('sqlfluff policy is adapted from Human Voice with an unversioned link', () => {
  const warnings = [];
  const r = identify(fixture('sqlfluff_sqlfluff.AI_POLICY.md'), warnings);
  assert.equal(r.source, 'link');
  assert.equal(r.policy.slug, 'human-voice');
  assert.match(warnings[0], /may be adapted/);
});

test('fast-check and Kaneo policies are recognised by their text', () => {
  assert.equal(identify(fixture('dubzzz_fast-check.AI_POLICY.md')).policy.slug, 'human-responsible');
  assert.equal(identify(fixture('usekaneo_kaneo.AI_POLICY.md')).policy.slug, 'human-voice');
});
