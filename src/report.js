// Turn a policy and its findings into words for a pull request comment or a terminal.

import { outcome } from './evaluate.js';

export const COMMENT_MARKER = '<!-- ai-policy-enforcer -->';
const HOME = 'https://github.com/Sultan57git/ai-policy-enforcer';

/**
 * @param {import('./policy.js').PolicyResult} policy
 * @param {{ findings: import('./evaluate.js').Finding[] }} result
 */
export function markdownReport(policy, result) {
  const status = outcome(result);
  const lines = [COMMENT_MARKER];
  const title = {
    violation: '### AI contribution policy: please take a look',
    notice: '### AI contribution policy: a few things to check',
    pass: '### AI contribution policy: nothing found',
  }[status];
  lines.push(title, '', policyLine(policy, true), '');

  const machine = result.findings.filter((f) => f.level !== 'manual');
  const manual = result.findings.filter((f) => f.level === 'manual');

  if (machine.length) {
    for (const f of machine) {
      lines.push(`- **${f.level === 'violation' ? 'Does not match' : 'Check'}** (${f.type} \`${f.rule}\`): ${f.message}`);
      for (const e of f.evidence) lines.push(`  - ${e.where}: \`${e.text.replace(/`/g, "'")}\``);
    }
  } else {
    lines.push('No AI-tool signatures or checklist problems were found that conflict with this policy.');
  }

  if (manual.length) {
    lines.push('', 'For the reviewer, because a tool cannot judge these:');
    for (const f of manual) lines.push(`- [ ] ${f.message}`);
  }

  for (const w of policy.warnings ?? []) lines.push('', `> Note: ${w}`);
  lines.push(
    '',
    '<sub>Checked by [ai-policy-enforcer](' + HOME + '). It reads signatures that AI tools add, so finding none does not mean no AI was used. ' +
      'If this is wrong, a maintainer can ignore it; the contributor can edit the description or commits and push again.</sub>',
  );
  return lines.join('\n');
}

/**
 * @param {import('./policy.js').PolicyResult} policy
 * @param {{ findings: import('./evaluate.js').Finding[] }} result
 */
export function textReport(policy, result) {
  const status = outcome(result);
  const lines = [`AI contribution policy: ${{ violation: 'DOES NOT MATCH', notice: 'CHECK', pass: 'OK' }[status]}`, policyLine(policy, false)];
  for (const f of result.findings.filter((f) => f.level !== 'manual')) {
    lines.push(`  ${f.level === 'violation' ? 'x' : '!'} ${f.type} ${f.rule}: ${f.message}`);
    for (const e of f.evidence) lines.push(`      ${e.where}: ${e.text}`);
  }
  const manual = result.findings.filter((f) => f.level === 'manual');
  if (manual.length) {
    lines.push('  Before you open the pull request, make sure:');
    for (const f of manual) lines.push(`    - ${f.message}`);
  }
  for (const w of policy.warnings ?? []) lines.push(`  note: ${w}`);
  return lines.join('\n');
}

function policyLine(policy, markdown) {
  if (!policy.found) return 'No AI contribution policy was found in this repository.';
  const where = policy.file ? (markdown ? `\`${policy.file}\`` : policy.file) : 'the action settings';
  const how = {
    override: 'set in the workflow',
    frontmatter: 'rules in its frontmatter',
    permalink: 'linked to ai-policy.dev',
    'text-match': 'text matches ai-policy.dev',
    link: 'adapted from ai-policy.dev',
  }[policy.source];
  const name = policy.policy?.name
    ? policy.policy.url && markdown
      ? `[${policy.policy.name} ${policy.policy.version}](${policy.policy.url})`
      : `${policy.policy.name}${policy.policy.version ? ' ' + policy.policy.version : ''}`
    : 'custom rules';
  const r = policy.rules;
  const list = (label, ids) => (ids.length ? `${label} ${ids.join(', ')}` : '');
  const summary = [list('forbids', r.forbids), list('requires', r.requires), list('permits', r.permits)].filter(Boolean).join('; ');
  return `Policy: ${name} from ${where} (${how}). ${summary ? summary.charAt(0).toUpperCase() + summary.slice(1) + '.' : ''}`.trim();
}
