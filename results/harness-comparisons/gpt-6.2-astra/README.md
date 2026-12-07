# Bug Hunt Bench · GPT-6.2 Astra

[Bug Hunt Bench](https://bughunt.productcompass.pm/) plants 105 bugs in two codebases (45 and 60) and counts how many an agent fixes; a blind judge grades each fix from the agent's diff, not from its report. GPT-6.2 Astra in two harnesses, OpenAI's Codex CLI and Microsoft's Freehand, at five effort levels, three runs each. Codex CLI at high and xhigh has five runs, as on the leaderboard.

| Harness | Version | Effort | Runs | Mean fixed, of 105 | Wall min per run | Cost per run |
|---|---|---|---|---|---|---|
| Freehand | 0.1.3 | max | 67, 64, 61 | **64.0** | 59.2 | $26.54 |
| Codex CLI | 0.166.0 | max | 65, 62, 61 | **62.7** | 121.7 | $28.35 |
| Freehand | 0.1.3 | xhigh | 62, 63, 63 | **62.7** | 34.0 | $13.31 |
| Codex CLI | 0.166.0 | xhigh | 60, 61, 59, 59, 62 | **60.2** | 84.0 | $22.82 |
| Codex CLI | 0.166.0 | high | 57, 65, 62, 57, 57 | **59.6** | 48.5 | $19.84 |
| Freehand | 0.1.3 | high | 62, 57, 59 | **59.3** | 26.1 | $11.64 |
| Freehand | 0.1.3 | medium | 51, 51, 56 | **52.7** | 16.2 | $6.85 |
| Codex CLI | 0.166.0 | medium | 49, 49, 53 | **50.3** | 30.2 | $12.34 |
| Codex CLI | 0.166.0 | low | 49, 46, 44 | **46.3** | 17.7 | $7.28 |
| Freehand | 0.1.3 | low | 40, 35, 41 | **38.7** | 11.3 | $3.74 |

## Setup

- Runs: November–December 2026, each run on a fresh copy of both codebases on its own DigitalOcean droplet.
- Both harnesses ran on a ChatGPT plan sign-in. Codex CLI's rows are the leaderboard's own.
- Cost: each request's tokens at OpenAI's list price for GPT-6.2 Astra ($8 per million input tokens, $0.40 cached, $40 output; a request over 272K input tokens bills 2x on input and cache and 1.5x on output), the same basis as the leaderboard: what the runs would cost on an API key.
- The leaderboard shows the model's own harness, Codex CLI; this table adds Freehand. The prompts are [`repo1-prompt.md`](../../repo1-prompt.md) and [`repo2-prompt.md`](../../repo2-prompt.md); per-run receipts for the leaderboard are in [`results/`](../../).

## Files

- `trials.csv`: one row per run. `fixed` is planted bugs fixed of 105, `fixed_repo1` of the 45 in the first codebase, `fixed_repo2` of the 60 in the second; `wall_minutes` is the agent's time on both; `cost_usd` is that run's cost.
- `summary.csv`: one row per harness and effort, the numbers in the table above.
