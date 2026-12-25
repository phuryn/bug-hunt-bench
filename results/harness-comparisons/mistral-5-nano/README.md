# Bug Hunt Bench · Mistral 5 Nano

[Bug Hunt Bench](https://bughunt.productcompass.pm/) plants 105 bugs in two codebases (45 and 60) and counts how many an agent fixes; a blind judge grades each fix from the agent's diff, not from its report. Mistral 5 Nano in two versions of Mistral's own Vibe CLI, at the model's three effort levels, three runs each, and five of 3.2.9 at high.

| Harness | Version | Effort | Runs | Mean fixed, of 105 | Wall min per run | Cost per run |
|---|---|---|---|---|---|---|
| Mistral Vibe CLI | 3.2.9 | max | 39, 44, 50 | **44.3** | 69.0 | $8.16 |
| Mistral Vibe CLI | 3.2.9 | high | 43, 49, 43, 39, 36 | **42.0** | 36.2 | $4.07 |
| Mistral Vibe CLI | 3.2.7 | max | 29, 46, 44 | **39.7** | 85.6 | $6.82 |
| Mistral Vibe CLI | 3.2.9 | low | 35, 38, 35 | **36.0** | 18.6 | $2.04 |
| Mistral Vibe CLI | 3.2.7 | high | 40, 27, 30 | **32.3** | 37.3 | $2.21 |
| Mistral Vibe CLI | 3.2.7 | low | 26, 23, 28 | **25.7** | 24.5 | $1.34 |

## Setup

- Runs: December 2026, on Mistral's own API, each run on a fresh copy of both codebases on its own DigitalOcean droplet.
- Mistral Vibe CLI 3.2.9 ran with the new system prompt Mistral is rolling out for it. The prompt is not in the 3.2.9 package: it was taken from Mistral's experiment service on 2026-12-24 and applied with Vibe's own switches (`--system-prompt-file` and the minimal harness prompt setting).
- Mistral Vibe CLI 3.2.7 ran on 2026-12-21 with the system prompt built into it. The version and the prompt both changed between the two, so the gap can't be put down to either one alone.
- Vibe itself ended repo 2 of the second 3.2.7 run at max at its default cap of 1,000 turns, before the report was written. That leg was judged on its code changes.
- Cost: tokens at Mistral's list price ($0.105 per million input tokens, $0.0125 cached, $0.30 output), the same basis as the leaderboard, which rounds each repo's mean before adding them, so a figure can differ in the last digit.
- The leaderboard shows the 3.2.9 runs; the 3.2.7 ones were on it until 2026-12-25. The prompts are [`repo1-prompt.md`](../../repo1-prompt.md) and [`repo2-prompt.md`](../../repo2-prompt.md); per-run receipts are in [`results/`](../../).

## Files

- `trials.csv`: one row per run. `fixed` is planted bugs fixed of 105, `fixed_repo1` of the 45 in the first codebase, `fixed_repo2` of the 60 in the second; `wall_minutes` is the agent's time on both; `cost_usd` is that run's cost.
- `summary.csv`: one row per harness and effort, the numbers in the table above.
