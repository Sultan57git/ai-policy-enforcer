// Find a repository's AI contribution policy and work out which rules it sets.
//
// Rules use the vocabulary of ai-policy.dev (https://ai-policy.dev/), whose
// policies list what they permit, require and forbid in their frontmatter.
// A policy is recognised, in this order, by:
//   1. an explicit override (action input or CLI flag),
//   2. `rules:` frontmatter in the repository's own policy file,
//   3. a link to a versioned ai-policy.dev policy (the line the site adds),
//   4. its text matching one of the bundled ai-policy.dev policies.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from './frontmatter.js';

const POLICY_DIR = join(dirname(fileURLToPath(import.meta.url)), 'policies');

/** Rule ids defined by ai-policy.dev (site/app/utils/policy.ts). */
export const RULE_IDS = [
  'ai-code',
  'ai-text',
  'agents',
  'private-use',
  'guidelines',
  'human-authorship',
  'ownership',
  'any-ai',
  'ai-disclosure',
  'raw-ai-output',
  'unverified',
];

/** Files searched for a policy, most specific first. */
export const POLICY_FILES = [
  'AI_POLICY.md',
  '.github/AI_POLICY.md',
  'docs/AI_POLICY.md',
  'AI-POLICY.md',
  'CONTRIBUTING.md',
  '.github/CONTRIBUTING.md',
  'docs/CONTRIBUTING.md',
];

const TEXT_MATCH_THRESHOLD = 0.6;

/**
 * @typedef {{ permits: string[], requires: string[], forbids: string[] }} Rules
 * @typedef {{ slug: string, version: string, name: string, rules: Rules, lines: string[] }} KnownPolicy
 * @typedef {{
 *   found: boolean,
 *   file?: string,
 *   source?: 'override' | 'frontmatter' | 'permalink' | 'text-match' | 'link',
 *   policy?: { slug: string, version: string, name: string, url: string },
 *   rules?: Rules,
 *   warnings: string[],
 * }} PolicyResult
 */

let cache;

/** @returns {KnownPolicy[]} The ai-policy.dev policies bundled with this tool. */
export function knownPolicies() {
  if (cache) return cache;
  cache = readdirSync(POLICY_DIR)
    .filter((name) => /@\d+\.\d+\.\d+\.md$/.test(name))
    .map((name) => {
      const [slug, version] = name.replace(/\.md$/, '').split('@');
      const { data, body } = parseFrontmatter(readFileSync(join(POLICY_DIR, name), 'utf8'));
      return { slug, version, name: data.name ?? slug, rules: normalizeRules(data.rules), lines: significantLines(body) };
    })
    .sort((a, b) => a.slug.localeCompare(b.slug) || compareVersions(a.version, b.version));
  return cache;
}

/**
 * Look for a policy using `readFile`, which returns a file's text or null.
 * @param {(path: string) => Promise<string | null>} readFile
 * @param {{ override?: string, policyPath?: string }} [options]
 * @returns {Promise<PolicyResult>}
 */
export async function findPolicy(readFile, options = {}) {
  const warnings = [];
  if (options.override) {
    const rules = parseOverride(options.override, warnings);
    if (rules) return { found: true, source: 'override', ...rules, warnings };
  }
  const files = options.policyPath ? [options.policyPath] : POLICY_FILES;
  for (const file of files) {
    const text = await readFile(file);
    if (text == null) continue;
    const result = identify(text, warnings);
    if (result) return { found: true, file, ...result, warnings };
  }
  return { found: false, warnings };
}

/**
 * Work out the rules a policy text sets, or null if it is not recognisable.
 * @param {string} text
 * @param {string[]} [warnings]
 */
export function identify(text, warnings = []) {
  const { data, body } = parseFrontmatter(text);
  if (data.rules && typeof data.rules === 'object') {
    const rules = normalizeRules(data.rules, warnings);
    return { source: 'frontmatter', rules, policy: data.name ? { slug: '', version: data.version ?? '', name: data.name, url: '' } : undefined };
  }

  const link = body.match(/ai-policy\.dev\/policies\/([a-z0-9-]+)\/(\d+\.\d+\.\d+)/i);
  if (link) {
    const [, slug, version] = link;
    const versions = knownPolicies().filter((p) => p.slug === slug.toLowerCase());
    const exact = versions.find((p) => p.version === version);
    if (exact) return fromKnown(exact, 'permalink');
    if (versions.length) {
      const latest = versions[versions.length - 1];
      warnings.push(`The policy links to ${slug} ${version}, which this tool does not know yet; using ${latest.version}. Update ai-policy-enforcer.`);
      return fromKnown(latest, 'permalink');
    }
    warnings.push(`The policy links to an ai-policy.dev policy this tool does not know (${slug} ${version}). Update ai-policy-enforcer, or add rules: frontmatter.`);
  }

  const match = bestTextMatch(body);
  if (match) return fromKnown(match, 'text-match');

  // A link without a version, often "Adapted from ...": use the newest version,
  // and say that the project's own wording may differ.
  const loose = body.match(/ai-policy\.dev\/policies\/([a-z0-9-]+)(?![a-z0-9-]|\/\d)/i);
  if (loose) {
    const versions = knownPolicies().filter((p) => p.slug === loose[1].toLowerCase());
    if (versions.length) {
      const latest = versions[versions.length - 1];
      warnings.push(`The policy links to ${latest.name} without a version and may be adapted; checking ${latest.name} ${latest.version}'s rules. Add rules: frontmatter to be exact.`);
      return fromKnown(latest, 'link');
    }
  }
  return null;
}

/** @param {string} body */
export function bestTextMatch(body) {
  const have = new Set(significantLines(body));
  if (!have.size) return null;
  let best = null;
  let bestScore = 0;
  for (const policy of knownPolicies()) {
    if (!policy.lines.length) continue;
    const hits = policy.lines.filter((line) => have.has(line)).length;
    const score = hits / policy.lines.length;
    // Prefer the newest version on a tie (the list is sorted oldest first).
    if (score >= bestScore) {
      best = policy;
      bestScore = score;
    }
  }
  return bestScore >= TEXT_MATCH_THRESHOLD ? best : null;
}

function fromKnown(policy, source) {
  return {
    source,
    rules: policy.rules,
    policy: { slug: policy.slug, version: policy.version, name: policy.name, url: `https://ai-policy.dev/policies/${policy.slug}/${policy.version}` },
  };
}

/**
 * Accepts `human-voice`, `human-voice@1.0.0`, or `forbids=any-ai,agents;requires=guidelines`.
 * @param {string} value
 * @param {string[]} warnings
 */
function parseOverride(value, warnings) {
  const text = value.trim();
  if (/[=;]/.test(text)) {
    const raw = {};
    for (const part of text.split(';')) {
      const [type, list = ''] = part.split('=');
      if (type?.trim()) raw[type.trim()] = list.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return { rules: normalizeRules(raw, warnings) };
  }
  const [slug, version] = text.toLowerCase().split('@');
  const versions = knownPolicies().filter((p) => p.slug === slug);
  const chosen = version ? versions.find((p) => p.version === version) : versions[versions.length - 1];
  if (chosen) return fromKnown(chosen, 'override');
  warnings.push(`Unknown policy "${value}". Known: ${[...new Set(knownPolicies().map((p) => p.slug))].join(', ')}.`);
  return null;
}

/** @returns {Rules} */
export function normalizeRules(raw = {}, warnings = []) {
  const rules = { permits: [], requires: [], forbids: [] };
  for (const type of Object.keys(rules)) {
    const list = Array.isArray(raw[type]) ? raw[type] : raw[type] ? [raw[type]] : [];
    for (const id of list.map(String)) {
      if (RULE_IDS.includes(id)) rules[type].push(id);
      else warnings.push(`Unknown rule "${id}" under ${type}; it is ignored.`);
    }
  }
  return rules;
}

/** Lines that carry the policy's meaning, normalised so formatting does not matter. */
function significantLines(body) {
  return body
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
        .replace(/[*_`#>]/g, '')
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase(),
    )
    .filter((line) => line.length >= 25 && !line.includes('ai-policy.dev'));
}

function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}
