# Real-world run, 2026-12-13

`scripts/real-world.js` ran the check, read-only, on the 40 most recently updated closed pull requests of ten repositories that use an ai-policy.dev policy. Nothing was posted. The command:

```sh
GITHUB_TOKEN=... node scripts/real-world.js vitest-dev/vitest TanStack/query netbox-community/netbox \
  sqlfluff/sqlfluff dubzzz/fast-check usekaneo/kaneo solsticegamestudios/GModPatchTool \
  FallingColors/HexMod GEWIS/sudosos made-in-common/forges --count 40
```

## Totals

400 pull requests. 248 were skipped with the default settings: their authors were owners, members or collaborators, or non-AI bots such as Renovate. That left 152 checked:

| Result | Count |
| --- | --- |
| pass | 146 |
| notice | 5 |
| does not match | 1 |

| Repository | Policy found | pass | notice | does not match | skipped |
| --- | --- | --- | --- | --- | --- |
| vitest-dev/vitest | Human Voice (link) | 14 | | | 26 |
| TanStack/query | Human Voice (text) | 5 | | | 35 |
| netbox-community/netbox | Human Voice (link) | 13 | 1 | | 26 |
| sqlfluff/sqlfluff | Human Voice (adapted) | 37 | 1 | | 2 |
| dubzzz/fast-check | Human Responsible (text) | | | 1 | 39 |
| usekaneo/kaneo | Human Voice (text) | 24 | 1 | | 15 |
| solsticegamestudios/GModPatchTool | Human Voice (link, default branch) | 19 | | | 21 |
| FallingColors/HexMod | Human Responsible (link) | 22 | 1 | | 17 |
| GEWIS/sudosos | Human Voice (link) | 9 | 1 | | 30 |
| made-in-common/forges | Human Voice (link) | 3 | | | 37 |

## Every finding

Each finding is an exact match on text that is really in the pull request; the one that did not match its policy was also read by hand. Whether a finding mattered is the maintainers' call: two of these pull requests were merged anyway.

The pull requests and their authors are not named here. They were opened in good faith under other projects' rules, and this run was a test of this tool, not a review of their work.

| Policy | Result | Rule | What was found | Pull requests |
| --- | --- | --- | --- | --- |
| Human Responsible | does not match | forbids `ai-disclosure` | an `Assisted-by: Claude Code` trailer and a note about AI use, under a policy that asks for no notes about AI tools | 1 |
| Human Voice | notice | forbids `raw-ai-output` | Claude Code's stock footer in the description | 3 |
| Human Voice | notice | requires `guidelines` | none of 4 checklist items ticked | 1 |
| Human Responsible | notice | requires `guidelines` | none of 6 checklist items ticked | 1 |

## What changed because of this run

Earlier runs of the same script led to four changes before this one:

- Maintainers' own pull requests are skipped by default (`check-maintainers: true` to include them). TanStack Query's maintainer opens pull requests with Claude Code's footer, and their policy is written for outside contributors.
- Bots that are not AI agents (Renovate, Dependabot) are skipped.
- An empty description, and a single unticked checkbox, are no longer flagged. Both were common on merged pull requests.
- Pull requests into other branches use the policy on the default branch (GModPatchTool's `rust-rewrite` branch has no copy of it).

## What this run does not show

- It cannot show missed cases: contributors who used AI without leaving a signature are invisible to this tool by design.
- Ten repositories and 152 checked pull requests is a small sample.
