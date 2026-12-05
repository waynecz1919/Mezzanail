import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  DRAW_BEAT_SECONDS,
  canStartDemoDraw,
  createBagLayout,
  getBackgroundMusicSource,
  getBackgroundMusicTargetVolume,
  getBlessingPosition,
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
const styles = readFileSync("components/cny/FortuneBagClawDraw.module.css", "utf8");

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
  assert.match(settings.translationReviewNote, /中文 and BM copy needs owner review/);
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

test("the reveal layers keep the bag above all stage effects and the result sheet above the stage", () => {
  const zIndex = (className) => {
    const selector = new RegExp(`\\.${className}\\s*\\{([^}]*)\\}`, "g");
    const blocks = Array.from(styles.matchAll(selector), (match) => match[1]);
    const block = blocks.reverse().find((candidate) => /z-index:\s*\d+/.test(candidate));
    assert.ok(block, `missing z-index for .${className}`);
    return Number(block.match(/z-index:\s*(\d+)/)?.[1]);
  };
  const bagZ = zIndex("stageBag");
  for (const layer of ["stageDecor", "suspenseGlow", "suspenseRays", "revealGlow", "revealBurst", "revealRing", "blessing", "revealParticle", "stageGreeting", "tapBagHint"]) {
    assert.ok(bagZ > zIndex(layer), `.stageBag must be above .${layer}`);
  }
  assert.ok(zIndex("dialogBackdrop") > zIndex("newYearStage"));
  assert.match(styles, /revealBurstExpand[^{;]*|animation:\s*revealBurstExpand/);
  assert.match(styles, /revealParticleBurst/);
  assert.doesNotMatch(styles, /\.flash\s*\{|@keyframes\s+finalFlash/);
});

test("blessing positions stay in side lanes between the greeting and hint, away from the centered bag", () => {
  const positions = Array.from({ length: 12 }, (_, index) => getBlessingPosition(index));
  assert.deepEqual(positions.slice(0, 6), [
    [8, 40], [92, 40], [8, 52], [92, 52], [8, 64], [92, 64],
  ]);
  assert.deepEqual(positions.slice(6), positions.slice(0, 6));
  assert.ok(positions.every(([x, y]) => (x === 8 || x === 92) && y >= 40 && y <= 64));
  assert.match(component, /getBlessingPosition\(index\)/);
  assert.match(component, /index \* 0\.42 \+ "s"/);
  assert.match(styles, /animation:\s*blessingRise 1\.3s/);
  assert.match(styles, /\.stageGreeting\s*\{[^}]*text-align:\s*center/s);
});

test("the Chinese stage greeting is centered with a compact English secondary line in every locale", () => {
  for (const locale of ["en", "zh", "ms"]) {
    assert.equal(settings.copy[locale].stageGreeting, "羊年大吉");
    assert.equal(settings.copy[locale].stageGreetingSecondary, "Good fortune in the Year of the Goat");
  }
  assert.match(component, /copy\.stageGreetingSecondary/);
  assert.match(styles, /\.stageGreetingMain\s*\{[^}]*letter-spacing:\s*0\.04em/s);
});

test("the resting claw renders from ready state with a longer cable and a gentle sway", () => {
  assert.match(component, /isDrawing \|\| phase === "ready"/);
  assert.match(component, /phase === "ready" \? 0\.52/);
  assert.match(styles, /\.clawIdle \.clawHead\s*\{[^}]*animation:\s*idleClawSway/);
  assert.match(styles, /\.clawRig\s*\{[^}]*z-index:\s*32/s);
});

test("the opening suspense glow and turning rays build before the existing burst", () => {
  assert.match(component, /styles\.suspenseGlow/);
  assert.match(component, /styles\.suspenseRays/);
  assert.match(styles, /animation:\s*suspenseGlowPulse 5\.9s/);
  assert.match(styles, /animation:\s*suspenseRaysTurn 5\.9s/);
  assert.match(styles, /rotate\(220deg\)/);
  assert.match(styles, /animation:\s*revealBurstExpand 900ms[^;]*5\.9s/);
  for (const name of ["suspenseGlowPulse", "suspenseRaysTurn"]) {
    const keyframes = styles.match(new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
    assert.ok(keyframes);
    assert.doesNotMatch(keyframes, /filter|box-shadow|mix-blend-mode|text-shadow/);
  }
});

test("the claw carry uses the existing soft tick at pickup and handoff", () => {
  assert.match(component, /setPhase\("carrying"\);\s*playJoystickTick\(\);/);
  assert.match(component, /setClawX\(0\.5\);\s*playJoystickTick\(\);/);
  assert.match(assets, /joystickTick:\s*"\/cny\/lucky-draw\/claw\/joystick-tick\.mp3"/);
});

test("the internal BGM uses configurable base, ducked and fade values and waits for a user gesture", () => {
  assert.deepEqual(settings.backgroundMusic, {
    src: "/cny/lucky-draw/claw/bgm-loop-internal.mp3",
    volume: 0.2,
    duckedVolume: 0.1,
    fadeMs: 1000,
    loop: true,
  });
  assert.equal(existsSync(`public${settings.backgroundMusic.src}`), true);
  assert.equal(getBackgroundMusicSource(settings.backgroundMusic), settings.backgroundMusic.src);
  assert.equal(getBackgroundMusicSource({ src: null }), null);
  assert.equal(getBackgroundMusicSource({ src: "  " }), null);
  assert.equal(getBackgroundMusicSource({ src: "/music-placeholder.mp3" }), "/music-placeholder.mp3");
  for (const phase of ["sweeping", "dropping", "carrying", "opening"]) {
    assert.equal(getBackgroundMusicTargetVolume(settings.backgroundMusic, phase), 0.1);
  }
  for (const phase of ["ready", "landed", "result", "used", "expired", "invalid"]) {
    assert.equal(getBackgroundMusicTargetVolume(settings.backgroundMusic, phase), 0.2);
  }
  assert.equal(getBackgroundMusicTargetVolume({ volume: 0.2 }, "opening"), 0.2);
  assert.match(component, /backgroundMusicSource\s*\?\s*\(/);
  assert.match(component, /onPointerDownCapture=\{handlePagePointerDown\}/);
  assert.match(component, /drawSettings\.backgroundMusic\.fadeMs/);
  assert.match(component, /\.play\(\)/);
  assert.doesNotMatch(component, /\bautoPlay\b/);
});

test("the console seal uses 羊年大吉 in every locale", () => {
  for (const locale of ["en", "zh", "ms"]) {
    assert.equal(settings.copy[locale].sealLabel, "羊年大吉");
    assert.deepEqual(settings.copy[locale].sealLines, ["羊年", "大吉"]);
  }
  assert.match(component, /copy\.sealLines\.map/);
});
