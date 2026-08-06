import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import WebSocket from "ws";
import {
  decisionRationale,
  fallbackTurn,
  MODEL_TURN_LIMIT,
  renderPrompt,
  sanitizeTurn,
  SUBMIT_TURN_TOOL,
  SYSTEM_PROMPT,
} from "./strategy.js";

const wsUrl = process.env.COWORLD_PLAYER_WS_URL;
if (!wsUrl) throw new Error("COWORLD_PLAYER_WS_URL is required");

const model = process.env.BEDROCK_MODEL;
const endpoint = process.env.AWS_ENDPOINT_URL_BEDROCK_RUNTIME;
const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-west-2";
const client = model
  ? new BedrockRuntimeClient({ region, ...(endpoint ? { endpoint } : {}) })
  : null;

async function decide(observation) {
  if (observation.turn > MODEL_TURN_LIMIT) {
    const turn = fallbackTurn(observation.view, observation.seat);
    console.log(JSON.stringify({
      kind: "scheduled-fallback",
      turn: observation.turn,
      reason: `LLM horizon ended after turn ${MODEL_TURN_LIMIT}`,
      orders: turn.decision.orders,
    }));
    return turn;
  }
  if (!client || !model) {
    console.error(JSON.stringify({ kind: "fallback", turn: observation.turn, reason: "Bedrock model unavailable" }));
    return fallbackTurn(observation.view, observation.seat);
  }

  const timeoutMs = Math.max(1500, Math.min(25_000, (observation.timeLeftMs ?? 30_000) - 1000));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const body = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 700,
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: renderPrompt(observation) }],
      tools: [SUBMIT_TURN_TOOL],
      tool_choice: { type: "tool", name: "submit_turn" },
    };
    const response = await client.send(
      new InvokeModelCommand({
        modelId: model,
        contentType: "application/json",
        accept: "application/json",
        body: new TextEncoder().encode(JSON.stringify(body)),
      }),
      { abortSignal: controller.signal },
    );
    const parsed = JSON.parse(new TextDecoder().decode(response.body));
    const call = parsed.content?.find((block) => block.type === "tool_use" && block.name === "submit_turn");
    if (!call) throw new Error(`model returned no submit_turn call (${parsed.stop_reason ?? "unknown stop"})`);
    const turn = sanitizeTurn(call.input, observation.view, observation.seat);
    console.log(JSON.stringify({
      kind: "decision",
      turn: observation.turn,
      model,
      rationale: decisionRationale(call.input),
      orders: turn.decision.orders,
    }));
    return turn;
  } catch (error) {
    console.error(JSON.stringify({
      kind: "fallback",
      turn: observation.turn,
      endpoint: endpoint ?? "direct-aws",
      error: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    }));
    return fallbackTurn(observation.view, observation.seat);
  } finally {
    clearTimeout(timer);
  }
}

const ws = new WebSocket(wsUrl);
let welcome = null;

ws.on("open", () => console.log(JSON.stringify({ kind: "connected", model: model ?? null, endpoint: endpoint ?? null })));
ws.on("message", (data) => {
  let message;
  try {
    message = JSON.parse(data.toString());
  } catch (error) {
    console.error(`invalid game frame: ${error}`);
    return;
  }
  if (message.type === "welcome") {
    welcome = message;
    console.log(JSON.stringify({ kind: "welcome", protocol: message.protocol, slot: message.slot, config: message.config }));
    return;
  }
  if (message.type === "final") {
    console.log(JSON.stringify({ kind: "final", scores: message.scores }));
    ws.close();
    return;
  }
  if (message.type !== "observation") return;

  void decide({ ...message, config: welcome?.config }).then(({ decision, messages }) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "reply", id: message.id, decision, messages }));
  });
});

ws.on("error", (error) => {
  console.error(`websocket error: ${error instanceof Error ? error.message : String(error)}`);
});
ws.on("close", (code, reason) => {
  console.log(JSON.stringify({ kind: "closed", code, reason: reason.toString() }));
  process.exit(code === 1000 || code === 1005 ? 0 : 1);
});
