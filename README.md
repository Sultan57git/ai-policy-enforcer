# ai-policy-enforcer

Check pull requests against a project's **AI contribution policy**, on both sides:

- **Maintainers:** a GitHub Action that reads your `AI_POLICY.md` and comments when a pull request does not match it.
- **Contributors and their agents:** a CLI, and a Claude Code hook that stops `gh pr create` before a pull request that breaks the project's policy is opened.

If your policy comes from [ai-policy.dev](https://ai-policy.dev/), as Vitest, TanStack Query, NetBox, fast-check and [60+ other repositories](#who-uses-ai-policydev-policies) do, there is **nothing to configure**. The tool recognises the policy from its link or its text and uses the rules the policy itself declares.

It makes no AI calls, needs no API key, has no dependencies, and never checks out or runs the pull request's code.

## What it can and cannot check

AI contribution policies mix rules a machine can see with rules only a person can judge. This tool checks the first kind and hands the second kind to the reviewer as a checklist. It does not guess.

| ai-policy.dev rule | What the tool does |
| --- | --- |
| forbids `any-ai` | Flags AI-tool signatures: co-author trailers, "Generated with" footers, `Assisted-by:` trailers, agent accounts |
| forbids `agents` | Flags pull requests opened by known AI agent accounts |
| forbids `ai-code` / `ai-text` | Flags signatures in commits / in the title and description |
| forbids `ai-disclosure` | Flags notes about which AI tools were used (some policies ask for none) |
| requires `ai-disclosure` | Notes when no disclosure is found, in trailers or plain words |
| forbids `raw-ai-output`, requires `human-authorship` | Notes an AI tool's stock footer left in the description |
| requires `guidelines` | Notes an untouched pull request template, or a checklist of two or more items with nothing ticked |
| requires `ownership`, forbids `unverified` | Listed for the reviewer: a tool cannot judge understanding or reproduction |

**Limits, stated plainly:** it reads signatures that tools add. Someone who removes them, or never had them, will not be flagged, so "nothing found" is not proof that no AI was used. It does not judge code quality or whether text "sounds like AI".

## Tested on real pull requests

`scripts/real-world.js` runs the check, read-only, on recent closed pull requests of projects that use ai-policy.dev policies. Nothing is posted. On 2026-12-13, of 152 checked pull requests in ten repositories, 146 passed, 5 got a notice and 1 did not match the policy; [docs/real-world.md](docs/real-world.md) lists every kind of finding, so you can judge the false-positive rate yourself. It does not name the pull requests or their authors: the run was a test of this tool, not a review of anyone's work.

One example: a commit with an `Assisted-by: Claude Code` trailer and a note about AI use, in a project whose policy asks contributors not to add notes about AI tools. The tool reports the trailer and the note as not matching that policy.

## Use it as a GitHub Action

```yaml
# .github/workflows/ai-policy.yml
name: AI policy
on:
  pull_request_target:
    types: [opened, edited, synchronize, reopened]
permissions:
  contents: read
  pull-requests: write
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: Sultan57git/ai-policy-enforcer@v0
```

`pull_request_target` lets the action comment on pull requests from forks. It is safe here because the action reads the policy (from the base branch) and the pull request through the API and never runs the contributor's code. Do not add a checkout of the pull request to this workflow.

By default it only comments, keeps one comment up to date, stays silent when everything matches, and skips owners, members, collaborators and non-AI bots such as Renovate.

| Input | Default | Meaning |
| --- | --- | --- |
| `fail-on` | `never` | Fail the check on `violation` or `notice` |
| `label` | | Add this label on a violation, remove it when fixed |
| `comment` | `true` | Post and update one comment |
| `policy` | | Use a policy instead of the repository's: `human-voice@1.0.0`, or `forbids=agents;requires=guidelines` |
| `policy-path` | | Read the policy from this file |
| `check-maintainers` | `false` | Also check owners, members and collaborators |
| `ignore-authors` | | Comma-separated logins to skip |

Outputs: `result` (`pass`, `notice`, `violation`, `no-policy`, `skipped`) and `violations`.

## Use it before you open a pull request

The package is not on npm yet, so these commands run it straight from GitHub.

```sh
npx github:Sultan57git/ai-policy-enforcer check                     # commits on this branch
npx github:Sultan57git/ai-policy-enforcer check --body-file pr.md   # and the description you plan to use
```

It compares your branch with `upstream`/`origin`'s default branch (or `--base <ref>`) and exits 1 on a violation.

## Use it as a Claude Code hook

Add to `.claude/settings.json` (or your user settings):

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "if": "Bash(gh pr create*)", "command": "npx -y github:Sultan57git/ai-policy-enforcer hook" }
        ]
      }
    ]
  }
}
```

When Claude runs `gh pr create`, the hook checks the branch and the `--title`/`--body`/`--body-file` against the target repository's policy. On a violation it denies the command and tells Claude why (for example, that the project does not accept AI-made contributions at all). Smaller issues are passed to Claude as context and the command goes ahead. If anything goes wrong inside the hook, it stays out of the way.

## Policies without ai-policy.dev

Add the rules to your policy file's frontmatter, using ai-policy.dev's rule ids:

```markdown
---
rules:
  permits: [ai-code]
  requires: [ai-disclosure, guidelines]
  forbids: [agents]
---
# AI Contribution Policy
...
```

Files searched, in order: `AI_POLICY.md`, `.github/AI_POLICY.md`, `docs/AI_POLICY.md`, `AI-POLICY.md`, `CONTRIBUTING.md`, `.github/CONTRIBUTING.md`, `docs/CONTRIBUTING.md`.

## How a policy is recognised

1. The `policy` input or `--policy` flag.
2. `rules:` frontmatter in the policy file.
3. A versioned link, such as the line ai-policy.dev adds: `ai-policy.dev/policies/human-voice/1.0.0`.
4. The text matching a bundled ai-policy.dev policy (60% of its lines or more), for projects that copied the text without the versioned link.
5. An unversioned link ("Adapted from ..."): the newest version's rules, with a note that the wording may differ.

## Signatures it looks for

Each signature is matched exactly and linked to where its format was checked: see [`src/markers.js`](src/markers.js). Corrections and new tools are welcome; please include a link to the tool's documentation or a real commit.

## Who uses ai-policy.dev policies

A GitHub code search for `"ai-policy.dev" filename:AI_POLICY.md` returned 65 repositories on 2026-12-13, including vitest-dev/vitest, TanStack/query, netbox-community/netbox, sqlfluff/sqlfluff and dubzzz/fast-check. This project is not affiliated with ai-policy.dev or with them.

## Development

```sh
node --test                                             # unit tests, no network
GITHUB_TOKEN=... node scripts/real-world.js owner/repo  # read-only run on real pull requests
```

MIT licensed. The bundled ai-policy.dev policies are MIT licensed by their authors; see [NOTICE.md](NOTICE.md).
