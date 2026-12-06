import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  DRAW_BEAT_SECONDS,
  canStartDemoDraw,
  bagsTouch,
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

test("the organic seeded pile keeps its size, depth and split while avoiding adjacent colour repeats", () => {
  const first = createBagLayout();
  const second = createBagLayout();
  assert.deepEqual(first, second);
  assert.equal(first.filter((bag) => bag.grabbable).length, 24);
  assert.equal(first.filter((bag) => !bag.grabbable).length, 16);
  assert.equal(first.length, 40);
  assert.ok(first.some((bag) => !bag.grabbable));
  assert.deepEqual(new Set(first.filter((bag) => bag.grabbable).map((bag) => bag.color)), new Set(["red", "gold", "pink", "orange", "jade"]));
  assert.ok(first.every((bag) => bag.phone.scale >= 0.55 && bag.phone.scale <= 1.3));
  assert.ok(first.every((bag) => bag.phone.tilt >= -18 && bag.phone.tilt <= 18));
  assert.ok(first.some((bag) => bag.phone.scale <= 0.62));
  assert.ok(first.some((bag) => bag.phone.scale >= 1.2));
  assert.ok(new Set(first.map((bag) => bag.phone.scale)).size >= 20);
  assert.deepEqual(first.map((bag) => bag.depth), first.map((bag) => bag.depth).slice().sort((a, b) => a - b));
  for (const variant of ["phone", "pad"]) {
    for (let left = 0; left < first.length; left += 1) {
      for (let right = left + 1; right < first.length; right += 1) {
        if (bagsTouch(first[left], first[right], variant)) {
          assert.notEqual(first[left].color, first[right].color, `${first[left].id} and ${first[right].id} differ where their visible bodies overlap at ${variant} width`);
        }
      }
    }
  }
  for (const variant of ["phone", "pad"]) {
    const clawHalfWidthPercent = variant === "phone" ? 16 : 8;
    const underRestingClaw = first.filter((bag) => {
      const position = bag[variant];
      const halfWidthPercent = (position.width / position.canvasWidth) * 50;
      return bag.grabbable
        && position.y < 50
        && Math.abs(position.x - 50) <= halfWidthPercent + clawHalfWidthPercent;
    });
    assert.deepEqual(underRestingClaw, [], `${variant} keeps a clear vertical lane below the resting claw`);
  }
});

test("the claw targets a grabbable bag beneath it, with a nearest-bag fallback", () => {
  const layout = createBagLayout();
  for (const variant of ["phone", "pad"]) {
    const target = pickBagUnderClaw(layout, 50, variant);
    assert.ok(target);
    assert.equal(target.grabbable, true);
    assert.equal(pickBagUnderClaw(layout, 0, variant).grabbable, true);
    for (let x = 18; x <= 82; x += 1) {
      const underClaw = pickBagUnderClaw(layout, x, variant);
      const position = underClaw[variant];
      const widthLimit = variant === "pad" ? 0.24 : 0.31;
      const visibleWidthPercent = Math.min(position.width, position.canvasWidth * widthLimit) / position.canvasWidth * 100;
      assert.ok(Math.abs(position.x - x) <= visibleWidthPercent / 2, `${variant} draw position ${x}% has a bag directly beneath the claw`);
    }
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

test("the resting claw is one connected assembly with a carriage, cable, rounded head, red light and jointed prongs", () => {
  assert.match(component, /isDrawing \|\| phase === "ready"/);
  assert.match(component, /className=\{styles\.clawCable\}/);
  assert.match(component, /className=\{styles\.clawSuspension\}/);
  assert.match(component, /viewBox="0 0 120 148"/);
  assert.match(component, /<g className=\{styles\.clawArmBack\}>/);
  assert.match(component, /<g className=\{styles\.clawArmRight\}>/);
  assert.match(component, /<g className=\{styles\.clawArmLeft\}>/);
  assert.match(component, /fill="#a51f17"/);
  assert.ok(component.indexOf("styles.clawCarriage") < component.indexOf("styles.clawSuspension"));
  assert.ok(component.indexOf("styles.clawCable") < component.indexOf("styles.clawHeadAssembly"));
  assert.match(styles, /\.clawCable\s*\{[^}]*z-index:\s*2/s);
  assert.match(styles, /\.clawHeadAssembly\s*\{[^}]*top:\s*28px/s);
  assert.match(styles, /\.clawSuspension\s*\{[^}]*transform-origin:\s*50% 0/s);
  assert.match(styles, /\.clawCable\s*\{[^}]*top:\s*12px[^}]*height:\s*360px/s);
  assert.match(styles, /translateX\(-50%\) scaleY\(var\(--cable-scale/);
  assert.match(component, /Math\.min\(1, \(clawY \+ 26\) \/ 360\)/);
  assert.match(styles, /\.clawIdle \.clawSuspension\s*\{[^}]*animation:\s*idleClawSway/);
  assert.match(styles, /\.clawSettling \.clawSuspension\s*\{[^}]*animation:\s*clawStopSway/);
  assert.match(styles, /\.clawRig\s*\{[^}]*z-index:\s*40/s);
  assert.match(styles, /\.pileBag\s*\{[^}]*z-index:\s*var\(--bag-depth/s);
  assert.match(styles, /\.pileArea\s*\{[^}]*z-index:\s*5/s);
  assert.match(styles, /\.clawDescending \.clawContactShadow\s*\{[^}]*opacity:/s);
});

test("the opening suspense and burst use the configured 4-second reveal timing", () => {
  assert.deepEqual(settings.timing, {
    openingSuspenseMs: 4000,
    revealBurstMs: 900,
    resultAfterOpeningMs: 5000,
  });
  assert.ok(settings.timing.resultAfterOpeningMs >= settings.timing.openingSuspenseMs + settings.timing.revealBurstMs);
  assert.match(component, /styles\.suspenseGlow/);
  assert.match(component, /styles\.suspenseRays/);
  assert.match(component, /drawSettings\.timing\.resultAfterOpeningMs/);
  assert.match(component, /--opening-suspense-duration/);
  assert.match(styles, /animation:\s*suspenseGlowPulse var\(--opening-suspense-duration/);
  assert.match(styles, /animation:\s*suspenseRaysTurn var\(--opening-suspense-duration/);
  assert.match(styles, /rotate\(220deg\)/);
  assert.match(styles, /animation:\s*revealBurstExpand var\(--reveal-burst-duration[^;]*var\(--opening-suspense-duration/);
  assert.match(styles, /calc\(var\(--opening-suspense-duration[^;]*--particle-delay/);
  assert.doesNotMatch(styles, /5\.9s/);
  for (const name of ["suspenseGlowPulse", "suspenseRaysTurn"]) {
    const keyframes = styles.match(new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
    assert.ok(keyframes);
    assert.doesNotMatch(keyframes, /filter|box-shadow|mix-blend-mode|text-shadow/);
  }
});

test("the claw carry uses the existing soft tick at pickup and handoff", () => {
  assert.match(component, /setPhase\("carrying"\);\s*playMovementTick\(\);/);
  assert.match(component, /setClawX\(0\.5\);[\s\S]{0,120}playMovementTick\(\);/);
  assert.match(assets, /movementTick:\s*"\/cny\/lucky-draw\/claw\/joystick-tick\.mp3"/);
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

test("the festive console has one draw action and no joystick, mascot or side seal", () => {
  assert.match(component, /className=\{styles\.drawConsole\}/);
  assert.equal((component.match(/styles\.drawButton(?=,)/g) ?? []).length, 1);
  assert.doesNotMatch(component, /role="slider"|joystickPad|joystickLabel|goatMascot|goodLuckSeal|sealLines/);
  assert.match(styles, /\.drawConsole::before[\s\S]*\.drawConsole::after/);
  assert.doesNotMatch(styles, /\.controlConsole|\.joystickPad|\.goatMascot|\.goodLuckSeal/);
  for (const locale of ["en", "zh", "ms"]) {
    assert.doesNotMatch(settings.copy[locale].hints.ready, /joystick|摇杆|kayu bedik/i);
    assert.doesNotMatch(settings.copy[locale].howToPlay[1].text, /joystick|摇杆|kayu bedik/i);
  }
});
