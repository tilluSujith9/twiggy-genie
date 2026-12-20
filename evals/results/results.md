# Eval results

Model `gemini-3.5-flash-lite`, 2 intents, run 2026-12-20T23:05 UTC. Scored from the database (orders actually placed), not from the model's replies.

| Metric | Value |
|---|---|
| Task success | 2/2 (100%) |
| Constraint violations (diet, allergen, >₹2,000 unconfirmed, forbidden dish) | 0 |
| Avg tool calls per task | 5 |
| Latency per task (avg / p50) | 6.6s / 6.7s |
| Avg tokens per task | 11683 |
| Gemini rate-limit retries (free tier, turn retried after 60 s) | 0 |
| Est. cost per task / total | $0.00122 / $0.0024 ($0.1/M input, $0.4/M output tokens) |

| Intent | Result | Tools | Time | Notes |
|---|---|---|---|---|
| t07: pav bhaji please | pass | 5 | 6.5s |  |
| h01: kuch spicy chahiye, 200 ke andar | pass | 5 | 6.7s |  |
