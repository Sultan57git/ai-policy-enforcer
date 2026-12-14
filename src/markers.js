// Signatures that AI tools leave on commits and pull requests.
//
// Each entry names the tool and links to where its format was checked, so a
// maintainer can see why something was flagged. Matching is exact on the
// documented format; a missing signature never means no AI was used.

/**
 * kind:
 *   trailer - a commit or description trailer, such as Co-authored-by
 *   footer  - a line the tool appends to a description or commit message
 *   agent   - an account that opens pull requests by itself
 * @typedef {{ id: string, tool: string, kind: 'trailer' | 'footer' | 'agent', pattern: RegExp, source: string }} Marker
 */

/** @type {Marker[]} */
export const MARKERS = [
  // Claude Code: the co-author name is the model name, "Claude" or "Claude Code".
  {
    id: 'claude-code-trailer',
    tool: 'Claude Code',
    kind: 'trailer',
    pattern: /^co-authored-by:[^<\n]*<noreply@anthropic\.com>/im,
    source: 'https://code.claude.com/docs/en/settings-reference',
  },
  {
    id: 'claude-code-footer',
    tool: 'Claude Code',
    kind: 'footer',
    pattern: /generated with \[claude code\]\(https:\/\/claude\.(?:com|ai)\/(?:claude-)?code\)/i,
    source: 'https://code.claude.com/docs/en/settings-reference',
  },
  { id: 'claude-app', tool: 'Claude GitHub app', kind: 'agent', pattern: /^claude\[bot\]$/i, source: 'https://github.com/edoukr/home-app/pull/887' },

  // OpenAI Codex: the source writes noreply@openai.com; codex@openai.com is a common variant.
  {
    id: 'codex-trailer',
    tool: 'OpenAI Codex',
    kind: 'trailer',
    pattern: /^co-authored-by:\s*codex\s*<(?:noreply|codex)@openai\.com>/im,
    source: 'https://github.com/openai/codex/blob/main/codex-rs/ext/git-attribution/src/world_state.rs',
  },
  {
    id: 'codex-footer',
    tool: 'OpenAI Codex',
    kind: 'footer',
    pattern: /generated with \[codex\]\(https:\/\/openai\.com\/codex\/?\)/i,
    source: 'https://github.com/openai/codex/blob/main/codex-rs/ext/git-attribution/src/world_state.rs',
  },
  { id: 'codex-connector', tool: 'OpenAI Codex', kind: 'agent', pattern: /^chatgpt-codex-connector\[bot\]$/i, source: 'https://github.com/daisy976/test-repo/pull/3' },

  // GitHub Copilot coding agent: opens pull requests as "Copilot".
  {
    id: 'copilot-agent-trailer',
    tool: 'GitHub Copilot coding agent',
    kind: 'trailer',
    pattern: /^co-authored-by:\s*copilot(?:-swe-agent)?(?:\[bot\])?\s*<[^>\n]*copilot[^>\n]*@users\.noreply\.github\.com>/im,
    source: 'https://github.com/t-h-omy/Volcanae/pull/411',
  },
  { id: 'copilot-agent', tool: 'GitHub Copilot coding agent', kind: 'agent', pattern: /^(?:copilot|copilot-swe-agent(?:\[bot\])?)$/i, source: 'https://github.com/t-h-omy/Volcanae/pull/411' },

  // Cursor
  { id: 'cursor-made-with', tool: 'Cursor', kind: 'trailer', pattern: /^made[- ]with:?\s*cursor\s*$/im, source: 'https://cursor.com/help/integrations/git' },
  { id: 'cursor-trailer', tool: 'Cursor', kind: 'trailer', pattern: /^co-authored-by:[^<\n]*<cursoragent@cursor\.com>/im, source: 'https://github.com/Nix-16/kvstore/commit/e9f9f3b99c2a25a9997ec9b83e32be1cc6cdb3c1' },
  { id: 'cursor-footer', tool: 'Cursor background agent', kind: 'footer', pattern: /cursor\.com\/agents\/[^\s"'<>)]*cursor_ref=pr_footer/i, source: 'https://github.com/brshood/JobSeekrrr/pull/39716' },
  { id: 'cursor-agent', tool: 'Cursor background agent', kind: 'agent', pattern: /^(?:cursor\[bot\]|cursoragent|cursoragent@cursor\.com)$/i, source: 'https://github.com/brshood/JobSeekrrr/pull/39716' },

  // Aider: newer versions add a co-author trailer; older ones put "(aider)" in the author name.
  { id: 'aider-trailer', tool: 'Aider', kind: 'trailer', pattern: /^co-authored-by:\s*aider\b[^<\n]*<(?:aider|noreply)@aider\.chat>/im, source: 'https://aider.chat/docs/git.html' },
  { id: 'aider-author', tool: 'Aider', kind: 'agent', pattern: /\(aider\)$/i, source: 'https://aider.chat/docs/git.html' },

  // Devin
  { id: 'devin-trailer', tool: 'Devin', kind: 'trailer', pattern: /^co-authored-by:[^<\n]*<[^>\n]*devin-ai-integration\[bot\]@users\.noreply\.github\.com>/im, source: 'https://github.com/Personed/TALOS/pull/18' },
  { id: 'devin-footer', tool: 'Devin', kind: 'footer', pattern: /link to devin session:\s*https:\/\/app\.devin\.ai\/sessions\//i, source: 'https://github.com/Personed/TALOS/pull/18' },
  { id: 'devin-agent', tool: 'Devin', kind: 'agent', pattern: /^devin-ai-integration\[bot\]$/i, source: 'https://github.com/Personed/TALOS/pull/18' },

  // OpenHands
  { id: 'openhands-trailer', tool: 'OpenHands', kind: 'trailer', pattern: /^co-authored-by:[^<\n]*<openhands@all-hands\.dev>/im, source: 'https://github.com/Dony1769/Chif-pam-elite/commit/a4fd902d363820fb330d532f7cb9d01022befaec' },
  { id: 'openhands-agent', tool: 'OpenHands', kind: 'agent', pattern: /^openhands-agent$/i, source: 'https://github.com/OpenHands/OpenHands-Cloud/pull/1743' },

  // Google Jules
  { id: 'jules-footer', tool: 'Google Jules', kind: 'footer', pattern: /pr created automatically by jules/i, source: 'https://github.com/sergey9519546/CREATEYOURTHUMBNAIL/pull/311' },
  { id: 'jules-agent', tool: 'Google Jules', kind: 'agent', pattern: /^google-labs-jules\[bot\]$/i, source: 'https://github.com/sergey9519546/CREATEYOURTHUMBNAIL/pull/311' },

  // Amp
  { id: 'amp-trailer', tool: 'Amp', kind: 'trailer', pattern: /^(?:co-authored-by:[^<\n]*<amp@ampcode\.com>|amp-thread-id:\s*https:\/\/ampcode\.com\/threads\/)/im, source: 'https://ampcode.com/docs/threads' },

  // Lovable: syncs commits to GitHub as lovable-dev[bot] (author name gpt-engineer-app[bot]),
  // adds an X-Lovable-Edit-ID trailer, and credits itself as a co-author on some commits.
  {
    id: 'lovable-trailer',
    tool: 'Lovable',
    kind: 'trailer',
    pattern: /^(?:co-authored-by:[^<\n]*<[^>\n]*(?:lovable-dev|gpt-engineer-app)\[bot\]@users\.noreply\.github\.com>|x-lovable-edit-id:\s*\S+)/im,
    source: 'https://github.com/SkyCD/SkyCD/commit/d9af8e8a4899e1bb4c858db9c53d36f913f25bff',
  },
  { id: 'lovable-agent', tool: 'Lovable', kind: 'agent', pattern: /^(?:lovable-dev\[bot\]|gpt-engineer-app\[bot\]|\d+\+(?:lovable-dev|gpt-engineer-app)\[bot\]@users\.noreply\.github\.com)$/i, source: 'https://github.com/jbyh/Reim/commit/9dc0fd1bd04e5ec0900c4faed8007a9f1264a2fc' },

  // Sweep and CodeRabbit open pull requests themselves.
  { id: 'sweep-agent', tool: 'Sweep', kind: 'agent', pattern: /^sweep-(?:nightly|ai-deprecated)\[bot\]$/i, source: 'https://github.com/sweepai/sweep/pulls' },
  { id: 'coderabbit-agent', tool: 'CodeRabbit', kind: 'agent', pattern: /^coderabbitai\[bot\]$/i, source: 'https://github.com/rajadilipkolli/retailstore-spec-driven/pull/126' },

  // Any tool: the Assisted-by trailer some projects ask for.
  { id: 'assisted-by-trailer', tool: 'Assisted-by trailer', kind: 'trailer', pattern: /^assisted-by:\s*\S.*$/im, source: 'https://github.com/dubzzz/fast-check/pull/7792' },
];

/** @param {string | undefined} login */
export function isAgentLogin(login) {
  return Boolean(login) && MARKERS.some((m) => m.kind === 'agent' && m.pattern.test(login));
}

/**
 * @param {import('./evaluate.js').PullRequest} pr
 * @returns {{ id: string, tool: string, kind: string, where: string, text: string, source: string }[]}
 */
export function findSignals(pr) {
  const found = [];
  const seen = new Set();
  const add = (marker, where, text) => {
    const key = `${marker.id}|${where}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ id: marker.id, tool: marker.tool, kind: marker.kind, where, text: text.trim().slice(0, 200), source: marker.source });
  };
  const scan = (text, where) => {
    if (!text) return;
    for (const marker of MARKERS) {
      if (marker.kind === 'agent') continue;
      const m = text.match(marker.pattern);
      if (m) add(marker, where, m[0]);
    }
  };

  scan(pr.title, 'title');
  scan(pr.body, 'description');
  for (const commit of pr.commits ?? []) {
    const where = `commit ${commit.sha ? commit.sha.slice(0, 7) : ''}`.trim();
    scan(commit.message, where);
    for (const marker of MARKERS.filter((m) => m.kind === 'agent')) {
      const id = [commit.authorLogin, commit.authorEmail, commit.authorName].find((v) => v && marker.pattern.test(v));
      if (id) add(marker, where, `author ${id}`);
    }
  }
  for (const marker of MARKERS.filter((m) => m.kind === 'agent')) {
    const login = pr.author?.login ?? '';
    if (login && marker.pattern.test(login)) add(marker, 'author', login);
  }
  return found;
}

/** Plain-words notes about AI use that a person wrote, in the description or commits. */
const DISCLOSURE = [
  /^#{1,6}\s*(?:ai|llm)\b[^\n]*(?:disclosure|use|usage|assistance|tools?)\b/im,
  /^\s*(?:ai|llm)\s+(?:disclosure|use|usage|assistance|tools?(?:\s+used)?)\s*[:\-]/im,
  /\b(?:used|using|with the help of|assisted by|written with|generated (?:with|by))\s+(?:an?\s+)?(?:ai|llm|chatgpt|claude|copilot|gemini|codex|aider|devin|lovable)\b/i,
  // "cursor" is also an everyday programming word ("using cursor pagination"),
  // so only the capitalised tool name counts, and not before a programming noun.
  /\b(?:[Uu]sed|[Uu]sing|[Ww]ith the help of|[Aa]ssisted by|[Ww]ritten with|[Gg]enerated (?:with|by))\s+Cursor\b(?![\s-]+(?:pagination|paging|position|movement|keys?|based|style|api|row|rows|offset|token|value|query|queries|object|objects)\b)/,
  /\bno\s+(?:ai|llm)(?:\s+tools?)?\s+(?:was|were)\s+used\b/i,
  /\b(?:i|we)\s+did(?:\s+not|n't)\s+use\s+(?:any\s+)?(?:ai|llm)/i,
];

/** @param {import('./evaluate.js').PullRequest} pr */
export function findDisclosure(pr) {
  const out = [];
  const scan = (text, where) => {
    if (!text) return;
    for (const pattern of DISCLOSURE) {
      const m = text.match(pattern);
      if (m) {
        out.push({ where, text: m[0].trim().slice(0, 200) });
        return;
      }
    }
  };
  scan(pr.body, 'description');
  for (const commit of pr.commits ?? []) scan(commit.message, `commit ${commit.sha ? commit.sha.slice(0, 7) : ''}`.trim());
  return out;
}
