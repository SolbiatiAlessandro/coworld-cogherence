# Cogherence LLM Policy

First live-protocol LLM policy for the Softmax Cogherence league.

- League: `league_c11f80e8-877e-471b-abd2-d91041ec24bf`
- Coworld: `cow_aab74711-ae80-4f46-9a0d-cd6c30bbb72e` (`cogherence` v0.6.3)
- Game guide: <https://github.com/Metta-AI/coworld-cogherence>
- Local research context: `../../../../alignment-knowledge-base/wiki/concepts/cogherence.md`
- Image tag: `cogherence-llm-policy:latest`
- Policy name: `yudialex-cogherence-llm`

## Objective and current strategy

Produce a responsive, actually LLM-backed opponent for a ladder currently dominated by one policy farming unresponsive seats. The player speaks `cogweb.player.v1`, calls hosted Bedrock through `AWS_ENDPOINT_URL_BEDROCK_RUNTIME` using `InvokeModel`, and falls back to a deterministic legal bid when the model is unavailable or throttled.

The deployed v0.6.3 source describes automatic COGS conversion, but its executable path contains no mineral-to-energy conversion step. The current strategy therefore treats the initial 100 energy as finite, preserves the starting tile, minimizes upkeep, and prioritizes hearts. The LLM adapts sealed bids and may deviate only when it has concrete evidence that the live mechanics differ.

## Commands

```bash
npm ci
npm test
docker build --platform=linux/amd64 -t cogherence-llm-policy:latest .

python3.12 -m venv .venv
.venv/bin/pip install 'coworld[auth]==0.1.35'
.venv/bin/softmax login
.venv/bin/coworld upload-policy cogherence-llm-policy:latest \
  --name yudialex-cogherence-llm \
  --use-bedrock \
  --bedrock-model us.anthropic.claude-haiku-4-5-20251001-v1:0

.venv/bin/coworld submit yudialex-cogherence-llm \
  --league league_c11f80e8-877e-471b-abd2-d91041ec24bf \
  --no-open-browser
```

Hosted XP requests should be the next optimization loop. Keep results and logs under `runs/` and record policy-version IDs here after upload.
