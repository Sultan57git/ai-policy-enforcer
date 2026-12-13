#!/usr/bin/env node
// Command line: check local commits before opening a pull request, or run as a
// Claude Code PreToolUse hook that stops `gh pr create` when the pull request
// would not match the project's AI contribution policy.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findPolicy } from './policy.js';
import { evaluate, outcome } from './evaluate.js';
import { textReport } from './report.js';

const HELP = `ai-policy-enforcer: check a contribution against a project's AI contribution policy

Usage:
  ai-policy-enforcer check [options]   check commits on this branch (and a description)
  ai-policy-enforcer hook              Claude Code PreToolUse hook (reads JSON on stdin)

Options for check:
  --base <ref>        compare against this ref (default: upstream/HEAD, origin/HEAD, then main/master)
  --body-file <path>  pull request description to check
  --body <text>       pull request description to check
  --title <text>      pull request title
  --policy <value>    use this policy instead of the repository's (e.g. human-voice@1.0.0)
  --policy-path <p>   read the policy from this file
  --json              print the result as JSON
  --fail-on <level>   exit 1 on "violation" (default) or "notice"; "never" always exits 0
`;

export async function main(argv = process.argv.slice(2)) {
  const [command, ...rest] = argv;
  if (command === 'hook') return hook();
  if (command !== 'check') {
    process.stdout.write(HELP);
    return command === '--help' || command === '-h' || !command ? 0 : 2;
  }
  const opts = parseArgs(rest);
  const cwd = opts.cwd ?? process.cwd();
  const { policy, result } = await checkLocal(cwd, opts);
  if (opts.json) process.stdout.write(JSON.stringify({ outcome: policy.found ? outcome(result) : 'no-policy', policy, findings: result?.findings ?? [] }, null, 2) + '\n');
  else process.stdout.write((policy.found ? textReport(policy, result) : 'No AI contribution policy found in this repository; nothing to check.') + '\n');
  if (!policy.found) return 0;
  const status = outcome(result);
  const failOn = opts['fail-on'] ?? 'violation';
  return (failOn === 'violation' && status === 'violation') || (failOn === 'notice' && status !== 'pass') ? 1 : 0;
}

/** Check the current branch in `cwd`. */
export async function checkLocal(cwd, opts = {}) {
  const root = git(cwd, ['rev-parse', '--show-toplevel']).trim();
  const readFile = async (path) => {
    try {
      return readFileSync(join(root, path), 'utf8');
    } catch {
      return null;
    }
  };
  const policy = await findPolicy(readFile, { override: opts.policy, policyPath: opts['policy-path'] });
  if (!policy.found) return { policy, result: null };
  const base = opts.base ?? defaultBase(root);
  const commits = base ? readCommits(root, base) : [];
  if (!base) policy.warnings.push('Could not find a base branch; only the description was checked. Pass --base.');
  const body = opts['body-file'] ? readFileSync(opts['body-file'], 'utf8') : opts.body ?? '';
  const result = evaluate(policy.rules, { title: opts.title, body, commits, template: null });
  // A local check of commits alone should not complain about an empty description.
  if (!opts.body && !opts['body-file']) result.findings = result.findings.filter((f) => !(f.rule === 'guidelines' && f.level === 'notice'));
  return { policy, result };
}

function defaultBase(root) {
  for (const ref of ['upstream/HEAD', 'origin/HEAD', 'upstream/main', 'origin/main', 'upstream/master', 'origin/master', 'main', 'master']) {
    try {
      git(root, ['rev-parse', '--verify', '--quiet', ref]);
      return git(root, ['merge-base', ref, 'HEAD']).trim();
    } catch {
      // try the next one
    }
  }
  return null;
}

function readCommits(root, base) {
  const out = git(root, ['log', '--format=%H%x1f%an%x1f%ae%x1f%B%x1e', `${base}..HEAD`]);
  return out
    .split('\x1e')
    .map((s) => s.replace(/^\n/, ''))
    .filter((s) => s.trim())
    .map((s) => {
      const [sha, authorName, authorEmail, message] = s.split('\x1f');
      return { sha, authorName, authorEmail, message };
    });
}

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function parseArgs(args) {
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--json') opts.json = true;
    else if (a.startsWith('--')) {
      const [k, v] = a.includes('=') ? [a.slice(2, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a.slice(2), args[++i]];
      opts[k] = v;
    }
  }
  return opts;
}

/** Best-effort read of --title/--body/--body-file from a `gh pr create` command line. */
export function parseGhCommand(command) {
  const tokens = shellSplit(command);
  const at = tokens.findIndex((t, i) => t === 'gh' && tokens[i + 1] === 'pr' && tokens[i + 2] === 'create');
  if (at < 0) return null;
  const out = {};
  for (let i = at + 3; i < tokens.length; i++) {
    const t = tokens[i];
    if (['&&', '||', ';', '|'].includes(t)) break;
    const take = () => (t.includes('=') ? t.slice(t.indexOf('=') + 1) : tokens[++i]);
    if (t === '--title' || t === '-t' || t.startsWith('--title=')) out.title = take();
    else if (t === '--body' || t === '-b' || t.startsWith('--body=')) out.body = take();
    else if (t === '--body-file' || t === '-F' || t.startsWith('--body-file=')) out.bodyFile = take();
    else if (t === '--fill' || t === '--fill-first' || t === '--fill-verbose') out.fill = true;
  }
  return out;
}

function shellSplit(command) {
  const tokens = [];
  let cur = '';
  let quote = null;
  let has = false;
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && i + 1 < command.length) cur += command[++i];
      else cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      has = true;
    } else if (/\s/.test(c)) {
      if (cur || has) tokens.push(cur);
      cur = '';
      has = false;
    } else if (c === ';' || c === '|' || c === '&') {
      if (cur || has) tokens.push(cur);
      cur = '';
      has = false;
      const two = command.slice(i, i + 2);
      if (two === '&&' || two === '||') {
        tokens.push(two);
        i++;
      } else tokens.push(c);
    } else cur += c;
  }
  if (cur || has) tokens.push(cur);
  return tokens;
}

async function hook() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return 0; // Not our input; never block on a parse problem.
  }
  const command = input?.tool_input?.command;
  if (input?.tool_name !== 'Bash' || typeof command !== 'string') return 0;
  const gh = parseGhCommand(command);
  if (!gh) return 0;
  const cwd = input.cwd || process.cwd();
  let checked;
  try {
    let body = gh.body;
    if (gh.bodyFile && gh.bodyFile !== '-') body = readFileSync(join(cwd, gh.bodyFile), 'utf8');
    checked = await checkLocal(cwd, { body: body ?? '', title: gh.title });
  } catch {
    return 0; // Not a git repository, or git missing: stay out of the way.
  }
  const { policy, result } = checked;
  if (!policy.found) return 0;
  const status = outcome(result);
  if (status === 'pass') return 0;
  const report = textReport(policy, result);
  const decision =
    status === 'violation'
      ? { permissionDecision: 'deny', permissionDecisionReason: `${report}\n\nFix the commits or description so they match the project's policy, then try again. If the project's policy forbids AI-made contributions, do not open this pull request; tell the user.` }
      : { additionalContext: report };
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...decision } }) + '\n');
  return 0;
}
