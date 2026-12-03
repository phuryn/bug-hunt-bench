# Bug Hunt Bench · Amazon Ergo 1.0

[Bug Hunt Bench](https://bughunt.productcompass.pm/) plants 105 bugs in two codebases (45 and 60) and counts how many an
agent fixes; a blind judge grades each fix from the agent's diff, not from its report. Three runs per harness (one for
Pi), Amazon Ergo 1.0 on OpenRouter pinned to Amazon Bedrock, with no effort setting sent.

| Harness | Version | Run 1 | Run 2 | Run 3 | Mean fixed, of 105 | Wall min per run | Cost per run |
|---|---|---|---|---|---|---|---|
| OpenCode 2 | 2.4.4 | 44 | 38 | 41 | **41.0** | 71 | $9.63 |
| Pi | 1.5.2 | 40 | – | – | **40.0** | 64 | $9.72 |
| Mini Harness | 1.2.1 | 36 | 38 | 36 | **36.7** | 96 | $12.51 |
| Claude Code | 2.1.321 | 38 | 34 | 33 | **35.0** | 63 | $7.99 |

## Setup

- Runs: 3 December 2026, each harness on a fresh copy of both codebases, every repo leg on its own cloud machine of the
  same type (Linux, 8 vCPU, 16 GB).
- Model: `amazon/ergo-1.0` on OpenRouter, pinned to Amazon Bedrock with no fallback to other hosts, no reasoning effort
  sent (the model's default), 1,048,568-token window and 64,000-token output limit. OpenCode 2, Pi and Mini Harness
  compact the context at 800,000 tokens; Claude Code at its own threshold for a 1M window.
- Mini Harness run 3: its first-codebase leg is a rerun. The first attempt ended early when Mini Harness 1.2.1 took a
  reply with reasoning but no text or tool call for the end of the task, a bug fixed in 1.3.3; the rerun used 1.2.1,
  like runs 1 and 2.
- Cost: tokens at Amazon Bedrock's list price on OpenRouter ($1 per million input tokens, $1.25 cache writes, $0.03
  cache reads, $3 output); Claude Code's are what OpenRouter charged for its calls.
- The leaderboard shows OpenCode 2, the best of the four; this table compares the others. The prompts are
  [`repo1-prompt.md`](../../repo1-prompt.md) and [`repo2-prompt.md`](../../repo2-prompt.md); per-run receipts for the
  leaderboard are in [`results/`](../../).

## Files

- `trials.csv`: one row per run. `fixed` is planted bugs fixed of 105, `fixed_repo1` of the 45 in the first codebase,
  `fixed_repo2` of the 60 in the second; `wall_minutes` is the agent's time on both; `cost_usd` is that run's cost.
- `summary.csv`: one row per harness, the numbers in the table above.
