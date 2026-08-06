import test from "node:test";
import assert from "node:assert/strict";
import { fallbackTurn, sanitizeTurn } from "../src/strategy.js";

function view(overrides = {}) {
  return {
    turn: 1,
    cogs: [
      { id: "cog0", index: 0, hearts: 0, energy: 100, treasury: { C: 2, O: 0, Ge: 0, S: 0 } },
      { id: "cog1", index: 1, hearts: 0, energy: 0, treasury: { C: 0, O: 0, Ge: 0, S: 0 } },
    ],
    tiles: [
      { q: 0, r: 0, alignment: "cog0", coherence: 10, mineral: "C", density: 10 },
      { q: 1, r: 0, alignment: null, coherence: 0, mineral: "O", density: 8 },
      { q: 2, r: 0, alignment: "cog1", coherence: 2, mineral: "S", density: 5 },
    ],
    ...overrides,
  };
}

test("fallback preserves the only tile and bids within energy", () => {
  const turn = fallbackTurn(view(), 0);
  assert.deepEqual(turn.decision.orders, [{ type: "bid", energy: 1 }]);
});

test("sanitizer bounds force, repeat cost, transfers, and bid to stored energy", () => {
  const state = view();
  state.cogs[0].energy = 20;
  const turn = sanitizeTurn({
    aligns: [
      { tile: "1,0", force: 2 },
      { tile: "2,0", force: 2 },
      { tile: "bad", force: 99 },
    ],
    transfers: [{ to: "cog1", mineral: "C", amount: 2 }],
    bid: 100,
  }, state, 0);
  assert.deepEqual(turn.decision.orders, [
    { type: "align", tile: "1,0", force: 2 },
    { type: "transfer", to: "cog1", mineral: "C", amount: 2 },
    { type: "bid", energy: 14 },
  ]);
});

test("sanitizer will not abandon the last tile", () => {
  const turn = sanitizeTurn({ abandons: ["0,0"], bid: 2 }, view(), 0);
  assert.deepEqual(turn.decision.orders, [{ type: "bid", energy: 2 }]);
});

test("sanitizer converts cog ids in cheap-talk messages to seat numbers", () => {
  const turn = sanitizeTurn({ bid: 1, messages: [{ to: "cog1", text: "truce?" }, { to: "public", text: "hello" }] }, view(), 0);
  assert.deepEqual(turn.messages, [{ to: 1, text: "truce?" }, { to: null, text: "hello" }]);
});
