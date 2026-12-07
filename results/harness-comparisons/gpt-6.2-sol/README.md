# Bug Hunt Bench · GPT-6.2 Sol

[Bug Hunt Bench](https://bughunt.productcompass.pm/) plants 105 bugs in two codebases (45 and 60) and counts how many an agent fixes; a blind judge grades each fix from the agent's diff, not from its report. GPT-6.2 Sol in two harnesses, OpenAI's Codex CLI and Microsoft's Freehand, at five effort levels, three runs each.

| Harness | Version | Effort | Runs | Mean fixed, of 105 | Wall min per run | Cost per run |
|---|---|---|---|---|---|---|
| Freehand | 0.1.3 | high | 57, 50, 61 | **56.0** | 21.1 | $3.07 |
| Freehand | 0.1.3 | max | 54, 55, 58 | **55.7** | 55.7 | $6.08 |
| Codex CLI | 0.166.0 | max | 54, 54, 56 | **54.7** | 68.2 | $7.00 |
| Freehand | 0.1.3 | xhigh | 54, 53, 48 | **51.7** | 30.4 | $2.76 |
| Codex CLI | 0.166.0 | high | 49, 48, 52 | **49.7** | 42.4 | $4.14 |
| Codex CLI | 0.166.0 | xhigh | 46, 49, 52 | **49.0** | 41.4 | $3.89 |
| Codex CLI | 0.166.0 | medium | 47, 46, 44 | **45.7** | 31.7 | $3.22 |
| Freehand | 0.1.3 | medium | 44, 43, 43 | **43.3** | 20.0 | $2.03 |
| Codex CLI | 0.166.0 | low | 41, 35, 32 | **36.0** | 18.9 | $1.96 |
| Freehand | 0.1.3 | low | 34, 30, 30 | **31.3** | 10.2 | $0.98 |

## Setup

- Runs: November–December 2026, each run on a fresh copy of both codebases on its own DigitalOcean droplet.
- Both harnesses ran on a ChatGPT plan sign-in, except Freehand at high effort, whose three runs used an API key (one check run on the plan scored 54). The model and its effort setting are the same either way. Codex CLI's rows are the leaderboard's own.
- Cost: each request's tokens at OpenAI's list price for GPT-6.2 Sol ($2 per million input tokens, $0.10 cached, $10 output; a request over 272K input tokens bills 2x on input and cache and 1.5x on output), the same basis as the leaderboard: what the runs would cost on an API key.
- The leaderboard shows the model's own harness, Codex CLI; this table adds Freehand. The prompts are [`repo1-prompt.md`](../../repo1-prompt.md) and [`repo2-prompt.md`](../../repo2-prompt.md); per-run receipts for the leaderboard are in [`results/`](../../).

## Files

- `trials.csv`: one row per run. `fixed` is planted bugs fixed of 105, `fixed_repo1` of the 45 in the first codebase, `fixed_repo2` of the 60 in the second; `wall_minutes` is the agent's time on both; `cost_usd` is that run's cost.
- `summary.csv`: one row per harness and effort, the numbers in the table above.
