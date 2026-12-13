#!/usr/bin/env node
// Run the check, read-only, on recent pull requests of real projects that use an
// ai-policy.dev policy, and print what it would report. Nothing is posted.
//
//   GITHUB_TOKEN=... node scripts/real-world.js vitest-dev/vitest netbox-community/netbox
//   options: --count 20 (pull requests per repository), --json

import { run, createApi } from '../src/action.js';

const args = process.argv.slice(2);
const count = Number(args[args.indexOf('--count') + 1]) || 20;
const repos = args.filter((a, i) => a.includes('/') && args[i - 1] !== '--count');
const token = process.env.GITHUB_TOKEN;
if (!token || !repos.length) {
  console.error('usage: GITHUB_TOKEN=... node scripts/real-world.js owner/repo [...] [--count N] [--json]');
  process.exit(2);
}

const raw = createApi(token);
const memo = new Map();
const api = (method, path, body) => {
  if (method !== 'GET') throw new Error(`refusing ${method} in a read-only run`);
  if (!memo.has(path)) memo.set(path, raw(method, path, body));
  return memo.get(path);
};

const rows = [];
for (const repo of repos) {
  const prs = await raw('GET', `/repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=${count}`);
  for (const pr of prs ?? []) {
    const out = await run({ event: { repository: { full_name: repo }, pull_request: pr }, api, options: { comment: 'false' }, log: () => {} });
    const lines = (out.report ?? '').split('\n').filter((l) => /^- \*\*/.test(l));
    rows.push({ repo, number: pr.number, merged: Boolean(pr.merged_at), author: pr.user?.login, result: out.result, findings: lines });
  }
}

if (args.includes('--json')) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  const tally = {};
  for (const r of rows) tally[r.result] = (tally[r.result] ?? 0) + 1;
  console.log(`Checked ${rows.length} closed pull requests in ${repos.length} repositories:`, tally);
  for (const r of rows.filter((r) => r.result !== 'pass')) {
    console.log(`\n${r.repo}#${r.number} (${r.merged ? 'merged' : 'closed'}, ${r.author}): ${r.result}`);
    for (const f of r.findings) console.log('  ' + f.slice(0, 220));
  }
}
