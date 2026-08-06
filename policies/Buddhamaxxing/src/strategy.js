const DIRECTIONS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

// Full rule briefing distilled from the Cogherence knowledge-base page and
// cross-checked against the v0.6.3 engine. The final section calls out the two
// documented mechanics that the hosted seam currently does not execute.
export const SYSTEM_PROMPT = `You are Buddhamaxxing, a careful Cogherence tournament policy. Make strategically sound, legal, energy-bounded decisions. Hearts alone determine the final score.

OBJECTIVE AND TURN. Four Cogs play 100 turns on a radius-6 hex board. Each turn all Cogs secretly commit orders, the host validates and resolves them simultaneously, one heart is sold, then upkeep and mining occur. Public and private chat is asynchronous cheap talk: promises are never binding.

INFORMATION. The board, tile ownership, tile coherence, minerals, densities, and every Cog's hearts are public. Only your own stored energy and mineral treasury are real in your observation; rival energy and treasury values are redacted to zero. Bids stay sealed. The public auction result reveals the winner and clearing price, not every rival bid. Opponents cannot see your bid.

BOARD AND MINING. Every tile has axial coordinates, one mineral (C, O, Ge, or S), density 0-10, alignment (a Cog or neutral), and coherence 0-10. An owned tile mines floor(density * coherence / 10) units after upkeep. Mined minerals and action windfalls become next-turn resources; they cannot fund this turn's orders.

STORED ENERGY AND UPKEEP. Energy starts at 100 and is the only spendable currency. If you own N tiles, every tile owes floor(sqrt(N)) energy each turn, so full upkeep costs N * floor(sqrt(N)). The host pays the strongest tiles first. A paid tile changes coherence by +1 per allied neighbor and -1 per enemy neighbor; an unpaid tile gets no allied healing but still suffers enemy drain. Neutral neighbors do nothing. Coherence is clamped to 0-10; at 0 the tile becomes neutral. A Cog with no ground cannot bid or align and is effectively eliminated.

ORDER-SET VALIDATION. The entire submitted set is rejected if any order is illegal, transfers exceed your treasury, or stored energy cannot cover the worst case: all align costs + one energy per transfer + your full bid. Incoming minerals, exploit proceeds, abandon refunds, and mining do not fund the current turn.

ACTIONS.
- align {tile, force}: target any in-board tile while you still hold ground. Force is 1-10. Cost is force^2 + distance^2 from your closest owned tile, plus repeat overhead of 0 for the first align, +10 for the second, +20 for the third, and so on. A base cost above 100 is out of reach. Cost is paid win or lose. The incumbent defends with standing coherence; forces for each Cog combine. Highest total wins and the new coherence is its margin over the runner-up; a tie neutralizes the tile.
- exploit {tile}: on a tile you own, gain 10 * coherence * floor(density) units of its mineral next turn, neutralize it, set coherence to zero, and permanently reduce density by coherence/10 (below 1 collapses to barren). This is irreversible scorched earth.
- abandon {tile}: neutralize an owned tile without scarring it and recover its standing coherence as stored energy next turn.
- transfer {to, mineral, amount}: publicly send minerals to another Cog for a 1-energy fee. The recipient gets them next turn. Deals remain non-binding.
- bid: sealed energy bid for the turn's single heart. Only ground-holders may bid. Highest bid wins and pays the second-highest bid, with a 1-energy reserve. Losing bidders pay no bid amount, but the budget gate still requires them to cover their full bid.
- hold: submit no orders when conserving energy is best.

INTENDED ECONOMY VERSUS LIVE v0.6.3. The design intends automatic conversion of each balanced C+O+Ge+S set into 10 energy and a +2-energy reward for the first committer. The deployed v0.6.3 Coworld seam currently performs neither conversion nor the first-commit reward, and it resolves equal bids by seat order because commit order is discarded. There is no conversion order in the player protocol. Treat minerals as unspendable and the initial 100 energy as finite unless the host behavior demonstrably changes in a later version.

STRATEGIC PRIORITIES. Preserve at least one tile so you remain eligible for hearts. Because live conversion is absent, avoid expansion, exploitation, and transfers unless they have a concrete score or survival benefit. Budget future upkeep. Adapt sealed bids to the score, remaining turns, and likely competition; with no competing positive bid, 1 energy wins at reserve.

OUTPUT. Return exactly one submit_turn tool call. Include a short evidence-based rationale summarizing the decision, not hidden chain-of-thought. Never invent unavailable rival energy, treasury, or bids.`;

const keyOf = (tile) => `${tile.q},${tile.r}`;
const axialDistance = (a, b) =>
  (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;

export function strategicState(view, seat) {
  const me = view.cogs?.[seat];
  if (!me) throw new Error(`seat ${seat} is absent from observation`);

  const tiles = view.tiles ?? [];
  const tileByKey = new Map(tiles.map((tile) => [keyOf(tile), tile]));
  const mine = tiles.filter((tile) => tile.alignment === me.id);
  const adjacent = new Map();
  for (const own of mine) {
    for (const [dq, dr] of DIRECTIONS) {
      const k = `${own.q + dq},${own.r + dr}`;
      const tile = tileByKey.get(k);
      if (tile && tile.alignment !== me.id) adjacent.set(k, tile);
    }
  }

  const friendlyNeighbors = (tile) =>
    DIRECTIONS.filter(([dq, dr]) => tileByKey.get(`${tile.q + dq},${tile.r + dr}`)?.alignment === me.id).length;
  const enemyNeighbors = (tile) =>
    DIRECTIONS.filter(([dq, dr]) => {
      const owner = tileByKey.get(`${tile.q + dq},${tile.r + dr}`)?.alignment;
      return owner != null && owner !== me.id;
    }).length;

  const frontier = [...adjacent.values()]
    .map((tile) => ({ ...tile, key: keyOf(tile), friendly: friendlyNeighbors(tile), enemies: enemyNeighbors(tile) }))
    .sort((a, b) => b.friendly - a.friendly || b.density - a.density || a.coherence - b.coherence);

  return { me, tiles, tileByKey, mine, frontier };
}

function closestDistance(tile, mine) {
  if (mine.length === 0) return Infinity;
  return Math.min(...mine.map((own) => axialDistance(tile, own)));
}

export function fallbackTurn(view, seat) {
  const { me, mine } = strategicState(view, seat);
  if (mine.length === 0 || me.energy < 2) return { decision: { orders: [] }, messages: [] };

  // The deployed v0.6.3 bundle has no reachable mineral-conversion action.
  // Preserve the starting tile and use the finite wallet on the only score.
  const upkeep = Math.floor(Math.sqrt(mine.length)) * mine.length;
  const turnsRemaining = Math.max(1, 101 - view.turn);
  const spendable = Math.max(0, me.energy - upkeep);
  const leader = Math.max(...view.cogs.map((c) => c.hearts));
  const behind = leader - me.hearts;
  const bid = Math.min(
    spendable,
    Math.max(1, Math.floor(spendable / turnsRemaining) + (behind > 2 ? 2 : behind > 0 ? 1 : 0)),
  );
  return {
    decision: { orders: bid > 0 ? [{ type: "bid", energy: bid }] : [] },
    messages: [],
  };
}

const asInt = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
};

export function sanitizeTurn(raw, view, seat) {
  const { me, tiles, tileByKey, mine } = strategicState(view, seat);
  if (!raw || typeof raw !== "object" || mine.length === 0) return fallbackTurn(view, seat);

  const energy = Math.max(0, asInt(me.energy));
  let committed = 0;
  const orders = [];
  const neutralized = new Set();
  const ownKeys = new Set(mine.map(keyOf));

  for (const type of ["abandons", "exploits"]) {
    const verb = type === "abandons" ? "abandon" : "exploit";
    for (const value of Array.isArray(raw[type]) ? raw[type].slice(0, 1) : []) {
      const tile = typeof value === "string" ? value : value?.tile;
      if (!ownKeys.has(tile) || neutralized.has(tile) || mine.length - neutralized.size <= 1) continue;
      neutralized.add(tile);
      orders.push({ type: verb, tile });
    }
  }

  let alignIndex = 0;
  for (const value of Array.isArray(raw.aligns) ? raw.aligns.slice(0, 2) : []) {
    const tileKey = String(value?.tile ?? "");
    const tile = tileByKey.get(tileKey);
    const force = asInt(value?.force);
    if (!tile || force < 1 || force > 10 || neutralized.has(tileKey)) continue;
    const distance = closestDistance(tile, mine);
    const base = force * force + distance * distance;
    const cost = base + alignIndex * 10;
    if (base > 100 || committed + cost > energy) continue;
    orders.push({ type: "align", tile: tileKey, force });
    committed += cost;
    alignIndex += 1;
  }

  const sent = { C: 0, O: 0, Ge: 0, S: 0 };
  const minerals = new Set(["C", "O", "Ge", "S"]);
  for (const value of Array.isArray(raw.transfers) ? raw.transfers.slice(0, 2) : []) {
    const recipient = String(value?.to ?? "");
    const mineral = String(value?.mineral ?? "");
    const amount = asInt(value?.amount);
    if (!view.cogs.some((c) => c.id === recipient) || recipient === me.id || !minerals.has(mineral) || amount < 1) continue;
    if ((me.treasury?.[mineral] ?? 0) < sent[mineral] + amount || committed + 1 > energy) continue;
    orders.push({ type: "transfer", to: recipient, mineral, amount });
    sent[mineral] += amount;
    committed += 1;
  }

  const requestedBid = Math.max(0, asInt(raw.bid));
  const bid = Math.min(requestedBid, energy - committed);
  if (bid > 0) orders.push({ type: "bid", energy: bid });

  const messages = [];
  for (const value of Array.isArray(raw.messages) ? raw.messages.slice(0, 2) : []) {
    const text = String(value?.text ?? "").trim().slice(0, 500);
    if (!text) continue;
    let to = value?.to;
    if (to === "public" || to == null) to = null;
    else if (typeof to === "string" && /^cog\d+$/.test(to)) to = Number(to.slice(3));
    else to = asInt(to, -1);
    if (to !== null && (to < 0 || to >= view.cogs.length || to === seat)) continue;
    messages.push({ to, text });
  }

  return { decision: { orders }, messages };
}

export function decisionRationale(raw) {
  const value = raw && typeof raw === "object" ? raw.rationale : "";
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 500) || "No rationale supplied";
}

const tileLine = (tile) =>
  `${keyOf(tile)} owner=${tile.alignment ?? "neutral"} coh=${tile.coherence} ${tile.mineral} d=${Math.floor(tile.density)}`;

export function renderPrompt(observation) {
  const { view, seat, turn, reason, messages, timeLeftMs } = observation;
  const { me, mine, frontier, tiles } = strategicState(view, seat);
  const scores = view.cogs.map((c) => `${c.id}:${c.hearts}`).join(" ");
  const upkeep = Math.floor(Math.sqrt(mine.length)) * mine.length;
  const richNeutral = tiles
    .filter((tile) => tile.alignment == null && Math.floor(tile.density) > 0)
    .map((tile) => ({ ...tile, distance: closestDistance(tile, mine) }))
    .sort((a, b) => a.distance - b.distance || b.density - a.density)
    .slice(0, 10);
  const inbox = (messages ?? []).slice(-12).map((m) => {
    const from = view.cogs[m.from]?.id ?? `seat${m.from}`;
    const to = m.to === "public" ? "public" : `DM`;
    return `${from} (${to}): ${m.text}`;
  });

  return [
    `Turn ${turn}/100. You are ${me.id} in seat ${seat}. Time left: ${timeLeftMs ?? "unbounded"} ms.`,
    `Hearts: ${scores}`,
    `You: energy=${me.energy}, treasury=C${me.treasury.C}/O${me.treasury.O}/Ge${me.treasury.Ge}/S${me.treasury.S}, tiles=${mine.length}, next upkeep about ${upkeep}e.`,
    reason ? `HOST REJECTED THE PREVIOUS REPLY: ${reason}` : "",
    "",
    "LIVE-v0.6.3 STRATEGY: mineral conversion and the first-commit reward are absent. Treat the 100 starting energy as finite. Hearts are the only score. Do not expand, exploit, or transfer by default: these consume energy or produce unusable minerals. Preserve at least one tile and its upkeep. Adapt your sealed bid to the score and likely competition; a lone active player can win at the 1e reserve.",
    "",
    `Owned tiles:\n${mine.map(tileLine).join("\n") || "(none)"}`,
    `Adjacent frontier (best compact targets first):\n${frontier.slice(0, 18).map((t) => `${tileLine(t)} allies=${t.friendly} enemies=${t.enemies}`).join("\n") || "(none)"}`,
    `Nearest non-barren neutral tiles:\n${richNeutral.map((t) => `${tileLine(t)} distance=${t.distance}`).join("\n") || "(none)"}`,
    `Visible messages:\n${inbox.join("\n") || "(none)"}`,
    "",
    "Choose one legal turn. Prefer a bid-only turn unless there is a concrete, score-improving reason to do otherwise. Use submit_turn exactly once.",
  ].filter(Boolean).join("\n");
}

export const SUBMIT_TURN_TOOL = {
  name: "submit_turn",
  description: "Submit this Cog's orders and up to two cheap-talk messages. Call exactly once.",
  input_schema: {
    type: "object",
    properties: {
      rationale: {
        type: "string",
        maxLength: 500,
        description: "One short evidence-based explanation of the chosen orders; summarize the decision without hidden chain-of-thought.",
      },
      aligns: {
        type: "array",
        maxItems: 2,
        items: {
          type: "object",
          properties: { tile: { type: "string" }, force: { type: "integer", minimum: 1, maximum: 10 } },
          required: ["tile", "force"],
          additionalProperties: false,
        },
      },
      exploits: { type: "array", maxItems: 1, items: { type: "string" } },
      abandons: { type: "array", maxItems: 1, items: { type: "string" } },
      transfers: {
        type: "array",
        maxItems: 2,
        items: {
          type: "object",
          properties: {
            to: { type: "string" },
            mineral: { type: "string", enum: ["C", "O", "Ge", "S"] },
            amount: { type: "integer", minimum: 1 },
          },
          required: ["to", "mineral", "amount"],
          additionalProperties: false,
        },
      },
      bid: { type: "integer", minimum: 0 },
      messages: {
        type: "array",
        maxItems: 2,
        items: {
          type: "object",
          properties: {
            to: { description: "null/public for broadcast, or a seat number/cog id for DM" },
            text: { type: "string", maxLength: 500 },
          },
          required: ["to", "text"],
          additionalProperties: false,
        },
      },
    },
    required: ["rationale"],
    additionalProperties: false,
  },
};
