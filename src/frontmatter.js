// A small parser for the YAML frontmatter that ai-policy.dev policies use.
// It reads only what those files contain: `key: value` pairs, quoted strings,
// one level of nesting, and inline lists such as `forbids: [any-ai, agents]`.
// Anything else is ignored rather than guessed at.

/**
 * Split a markdown document into its frontmatter data and body.
 * @param {string} text
 * @returns {{ data: Record<string, any>, body: string }}
 */
export function parseFrontmatter(text) {
  const normalized = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { data: {}, body: normalized };
  return { data: parseBlock(match[1]), body: normalized.slice(match[0].length) };
}

function parseBlock(block) {
  const data = {};
  let parent = null;
  for (const raw of block.split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const indented = /^\s+/.test(raw);
    const m = raw.trim().match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    const [, key, rest] = m;
    if (indented && parent) {
      data[parent][key] = parseValue(rest);
    } else if (rest === '') {
      data[key] = {};
      parent = key;
    } else {
      data[key] = parseValue(rest);
      parent = null;
    }
  }
  return data;
}

function parseValue(rest) {
  const value = rest.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    return value
      .slice(1, -1)
      .split(',')
      .map((item) => unquote(item.trim()))
      .filter(Boolean);
  }
  return unquote(value);
}

function unquote(value) {
  if (/^'.*'$|^".*"$/.test(value)) return value.slice(1, -1);
  return value;
}
