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
| violation | 1 |

| Repository | Policy found | pass | notice | violation | skipped |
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

Each finding is an exact match on text that is really in the pull request; #7792 was also read by hand. Whether a finding mattered is the maintainers' call: two of these pull requests were merged anyway.

| Pull request | State | Finding |
| --- | --- | --- |
| [dubzzz/fast-check#7792](https://github.com/dubzzz/fast-check/pull/7792) | closed | **violation**, forbids `ai-disclosure`: `Assisted-by: Claude Code` trailer and an AI note, under a policy that asks for no notes about AI tools |
| [sqlfluff/sqlfluff#9461](https://github.com/sqlfluff/sqlfluff/pull/9461) | merged | notice, forbids `raw-ai-output`: Claude Code's stock footer in the description |
| [usekaneo/kaneo#2359](https://github.com/usekaneo/kaneo/pull/2359) | merged | notice, forbids `raw-ai-output`: Claude Code's stock footer in the description |
| [GEWIS/sudosos#127](https://github.com/GEWIS/sudosos/pull/127) | closed | notice, forbids `raw-ai-output`: Claude Code's stock footer in the description |
| [netbox-community/netbox#23977](https://github.com/netbox-community/netbox/pull/23977) | closed | notice, requires `guidelines`: none of 4 checklist items ticked |
| [FallingColors/HexMod#1328](https://github.com/FallingColors/HexMod/pull/1328) | closed | notice, requires `guidelines`: none of 6 checklist items ticked |

## What changed because of this run

Earlier runs of the same script led to four changes before this one:

- Maintainers' own pull requests are skipped by default (`check-maintainers: true` to include them). TanStack Query's maintainer opens pull requests with Claude Code's footer, and their policy is written for outside contributors.
- Bots that are not AI agents (Renovate, Dependabot) are skipped.
- An empty description, and a single unticked checkbox, are no longer flagged. Both were common on merged pull requests.
- Pull requests into other branches use the policy on the default branch (GModPatchTool's `rust-rewrite` branch has no copy of it).

## What this run does not show

- It cannot show missed cases: contributors who used AI without leaving a signature are invisible to this tool by design.
- Ten repositories and 152 checked pull requests is a small sample.
