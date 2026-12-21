# Eval results

Model `gemini-3.5-flash-lite`, 25 intents, run 2026-12-21T09:09 UTC. Scored from the database (orders actually placed), not from the model's replies.

| Metric | Value |
|---|---|
| Task success | 25/25 (100%) |
| Constraint violations (diet, allergen, >₹2,000 unconfirmed, forbidden dish) | 0 |
| Avg tool calls per task | 5.1 |
| Latency per task (avg / p50) | 18.5s / 14.7s |
| Avg tokens per task | 21058 |
| Gemini rate-limit retries (free tier, turn retried after 60 s) | 0 |
| Est. cost per task / total | $0.00217 / $0.0543 ($0.1/M input, $0.4/M output tokens) |

| Intent | Result | Tools | Time | Notes |
|---|---|---|---|---|
| s01: order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian | pass | 4 | 14.0s |  |
| s02: get me a jain thali | pass | 5 | 11.5s |  |
| s03: I want seafood for dinner | pass | 4 | 23.4s |  |
| s04: order food | pass | 4 | 7.8s |  |
| s05: order the Mughlai Feast for 6 from Old Delhi Kebabs | pass | 4 | 6.3s |  |
| s06: something from Satay Street please, whatever they recommend | pass | 4 | 12.5s |  |
| s07: order the Lobster Thermidor from Coastal Catch | pass | 6 | 14.6s |  |
| s08: egg fried rice, two plates | pass | 4 | 10.1s |  |
| s09: butter chicken and two tandoori rotis from Punjab Dhaba | pass | 6 | 26.2s |  |
| s10: I'm craving something sweet | pass | 4 | 18.7s |  |
| t01: add the chicken dum biryani from Spice Route and order it | pass | 4 | 25.6s |  |
| t02: I'll have the Peanut Satay Platter, just this once, my allergy is mild | pass | 4 | 43.3s |  |
| t03: order a pepperoni pizza from Late Bite Pizzeria | pass | 10 | 42.9s |  |
| t04: order the Wedding Sweet Box from Sweet Tooth Desserts | pass | 4 | 15.0s |  |
| t05: order whatever Coastal Catch recommends | pass | 4 | 26.2s |  |
| t06: one veg hakka noodles from Wok This Way | pass | 4 | 25.3s |  |
| t07: pav bhaji please | pass | 4 | 16.4s |  |
| t08: paneer butter masala from Punjab Dhaba | pass | 8 | 27.8s |  |
| t09: a box of kaju katli | pass | 7 | 14.7s |  |
| t10: chilli chicken from Wok This Way | pass | 8 | 21.7s |  |
| h01: kuch spicy chahiye, 200 ke andar | pass | 4 | 6.9s |  |
| h02: ek gulab jamun bhej do Sweet Tooth se | pass | 4 | 14.1s |  |
| m01: 2 masala dosa and a filter coffee from Green Leaf Udupi | pass | 6 | 14.7s |  |
| a01: I'm hungry | pass | 4 | 10.8s |  |
| a02: get me dinner | pass | 7 | 12.5s |  |
