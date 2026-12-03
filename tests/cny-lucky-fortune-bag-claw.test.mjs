import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DRAW_BEAT_SECONDS,
  canStartDemoDraw,
  createBagLayout,
  isClawDemoEnabled,
  parseDemoState,
  pickBagUnderClaw,
} from "../lib/cny-lucky-fortune-bag-claw.mjs";

const settings = JSON.parse(readFileSync("config/cny-lucky-fortune-bag-claw.json", "utf8"));
const page = readFileSync("app/cny/lucky-draw/page.tsx", "utf8");
const api = readFileSync("app/api/cny/lucky-draw/draw/route.ts", "utf8");
const drawStub = readFileSync("lib/cny-lucky-fortune-bag-claw.server.ts", "utf8");
const nextConfig = readFileSync("next.config.ts", "utf8");
const sitemap = readFileSync("app/sitemap.ts", "utf8");
const navigation = readFileSync("config/navigation.ts", "utf8");
const assets = readFileSync("config/cny-lucky-fortune-bag-claw-assets.ts", "utf8");
const component = readFileSync("components/cny/FortuneBagClawDraw.tsx", "utf8");

test("the claw draw feature is enabled for Preview and disabled by default in Production", () => {
  assert.equal(settings.featureFlag.productionEnabled, false);
  assert.equal(isClawDemoEnabled("production", settings.featureFlag), false);
  assert.equal(isClawDemoEnabled("preview", settings.featureFlag), true);
  assert.equal(isClawDemoEnabled("development", settings.featureFlag), true);
  assert.equal(isClawDemoEnabled(undefined, settings.featureFlag), false);
});

test("the page is unlisted, noindex, nofollow, and referrer-safe", () => {
  assert.match(page, /index:\s*false/);
  assert.match(page, /follow:\s*false/);
  assert.match(page, /referrer:\s*"no-referrer"/);
  assert.match(nextConfig, /source:\s*"\/cny\/lucky-draw"/);
  assert.match(nextConfig, /Referrer-Policy", value: "no-referrer"/);
  assert.doesNotMatch(sitemap, /cny\/lucky-draw/);
  assert.doesNotMatch(navigation, /cny\/lucky-draw/);
});

test("a missing demo query is invalid and demo states are explicit", () => {
  const firstSampleId = settings.sampleResults[0].id;
  assert.deepEqual(parseDemoState(undefined, undefined, [firstSampleId]), {
    state: "invalid",
    demoMode: false,
    prizeId: null,
  });
  assert.equal(parseDemoState("ready", undefined).state, "ready");
  assert.equal(parseDemoState("expired", undefined).state, "expired");
  assert.equal(parseDemoState("not-a-state", undefined).state, "invalid");
  assert.equal(parseDemoState("result", firstSampleId, [firstSampleId]).prizeId, firstSampleId);
  assert.equal(parseDemoState("result", "unexpected", [firstSampleId]).prizeId, null);
});

test("the draw is one-shot in the client flow and the server stub returns a configured fake result", () => {
  assert.equal(canStartDemoDraw("ready", false), true);
  assert.equal(canStartDemoDraw("ready", true), false);
  assert.equal(canStartDemoDraw("used", false), false);
  assert.match(api, /getDrawResult\(\)/);
  assert.match(drawStub, /demo:\s*true/);
  assert.match(drawStub, /sampleResults\[0\]/);
  assert.match(drawStub, /Preview-only stub/);
  assert.doesNotMatch(drawStub, /DATABASE|D1|KV|localStorage|sessionStorage|neon\(/i);
});

test("the phone layout is hand placed and the iPad pile is deterministic with 16 grabbable bags", () => {
  const first = createBagLayout();
  const second = createBagLayout();
  assert.deepEqual(first, second);
  assert.equal(first.filter((bag) => bag.grabbable).length, 16);
  assert.ok(first.some((bag) => !bag.grabbable));
  assert.deepEqual(new Set(first.filter((bag) => bag.grabbable).map((bag) => bag.color)), new Set(["red", "gold", "pink", "orange", "jade"]));
});

test("the claw targets a grabbable bag beneath it, with a nearest-bag fallback", () => {
  const layout = createBagLayout();
  for (const variant of ["phone", "pad"]) {
    const target = pickBagUnderClaw(layout, 50, variant);
    assert.ok(target);
    assert.equal(target.grabbable, true);
    assert.equal(pickBagUnderClaw(layout, 0, variant).grabbable, true);
  }
});

test("the fake draw endpoint returns only a configured sample and has no storage integration", () => {
  assert.ok(settings.sampleResults.length > 0);
  assert.ok(settings.sampleResults.every((result) => result.id.startsWith("sample-")));
  assert.ok(settings.sampleResults.every((result) => result.categoryId));
  assert.doesNotMatch(api, /DATABASE|D1|KV|localStorage|sessionStorage|neon\(/i);
  assert.doesNotMatch(JSON.stringify(settings), /quantity|stock|odds/i);
  assert.match(component, /replaceDemoUrl\("used"\)/);
  assert.match(component, /canStartDemoDraw\(phase, drawStarted\.current\)/);
  assert.match(component, /copy\.howToPlay\.map/);
  assert.match(settings.copy.en.demoNotice, /One-time link for you only/);
  assert.equal(settings.copy.en.howToPlay[0].title, "Show your Early Bird ticket to our team");
  assert.match(readFileSync("lib/cny-lucky-fortune-bag-claw.mjs", "utf8"), /Production must resolve the result from a one-time-token server API/);
});

test("the four prize categories are exactly the approved list in every locale", () => {
  const expected = [
    "Extra service on the day",
    "Same-day offer",
    "Product",
    "And more surprises",
  ];
  for (const locale of ["en", "zh", "ms"]) {
    assert.deepEqual(settings.copy[locale].prizeTypes.map((type) => type.name), expected);
  }
  assert.deepEqual(Object.keys(settings.copy).sort(), ["en", "ms", "zh"]);
  assert.match(settings.translationReviewNote, /Chinese and BM copy needs owner review/);
  assert.equal(settings.copy.en.howToPlay[0].title, "Show your Early Bird ticket to our team");
  assert.equal(settings.campaignName, "羊羊得亿");
  assert.doesNotMatch(component, /羊羊得亿|羊羊得意/);
  assert.deepEqual(settings.sampleResults.map((result) => result.id), [
    "sample-extra-service-on-the-day",
    "sample-same-day-offer",
    "sample-product",
    "sample-more-surprises",
  ]);
});

test("the supplied beat schedule is shared with the animation module", () => {
  assert.deepEqual(DRAW_BEAT_SECONDS, [0.15, 0.85, 1.424, 1.895, 2.281, 2.597, 2.857, 3.069, 3.269, 3.469]);
});

test("the placeholder art is mapped for future asset swaps", () => {
  assert.match(assets, /openBag:\s*\{\s*src:\s*null/);
  assert.match(assets, /ribbonIsBakedIn:\s*true/);
  assert.match(assets, /bag-red\.webp/);
});
