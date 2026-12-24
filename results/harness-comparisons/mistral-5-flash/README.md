# Bug Hunt Bench · Mistral 5 Flash

[Bug Hunt Bench](https://bughunt.productcompass.pm/) plants 105 bugs in two codebases (45 and 60) and counts how many an agent fixes; a blind judge grades each fix from the agent's diff, not from its report. Mistral 5 Flash in two harnesses, Mistral's own Vibe CLI (three runs per effort level) and Anthropic's Claude Code (five), at the model's three effort levels. The older Vibe CLI 3.2.7 has three runs at max.

| Harness | Version | Effort | Runs | Mean fixed, of 105 | Wall min per run | Cost per run |
|---|---|---|---|---|---|---|
| Mistral Vibe CLI | 3.2.9 | max | 46, 53, 48 | **49.0** | 88.1 | $12.17 |
| Mistral Vibe CLI | 3.2.9 | high | 47, 47, 41 | **45.0** | 46.0 | $6.96 |
| Claude Code | 2.1.321 | max | 50, 43, 36, 42, 42 | **42.6** | 48.1 | $4.06 |
| Mistral Vibe CLI | 3.2.9 | low | 42, 43, 41 | **42.0** | 26.2 | $4.17 |
| Claude Code | 2.1.321 | high | 39, 37, 42, 40, 46 | **40.8** | 32.7 | $3.64 |
| Claude Code | 2.1.321 | low | 34, 40, 44, 37, 37 | **38.4** | 28.0 | $2.79 |
| Mistral Vibe CLI | 3.2.7 | max | 24, 26, 35 | **28.3** | 50.6 | $5.06 |

## Setup

- Runs: December 2026, on Mistral's own API, each run on a fresh copy of both codebases on its own DigitalOcean droplet.
- Mistral Vibe CLI 3.2.9 ran with the new system prompt Mistral is rolling out for it. The prompt is not in the 3.2.9 package: it was taken from Mistral's experiment service on 2026-12-24 and applied with Vibe's own switches (`--system-prompt-file` and the minimal harness prompt setting).
- Mistral Vibe CLI 3.2.7 ran on 2026-12-20 with the system prompt built into it, at max only. The version and the prompt both changed between the two, so the gap can't be put down to either one alone.
- Claude Code 2.1.321 reached the API through a shim that translates its calls. Three of its repo 2 legs at max are repeats of failed attempts.
- Cost: tokens at Mistral's list price ($0.21 per million input tokens, $0.025 cached, $0.60 output), the same basis as the leaderboard, which rounds each repo's mean before adding them, so a figure can differ in the last digit.
- The leaderboard shows the model in its lab's own harness, Mistral Vibe CLI 3.2.9; the Claude Code rows were on it until 2026-12-24, and the 3.2.7 runs never were. The prompts are [`repo1-prompt.md`](../../repo1-prompt.md) and [`repo2-prompt.md`](../../repo2-prompt.md); per-run receipts are in [`results/`](../../).

## Files

- `trials.csv`: one row per run. `fixed` is planted bugs fixed of 105, `fixed_repo1` of the 45 in the first codebase, `fixed_repo2` of the 60 in the second; `wall_minutes` is the agent's time on both; `cost_usd` is that run's cost.
- `summary.csv`: one row per harness and effort, the numbers in the table above.
