import assert from "node:assert/strict";
import { test } from "node:test";
import {
  areDirectorStatesEqual,
  findActiveCaption,
  findForwardClickCues,
  formatMs,
  resolveEffectiveDurationMs,
  resolveStateAt,
} from "./resolveState.ts";

const sampleCues = [
  { at_ms: 8450, type: "set_value", target: "#lr-slider", value: 0.85 },
  { at_ms: 0, type: "slide", target: "0" },
  { at_ms: 4120, type: "highlight", target: "cell_1" },
  { at_ms: 11200, type: "click", target: "Run Step" },
  { at_ms: 15000, type: "slide", target: "2" },
  { at_ms: 15000, type: "highlight", target: "none" },
  { at_ms: 18500, type: "set_value", target: "#lr-slider", value: 0.15 },
  { at_ms: 21000, type: "set_value", target: "#show-grid", value: true },
];

const sampleCaptions = [
  { start_ms: 0, end_ms: 3900, text: "Start at the bowl minimum with small steps." },
  { start_ms: 4100, end_ms: 8300, text: "Highlight the gradient update rule in cell one." },
  { start_ms: 8400, end_ms: 14000, text: "Watch the learning rate jump to 0.85." },
];

test("resolveStateAt handles unsorted cues deterministically at t=0", () => {
  const s0 = resolveStateAt(0, sampleCues);
  assert.deepEqual(s0, {
    slide: 0,
    highlight: null,
    widgets: {},
  });
});

test("resolveStateAt accumulates slide, highlight, and widgets forward", () => {
  const s9000 = resolveStateAt(9000, sampleCues);
  assert.deepEqual(s9000, {
    slide: 0,
    highlight: "cell_1",
    widgets: { "#lr-slider": 0.85 },
  });

  const s22000 = resolveStateAt(22000, sampleCues);
  assert.deepEqual(s22000, {
    slide: 2,
    highlight: null,
    widgets: { "#lr-slider": 0.15, "#show-grid": true },
  });
});

test("resolveStateAt scrubs backward cleanly without stale highlights or widgets", () => {
  // Jump to end first, then scrub back to 4500ms and 0ms
  const endState = resolveStateAt(25000, sampleCues);
  assert.equal(endState.slide, 2);
  assert.equal(endState.widgets["#show-grid"], true);

  const midState = resolveStateAt(4500, sampleCues);
  assert.deepEqual(midState, {
    slide: 0,
    highlight: "cell_1",
    widgets: {},
  });

  const backToStart = resolveStateAt(0, sampleCues);
  assert.deepEqual(backToStart, {
    slide: 0,
    highlight: null,
    widgets: {},
  });

  // Negative timestamps clamp safely to 0
  assert.deepEqual(resolveStateAt(-500, sampleCues), backToStart);
});

test("findForwardClickCues triggers ONLY on forward crossings, never backward scrub", () => {
  // Forward crossing over 11200ms
  const forward = findForwardClickCues(11000, 11300, sampleCues);
  assert.equal(forward.length, 1);
  assert.equal(forward[0].target, "Run Step");

  // Exact boundary hit
  const exact = findForwardClickCues(11199, 11200, sampleCues);
  assert.equal(exact.length, 1);

  // Already passed -> no double fire
  const after = findForwardClickCues(11200, 11500, sampleCues);
  assert.equal(after.length, 0);

  // Backward scrub crossing 11200ms -> MUST be empty
  const backward = findForwardClickCues(12000, 10000, sampleCues);
  assert.equal(backward.length, 0);
});

test("findActiveCaption returns matching chunk or null in gaps", () => {
  assert.equal(
    findActiveCaption(1200, sampleCaptions)?.text,
    "Start at the bowl minimum with small steps."
  );
  // Gap between 3900ms and 4100ms
  assert.equal(findActiveCaption(4000, sampleCaptions), null);
  assert.equal(
    findActiveCaption(8400, sampleCaptions)?.text,
    "Watch the learning rate jump to 0.85."
  );
  assert.equal(findActiveCaption(99999, sampleCaptions), null);
});

test("formatMs formats timestamps cleanly", () => {
  assert.equal(formatMs(0), "0:00");
  assert.equal(formatMs(-1000), "0:00");
  assert.equal(formatMs(9500), "0:09");
  assert.equal(formatMs(42000), "0:42");
  assert.equal(formatMs(115000), "1:55");
  assert.equal(formatMs(605000), "10:05");
});

test("areDirectorStatesEqual & resolveEffectiveDurationMs work accurately", () => {
  const a = resolveStateAt(9000, sampleCues);
  const b = resolveStateAt(9500, sampleCues);
  const c = resolveStateAt(22000, sampleCues);
  assert.equal(areDirectorStatesEqual(a, b), true);
  assert.equal(areDirectorStatesEqual(a, c), false);

  const dur = resolveEffectiveDurationMs(
    { duration_ms: 0, cues: sampleCues, captions: sampleCaptions },
    null
  );
  assert.equal(dur, 22500);
});
