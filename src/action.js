#!/usr/bin/env node
// GitHub Action entry point. It reads the policy and the pull request through
// the GitHub API and never checks out or runs the pull request's code, so it is
// safe to use with `pull_request_target` on pull requests from forks.

import { appendFileSync, readFileSync } from 'node:fs';
import { findPolicy } from './policy.js';
import { evaluate, outcome } from './evaluate.js';
import { markdownReport, COMMENT_MARKER } from './report.js';
import { isAgentLogin } from './markers.js';

const TEMPLATE_FILES = [
  '.github/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'pull_request_template.md',
  'PULL_REQUEST_TEMPLATE.md',
  'docs/pull_request_template.md',
];

const MAINTAINER_ROLES = ['OWNER', 'MEMBER', 'COLLABORATOR'];

export function input(name, fallback = '') {
  const value = process.env[`INPUT_${name.replace(/ /g, '_').toUpperCase()}`];
  return value === undefined || value === '' ? fallback : value.trim();
}

export function createApi(token, base = process.env.GITHUB_API_URL || 'https://api.github.com') {
  return async function api(method, path, body) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
        'user-agent': 'ai-policy-enforcer',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      const err = new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? {} : res.json();
  };
}

/**
 * Run the check for one pull_request event. Exported for tests.
 * @param {{ event: any, api: ReturnType<typeof createApi>, options: Record<string, string>, log?: (s: string) => void }} ctx
 */
export async function run({ event, api, options, log = console.log }) {
  const pr = event.pull_request;
  if (!pr) {
    log('This event has no pull request; nothing to check.');
    return { result: 'skipped' };
  }
  const repo = event.repository.full_name;
  const ignored = (options['ignore-authors'] || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (ignored.includes(String(pr.user?.login).toLowerCase())) {
    log(`Author ${pr.user.login} is in ignore-authors; skipping.`);
    return { result: 'skipped' };
  }
  // Dependency bots and other automation are not contributors; AI agents are kept.
  if (pr.user?.type === 'Bot' && !isAgentLogin(pr.user.login)) {
    log(`Author ${pr.user.login} is a bot that is not a known AI agent; skipping.`);
    return { result: 'skipped' };
  }
  // Contribution policies are written for outside contributors. Maintainers
  // are skipped unless the workflow asks for them.
  if (options['check-maintainers'] !== 'true' && MAINTAINER_ROLES.includes(pr.author_association)) {
    log(`Author ${pr.user?.login} is a ${pr.author_association.toLowerCase()} of the repository; skipping (set check-maintainers: true to include them).`);
    return { result: 'skipped' };
  }

  const readerFor = (gitRef) => async (path) => {
    const file = await api('GET', `/repos/${repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(gitRef)}`);
    if (!file || Array.isArray(file) || file.type !== 'file') return null;
    return Buffer.from(file.content, 'base64').toString('utf8');
  };
  const readFile = readerFor(pr.base.ref);
  const policyOptions = { override: options.policy, policyPath: options['policy-path'] };

  let policy = await findPolicy(readFile, policyOptions);
  // A pull request into an older or feature branch is still covered by the
  // project's policy on its default branch.
  const defaultBranch = event.repository.default_branch ?? pr.base.repo?.default_branch;
  if (!policy.found && defaultBranch && defaultBranch !== pr.base.ref) {
    policy = await findPolicy(readerFor(defaultBranch), policyOptions);
    if (policy.found) policy.file = `${policy.file} (on ${defaultBranch})`;
  }
  for (const w of policy.warnings) log(`warning: ${w}`);
  if (!policy.found) {
    log('No AI contribution policy found (AI_POLICY.md or CONTRIBUTING.md with a recognisable policy). Nothing to check.');
    return { result: 'no-policy' };
  }

  const commits = [];
  for (let page = 1; page <= 3; page++) {
    const batch = await api('GET', `/repos/${repo}/pulls/${pr.number}/commits?per_page=100&page=${page}`);
    if (!batch?.length) break;
    commits.push(...batch.map((c) => ({
      sha: c.sha,
      message: c.commit.message,
      authorName: c.commit.author?.name,
      authorEmail: c.commit.author?.email,
      authorLogin: c.author?.login,
    })));
    if (batch.length < 100) break;
  }

  let template = null;
  for (const path of TEMPLATE_FILES) {
    template = await readFile(path);
    if (template != null) break;
  }

  const result = evaluate(policy.rules, {
    title: pr.title,
    body: pr.body ?? '',
    author: { login: pr.user?.login, type: pr.user?.type },
    commits,
    template,
  });
  const status = outcome(result);
  const report = markdownReport(policy, result);

  if (options.comment !== 'false') await upsertComment(api, repo, pr.number, report, status, log);
  if (options.label) await syncLabel(api, repo, pr.number, options.label, status === 'violation', log);

  return { result: status, report, violations: result.findings.filter((f) => f.level === 'violation').length };
}

async function upsertComment(api, repo, number, body, status, log) {
  try {
    let existing = null;
    for (let page = 1; page <= 10 && !existing; page++) {
      const comments = await api('GET', `/repos/${repo}/issues/${number}/comments?per_page=100&page=${page}`);
      if (!comments?.length) break;
      existing = comments.find((c) => c.body?.includes(COMMENT_MARKER)) ?? null;
      if (comments.length < 100) break;
    }
    if (existing) await api('PATCH', `/repos/${repo}/issues/comments/${existing.id}`, { body });
    else if (status !== 'pass') await api('POST', `/repos/${repo}/issues/${number}/comments`, { body });
  } catch (err) {
    if (err.status === 403) log('warning: no permission to comment (fork pull requests on the pull_request event get a read-only token; use pull_request_target). The report is in the job summary.');
    else throw err;
  }
}

async function syncLabel(api, repo, number, label, wanted, log) {
  try {
    if (wanted) await api('POST', `/repos/${repo}/issues/${number}/labels`, { labels: [label] });
    else await api('DELETE', `/repos/${repo}/issues/${number}/labels/${encodeURIComponent(label)}`);
  } catch (err) {
    if (err.status === 403) log('warning: no permission to change labels.');
    else throw err;
  }
}

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

export async function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const token = input('token', process.env.GITHUB_TOKEN || '');
  if (!token) throw new Error('No token. Pass `token: ${{ github.token }}`.');
  const options = {
    policy: input('policy'),
    'policy-path': input('policy-path'),
    comment: input('comment', 'true'),
    label: input('label'),
    'fail-on': input('fail-on', 'never'),
    'ignore-authors': input('ignore-authors'),
    'check-maintainers': input('check-maintainers', 'false'),
  };
  const out = await run({ event, api: createApi(token), options });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `result=${out.result}\nviolations=${out.violations ?? 0}\n`);
  if (out.report && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, out.report.replace(COMMENT_MARKER, '') + '\n');
  if (out.report) console.log(out.report);
  const failOn = options['fail-on'];
  if ((failOn === 'violation' && out.result === 'violation') || (failOn === 'notice' && ['violation', 'notice'].includes(out.result))) {
    console.log(`::error::The pull request does not match the AI contribution policy (fail-on: ${failOn}).`);
    process.exitCode = 1;
  }
}
