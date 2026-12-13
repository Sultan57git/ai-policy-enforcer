// Compare a pull request with a policy's rules.
//
// Only what a machine can see is checked: AI-tool trailers and footers, agent
// accounts, disclosure notes and empty checklists. Rules about understanding,
// ownership or reproduction need a person, so they are listed for the
// reviewer instead of being judged. A pull request with no signals is not
// proof that no AI was used.

import { findSignals, findDisclosure } from './markers.js';

/**
 * @typedef {{ sha?: string, message: string, authorName?: string, authorEmail?: string, authorLogin?: string }} Commit
 * @typedef {{ title?: string, body?: string, author?: { login?: string, type?: string }, commits?: Commit[], template?: string | null }} PullRequest
 * @typedef {{ where: string, text: string }} Evidence
 * @typedef {{ level: 'violation' | 'notice' | 'manual', rule: string, type: 'permits' | 'requires' | 'forbids', message: string, evidence: Evidence[] }} Finding
 */

/** What each rule needs a person to check, for rules a machine cannot judge. */
const MANUAL = {
  'requires:ownership': 'The contributor understands, has tested and takes responsibility for every change.',
  'requires:human-authorship': 'The description and comments are in the contributor\'s own words.',
  'forbids:raw-ai-output': 'Nothing is unreviewed AI output pasted as-is.',
  'forbids:unverified': 'Any problem reported or fixed was reproduced by the contributor.',
  'requires:guidelines': 'The project\'s contribution guidelines were followed.',
};

/**
 * @param {import('./policy.js').Rules} rules
 * @param {PullRequest} pr
 * @returns {{ findings: Finding[], signals: ReturnType<typeof findSignals> }}
 */
export function evaluate(rules, pr) {
  const signals = findSignals(pr);
  const findings = [];
  const forbids = new Set(rules.forbids);
  const requires = new Set(rules.requires);
  const permits = new Set(rules.permits);

  const codeSignals = signals.filter((s) => s.where.startsWith('commit'));
  const textSignals = signals.filter((s) => s.where === 'description' || s.where === 'title');
  const agentSignals = signals.filter((s) => s.kind === 'agent');
  const evidence = (list) => list.map(({ where, text }) => ({ where, text }));

  if (forbids.has('any-ai') && signals.length) {
    findings.push({
      level: 'violation', rule: 'any-ai', type: 'forbids',
      message: 'This project does not accept contributions made with AI tools, and this pull request carries AI-tool signatures.',
      evidence: evidence(signals),
    });
  }
  if (forbids.has('agents') && !forbids.has('any-ai') && agentSignals.length) {
    findings.push({
      level: 'violation', rule: 'agents', type: 'forbids',
      message: 'This project does not accept pull requests opened by AI agents on their own, and this one comes from an agent account.',
      evidence: evidence(agentSignals),
    });
  }
  if (forbids.has('ai-code') && !forbids.has('any-ai') && codeSignals.length) {
    findings.push({
      level: 'violation', rule: 'ai-code', type: 'forbids',
      message: 'This project does not accept AI-generated code, and commits in this pull request carry AI-tool signatures.',
      evidence: evidence(codeSignals),
    });
  }
  if (forbids.has('ai-text') && !forbids.has('any-ai') && textSignals.length) {
    findings.push({
      level: 'violation', rule: 'ai-text', type: 'forbids',
      message: 'This project asks for pull request text written without AI, and the description carries an AI-tool footer.',
      evidence: evidence(textSignals),
    });
  }

  const notes = signals.filter((s) => s.kind === 'trailer' || s.kind === 'footer');
  const disclosure = findDisclosure(pr);
  if (forbids.has('ai-disclosure') && (notes.length || disclosure.length)) {
    findings.push({
      level: 'violation', rule: 'ai-disclosure', type: 'forbids',
      message: 'This project asks contributors not to add notes about which AI tools they used. Remove the tool trailers or footers listed below.',
      evidence: evidence([...notes, ...disclosure]),
    });
  }
  if (requires.has('ai-disclosure') && !notes.length && !disclosure.length) {
    findings.push({
      level: 'notice', rule: 'ai-disclosure', type: 'requires',
      message: 'This project asks for a note about which AI tools were used, if any. None was found in the description or commits.',
      evidence: [],
    });
  }

  // The stock footer left in a description suggests text that was not rewritten.
  const footerInText = textSignals.filter((s) => s.kind === 'footer');
  if ((forbids.has('raw-ai-output') || requires.has('human-authorship')) && footerInText.length && !forbids.has('any-ai') && !forbids.has('ai-disclosure')) {
    findings.push({
      level: 'notice', rule: forbids.has('raw-ai-output') ? 'raw-ai-output' : 'human-authorship', type: forbids.has('raw-ai-output') ? 'forbids' : 'requires',
      message: 'The description ends with an AI tool\'s stock footer. This project asks for descriptions in the contributor\'s own words; please check it was written or rewritten by a person.',
      evidence: evidence(footerInText),
    });
  }

  // An empty description is common on merged pull requests, so it is not flagged.
  const body = (pr.body ?? '').trim();
  if (requires.has('guidelines') && body) {
    const unchecked = (body.match(/^\s*[-*] \[ \]/gm) ?? []).length;
    const checked = (body.match(/^\s*[-*] \[[xX]\]/gm) ?? []).length;
    if (pr.template && normalize(body) === normalize(pr.template)) {
      findings.push({ level: 'notice', rule: 'guidelines', type: 'requires', message: 'The description is the pull request template, unchanged.', evidence: [] });
    } else if (unchecked >= 2 && !checked) {
      findings.push({ level: 'notice', rule: 'guidelines', type: 'requires', message: `None of the ${unchecked} checklist items in the description is ticked.`, evidence: [] });
    }
  }

  for (const [key, text] of Object.entries(MANUAL)) {
    const [type, rule] = key.split(':');
    const set = type === 'requires' ? requires : forbids;
    if (set.has(rule)) findings.push({ level: 'manual', rule, type, message: text, evidence: [] });
  }

  // Permitted uses need no finding, but are kept so a report can say so.
  void permits;
  return { findings, signals };
}

/** @param {{ findings: Finding[] }} result */
export function outcome({ findings }) {
  if (findings.some((f) => f.level === 'violation')) return 'violation';
  if (findings.some((f) => f.level === 'notice')) return 'notice';
  return 'pass';
}

function normalize(text) {
  return text.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim();
}
