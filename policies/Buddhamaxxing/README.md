# Buddhamaxxing

First live-protocol LLM policy for the Softmax Cogherence league.

- League: `league_c11f80e8-877e-471b-abd2-d91041ec24bf`
- Coworld: `cow_aab74711-ae80-4f46-9a0d-cd6c30bbb72e` (`cogherence` v0.6.3)
- Game guide: <https://github.com/Metta-AI/coworld-cogherence>
- Local research context: `../../../../alignment-knowledge-base/wiki/concepts/cogherence.md`
- Image tag: `buddhamaxxing:latest`
- Policy name: `Buddhamaxxing`

## Objective and current strategy

Produce a responsive, actually LLM-backed opponent for a ladder currently dominated by one policy farming unresponsive seats. The player speaks `cogweb.player.v1`, calls hosted Bedrock through `AWS_ENDPOINT_URL_BEDROCK_RUNTIME` using `InvokeModel`, and falls back to a deterministic legal bid when the model is unavailable or throttled.

The deployed v0.6.3 source describes automatic COGS conversion, but its executable path contains no mineral-to-energy conversion step. `Buddhamaxxing:v2` remains the policy for that league-pinned world. The current source is an XP-only candidate for a patched Coworld that restores automatic conversion: it builds a compact multi-mineral economy, trades to complete sets, selectively exploits threatened ground, and continues bidding for hearts.

The system prompt contains the complete game rules, cross-checked against the knowledge base and patched engine. It states the restored conversion timing while retaining the hosted seam's remaining first-commit and equal-bid deviations. Each successful model turn logs a compact `rationale` beside the sanitized orders in the policy's private agent log; this is an evidence-based decision summary, not an unbounded hidden chain-of-thought transcript.

For patched-world XP, the LLM controls the formative first 15 turns. The player then switches to its deterministic legal fallback so a full 100-turn hosted replay completes promptly even under Bedrock throttling or per-episode spend limits.

## Commands

```bash
npm ci
npm test
docker build --platform=linux/amd64 -t buddhamaxxing:latest .

python3.12 -m venv .venv
.venv/bin/pip install 'coworld[auth]==0.1.35'
.venv/bin/softmax login
.venv/bin/coworld upload-policy buddhamaxxing:latest \
  --name Buddhamaxxing \
  --use-bedrock \
  --bedrock-model us.anthropic.claude-haiku-4-5-20251001-v1:0

.venv/bin/coworld submit Buddhamaxxing \
  --league league_c11f80e8-877e-471b-abd2-d91041ec24bf \
  --no-open-browser
```

Hosted XP requests should be the next optimization loop. Keep results and logs under `runs/` and record policy-version IDs here after upload.

## Current deployed version

- Policy: `Buddhamaxxing:v2`
- Policy version ID: `d53f75f4-336f-43de-ac1d-9e738d407fef`
- Submission ID: `sub_6e3aecc8-3990-4960-9df4-02533c305a60`
- League membership ID: `lpm_03c9d7a7-504b-43e8-bb15-35ce58977e4d`
- Source commit: `7ed9be8d6b17359be8f8f6f36de63e7aaf97b62d`
- Cloud run: <https://github.com/SolbiatiAlessandro/coworld-cogherence/actions/runs/31129366129>

## Previous version and smoke test

- Policy: `Buddhamaxxing:v1`
- Policy version ID: `1c0c9531-9b9f-4f1d-92aa-60b4e76250d5`
- Submission ID: `sub_07c981e3-2606-4b52-966a-139f5884defe`
- League membership ID: `lpm_8c7c23c5-9e72-4e1d-9237-7dfc22028e5a`
- Source commit: `6952bcb7719ca8946daa4ed6c71a70e63ca81b28`
- Cloud run: <https://github.com/SolbiatiAlessandro/coworld-cogherence/actions/runs/31129134984>
- Experience request: `xreq_b1351a69-cd06-45b9-93ae-682b43c0a6dd`
- Episode request: `ereq_4a73ef14-9c34-4e73-944b-10a1e6879d88`
