import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  BALL_RADIUS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  SLOT_COUNT,
  pickRandomSlot,
  planPinballRun,
  simulateLaunch,
  slotForX,
} from "../lib/cny-pinball.mjs";

const page = readFileSync("app/luckycny/pinball/page.tsx", "utf8");
const component = readFileSync("components/cny/FortuneBagPinball.tsx", "utf8");
const nextConfig = readFileSync("next.config.ts", "utf8");
const sitemap = readFileSync("app/sitemap.ts", "utf8");
const navigation = readFileSync("config/navigation.ts", "utf8");
const copy = JSON.parse(readFileSync("config/cny-lucky-pinball.json", "utf8")).copy;

test("every slot can be reached by a real simulated path", () => {
  for (let slot = 0; slot < SLOT_COUNT; slot += 1) {
    const run = planPinballRun(slot);
    assert.equal(run.slot, slot);
    assert.equal(run.settled, true);
    const last = run.frames[run.frames.length - 1];
    assert.equal(slotForX(last.x), slot);
    assert.ok(run.frames.length / 60 >= 4, "path is long enough to watch");
    assert.ok(run.frames.length / 60 <= 12, "path is not endless");
  }
});

test("the simulation is deterministic and the ball never leaves the board", () => {
  const a = simulateLaunch(42);
  const b = simulateLaunch(42);
  assert.deepEqual(a.frames, b.frames);
  for (const frame of a.frames) {
    assert.ok(frame.x >= BALL_RADIUS - 0.01 && frame.x <= BOARD_WIDTH - BALL_RADIUS + 0.01);
    assert.ok(frame.y >= 0 && frame.y <= BOARD_HEIGHT);
  }
});

test("planPinballRun rejects a slot that does not exist and picks valid random slots", () => {
  assert.throws(() => planPinballRun(-1), RangeError);
  assert.throws(() => planPinballRun(SLOT_COUNT), RangeError);
  assert.equal(pickRandomSlot(() => 0), 0);
  assert.equal(pickRandomSlot(() => 0.999999), SLOT_COUNT - 1);
});

test("the pinball page is Preview/dev only, hidden, noindex and not linked anywhere", () => {
  assert.match(page, /VERCEL_ENV === "production"\) notFound\(\)/);
  assert.match(page, /robots: \{ index: false, follow: false/);
  assert.match(nextConfig, /source: "\/luckycny\/pinball"/);
  assert.doesNotMatch(sitemap, /pinball/i);
  assert.doesNotMatch(navigation, /pinball/i);
});

test("pinball copy exists in every locale and has no demo or sample wording", () => {
  for (const locale of ["en", "zh", "ms"]) {
    const text = JSON.stringify(copy[locale]);
    for (const key of ["pageTitle", "boardLabel", "hints"]) assert.ok(copy[locale][key], locale + " " + key);
    assert.doesNotMatch(text, /\bdemo\b|\bsample\b|示例|演示/i);
  }
});

test("the page asks the server for the prize before the ball moves", () => {
  const request = component.indexOf("/api/cny/lucky-draw/draw");
  const plan = component.indexOf("planPinballRun(");
  assert.ok(request > 0 && plan > request);
});
