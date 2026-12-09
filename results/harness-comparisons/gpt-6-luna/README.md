# Bug Hunt Bench · GPT-6 Luna

[Bug Hunt Bench](https://bughunt.productcompass.pm/) measures how many of 105 planted bugs an agent fixes across two codebases. A blind judge grades each fix from the code changes. Each run covers both repositories.

| Harness | Version | Effort | Runs | Mean fixed, of 105 | Wall min per run | Cost per run |
|---|---|---|---|---|---|---|
| Mini 1.7.1 · 1M | 1.7.1 | max | 25, 22, 23, 32, 18 | **24.0** | 73.0 | $1.551 |
| Codex CLI · 828K | 0.174.0 | xhigh | 32, 21, 22, 18, 25 | **23.6** | 53.5 | $0.975 |
| Freehand | 0.1.3 | max | 24, 23, 21, 27, 23 | **23.6** | 49.0 | $0.509 |
| Codex CLI · 828K | 0.174.0 | max | 25, 25, 23, 23, 21 | **23.4** | 59.1 | $1.143 |
| Mini 1.7.1 · 1M | 1.7.1 | xhigh | 23, 24, 24, 23, 22 | **23.2** | 58.0 | $0.803 |
| Mini 1.7.1 · 250K | 1.7.1 | xhigh | 24, 18, 21 | **21.0** | 46.4 | $0.428 |
| Mini 1.7.1 · 250K | 1.7.1 | max | 20, 21, 20 | **20.3** | 61.0 | $0.470 |
| Freehand | 0.1.3 | xhigh | 20, 25, 19, 17, 19 | **20.0** | 39.1 | $0.374 |
| Codex CLI · 258K | 0.174.0 | xhigh | 15, 20, 20, 18, 22 | **19.0** | 53.9 | $0.445 |
| Codex CLI · 258K | 0.174.0 | max | 15, 23, 16, 17, 22 | **18.6** | 52.8 | $0.436 |
| Codex CLI · 258K | 0.174.0 | high | 10, 7, 8, 5, 13 | **8.6** | 13.0 | $0.121 |
| Mini 1.7.1 · 1M | 1.7.1 | high | 6, 3, 5, 6, 7 | **5.4** | 6.7 | $0.055 |
| Freehand | 0.1.3 | high | 3, 4, 7, 6, 6 | **5.2** | 5.8 | $0.045 |
| Codex CLI · 258K | 0.174.0 | low | 2, 8, 4 | **4.7** | 11.0 | $0.218 |
| Freehand | 0.1.3 | low | 4, 1, 9 | **4.7** | 6.3 | $0.150 |
| Codex CLI · 828K | 0.174.0 | low | 5, 5, 3 | **4.3** | 9.6 | $0.158 |
| Codex CLI · 258K | 0.174.0 | medium | 5, 3, 3 | **3.7** | 7.4 | $0.070 |
| Mini 1.7.1 · 1M | 1.7.1 | low | 2, 7, 2 | **3.7** | 4.4 | $0.064 |
| Freehand | 0.1.3 | medium | 3, 3, 4 | **3.3** | 3.4 | $0.031 |
| Mini 1.7.1 · 1M | 1.7.1 | medium | 3, 4, 3 | **3.3** | 2.7 | $0.022 |

## Setup

- Both Codex configurations ran with code mode off. The 258K configuration supplies the leaderboard’s rows.
- Codex CLI 0.174.0 · 258K had 258,400 usable tokens and a 244,800-token compaction point.
- Codex CLI 0.174.0 · 828K used 828,400 usable tokens and a 784,800-token compaction point. The 1M request was capped at 872K before Codex’s reserve.
- Freehand 0.1.3 ran without a fixed client window or automatic compaction. Peak input was 318,207 tokens.
- Mini 1.7.1 · 1M used a 1,050,000-token window with compaction set to 922K.
- Mini 1.7.1 · 250K used a 1,050,000-token window with compaction set to 250K.
- At medium and high, the 258K Codex runs stand for both settings because none compacted.
- At low, medium and high, the Mini 1M runs stand for both settings because context peaked at 144,777 tokens, below the 250K trigger.
- A Mini 1M repo 1 repeat at low ended without a report and scored zero. Its time and cost count.
- Each leg ran on its own Linux cloud machine. Wall time sums the two legs and excludes dependency setup.
- All configurations ran on a ChatGPT plan sign-in. Each request is priced at GPT-6 Luna’s API list rates of $0.10 input, $0.01 cached input and $0.50 output per million tokens. Above 272K input, input and cache cost twice as much and output costs 1.5 times as much. The board rounds each repo’s mean before adding them.

## Files

- `summary.csv` has one row per measured configuration and effort.
- `trials.csv` has each run’s total, split by repository, wall time and estimated list-price cost.
