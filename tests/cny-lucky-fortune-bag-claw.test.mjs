import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  DRAW_BEAT_SECONDS,
  canStartDemoDraw,
  createBagLayout,
  findVisibleNeighbours,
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
const luckyCnyPage = readFileSync("app/luckycny/page.tsx", "utf8");
const drawStub = readFileSync("lib/cny-lucky-fortune-bag-claw.server.ts", "utf8");
const nextConfig = readFileSync("next.config.ts", "utf8");
const sitemap = readFileSync("app/sitemap.ts", "utf8");
const navigation = readFileSync("config/navigation.ts", "utf8");
const assets = readFileSync("config/cny-lucky-fortune-bag-claw-assets.ts", "utf8");
const component = readFileSync("components/cny/FortuneBagClawDraw.tsx", "utf8");
const styles = readFileSync("components/cny/FortuneBagClawDraw.module.css", "utf8");

test("the claw draw feature is enabled in Production when configured", () => {
  assert.equal(settings.featureFlag.productionEnabled, true);
  assert.equal(isClawDemoEnabled("production", settings.featureFlag), true);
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
  assert.doesNotMatch(sitemap, /luckycny/);
  assert.doesNotMatch(navigation, /luckycny/);
  assert.match(nextConfig, /source:\s*"\/luckycny"/);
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

test("the organic seeded pile has real size variety, a fuller heap and no same-colour neighbours", () => {
  const first = createBagLayout();
  const second = createBagLayout();
  assert.deepEqual(first, second);
  assert.equal(first.filter((bag) => bag.grabbable).length, 24);
  assert.equal(first.filter((bag) => !bag.grabbable).length, 22);
  assert.equal(first.length, 46);
  assert.deepEqual(new Set(first.map((bag) => bag.color)), new Set(["red", "wine", "gold", "pink", "orange", "jade", "teal"]));
  assert.ok(first.every((bag) => bag.phone.scale >= 0.5 && bag.phone.scale <= 1.6));
  assert.ok(first.every((bag) => bag.phone.tilt >= -16 && bag.phone.tilt <= 16));
  assert.ok(first.some((bag) => bag.phone.scale <= 0.7), "has small bags");
  assert.ok(first.some((bag) => bag.phone.scale >= 1.3), "has large bags");
  assert.ok(new Set(first.map((bag) => bag.phone.scale)).size >= 40, "almost every bag has its own size");
  assert.deepEqual(first.map((bag) => bag.depth), first.map((bag) => bag.depth).slice().sort((a, b) => a - b));
  for (const variant of ["phone", "pad"]) {
    for (const [left, right] of findVisibleNeighbours(first, variant)) {
      assert.notEqual(first[left].color, first[right].color, `${first[left].id} and ${first[right].id} differ where they visibly touch at ${variant} width`);
    }
    const clawHalfWidthPercent = 16;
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
      const widthPercent = (position.width / position.canvasWidth) * 100;
      assert.ok(Math.abs(position.x - x) <= widthPercent / 2, `${variant} draw position ${x}% has a bag directly beneath the claw`);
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
  assert.equal(settings.copy.en.demoNotice, "");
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
  assert.doesNotMatch(assets, /goatMascot|ribbonIsBakedIn/);
  assert.match(assets, /blossom-branch\.webp/);
  assert.equal(existsSync("public/cny/lucky-draw/claw/blossom-branch.webp"), true);
  assert.match(assets, /bag-red\.webp/);
  assert.match(assets, /bag-wine\.webp/);
  assert.match(assets, /bag-teal\.webp/);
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
  for (const layer of ["stageDecor", "suspenseRays", "revealBurst", "revealRing", "blessing", "revealParticle", "stageGreeting", "tapBagHint"]) {
    assert.ok(bagZ > zIndex(layer), `.stageBag must be above .${layer}`);
  }
  assert.ok(zIndex("dialogBackdrop") > zIndex("newYearStage"));
  assert.match(styles, /revealBurstExpand[^{;]*|animation:\s*revealBurstExpand/);
  assert.match(styles, /revealParticleBurst/);
  assert.doesNotMatch(styles, /\.flash\s*\{|@keyframes\s+finalFlash/);
});

test("blessings fill the whole stage in four sizes, some behind and some in front of the bag", () => {
  const positions = Array.from({ length: 12 }, (_, index) => getBlessingPosition(index));
  assert.equal(new Set(positions.map(([x, y]) => `${x},${y}`)).size, 12, "every blessing has its own spot");
  assert.deepEqual(new Set(positions.map(([, , size]) => size)), new Set(["S", "M", "L", "XL"]));
  assert.ok(positions.some(([, , , front]) => front), "some blessings float in front of the bag");
  assert.ok(positions.some(([, , , front]) => !front), "some blessings sit behind the bag");
  // Four characters at each size, as a fraction of stage width (font size in cqw x 4 plus spacing).
  const wordWidth = { S: 4.2, M: 6.4, L: 8.8, XL: 11.6 };
  for (const [x, y, size] of positions) {
    const half = (wordWidth[size] * 4.3) / 2;
    assert.ok(x - half >= 0 && x + half <= 100, `a ${size} blessing at ${x}% stays inside the stage width`);
    assert.ok(y >= 8 && y <= 92);
  }
  assert.deepEqual(positions.slice(0, 12), Array.from({ length: 12 }, (_, i) => getBlessingPosition(i + 12)));
  assert.match(component, /getBlessingPosition\(index\)/);
  assert.match(component, /index \* 0\.26 \+ "s"/);
  assert.match(styles, /animation:\s*blessingRise 0\.9s/);
  assert.match(styles, /\.blessingFront\s*\{[^}]*z-index:\s*12/s);
  assert.match(styles, /\.stageGreeting\s*\{[^}]*text-align:\s*center/s);
  const totalMs = (11 * 0.26 + 1.7) * 1000;
  assert.ok(totalMs <= 5000, "the last blessing finishes before the result appears");
});

test("the Chinese stage greeting is centered with a compact English secondary line in every locale", () => {
  for (const locale of ["en", "zh", "ms"]) {
    assert.equal(settings.copy[locale].stageGreeting, "恭喜中奖");
    assert.ok(settings.copy[locale].stageGreetingSecondary.length > 0);
  }
  assert.match(component, /copy\.stageGreetingSecondary/);
  assert.match(styles, /\.stageGreetingMain\s*\{[^}]*letter-spacing:\s*0\.08em/s);
  assert.match(styles, /\.stageGreetingMain\s*\{[^}]*font-size:\s*clamp\(34px, 13cqw, 76px\)/s);
});

test("the draw shows no 5-4-3-2-1 countdown and the joystick is gone", () => {
  const raw = readFileSync("config/cny-lucky-fortune-bag-claw.json", "utf8");
  assert.doesNotMatch(raw, /五\s*[·、]\s*四|countdownWords|drawCountdown/);
  assert.doesNotMatch(component, /countdown|setCountdown|styles\.beatRing/i);
  assert.doesNotMatch(styles, /\.countdown\b|countdownPop|\.beatRing/);
  assert.doesNotMatch(component, /joystickPad|joystickStick|handlePad|steerValue/);
  assert.doesNotMatch(styles, /joystickPad|joystickStick|joystickBall/);
  assert.doesNotMatch(raw, /joystickLabel|摇杆|joystick/i);
  for (const part of ["festiveBanner", "bannerLantern", "bannerMain", "bannerSub"]) {
    assert.match(component, new RegExp(`styles\\.${part}`));
    assert.match(styles, new RegExp(`\\.${part}\\s*\\{`));
  }
  assert.doesNotMatch(component, /◀|▶/);
});

test("the poster red replaces the dark wine page background and the reveal effects are crisp", () => {
  assert.doesNotMatch(styles, /#4d0e0b|#32100c|#240807|#210605|#5c130f/i);
  assert.match(styles, /\.machineScreen\s*\{[^}]*#a70206/s);
  assert.doesNotMatch(styles, /suspenseGlow|revealGlow/);
  assert.doesNotMatch(component, /suspenseGlow|revealGlow|decorations\.burst/);
  assert.match(styles, /\.revealBurst\s*\{[^}]*repeating-conic-gradient/s);
});

test("the claw is built from the poster's gold parts and its cable always reaches the carriage", () => {
  assert.match(component, /isDrawing \|\| phase === "ready"/);
  for (const part of ["head", "armLeft", "armRight", "prong"]) {
    assert.match(component, new RegExp(`assets\\.claw\\.${part}`));
    assert.match(assets, new RegExp(`${part}:\\s*"/cny/lucky-draw/claw/claw-`));
    assert.equal(existsSync(`public/cny/lucky-draw/claw/claw-${part.replace(/([A-Z])/g, "-$1").toLowerCase()}.webp`), true);
  }
  assert.equal(existsSync("public/cny/lucky-draw/claw/claw-cable.webp"), true);
  assert.doesNotMatch(component, /<svg className=\{styles\.clawHead\}/);
  // Everything that hangs from the carriage is clipped at the carriage and swings from it.
  assert.ok(component.indexOf("styles.clawCarriage") < component.indexOf("styles.clawClip"));
  assert.ok(component.indexOf("styles.clawClip") < component.indexOf("styles.clawSway"));
  assert.ok(component.indexOf("styles.clawSway") < component.indexOf("styles.clawSuspension"));
  assert.ok(component.indexOf("styles.clawCable") < component.indexOf("styles.clawAssembly"));
  assert.match(styles, /\.clawClip\s*\{[^}]*clip-path:\s*inset\(0 -400px -400px -400px\)/s);
  assert.match(styles, /\.clawSway\s*\{[^}]*transform-origin:\s*0 0/s);
  assert.match(styles, /\.clawCable\s*\{[^}]*bottom:\s*calc\(-1 \* \(var\(--claw-head-top\)[^}]*repeat-y/s);
  assert.doesNotMatch(styles, /url\(/, "public assets are referenced from the component, not from the CSS module");
  assert.match(component, /backgroundImage:\s*`url\(\$\{assets\.claw\.cable\}\)`/);
  assert.match(styles, /\.clawIdle \.clawSway\s*\{[^}]*animation:\s*idleClawSway/s);
  assert.match(styles, /\.clawSettling \.clawSway\s*\{[^}]*animation:\s*clawStopSway/s);
  assert.match(styles, /\.clawArmLeft\s*\{[^}]*transform:\s*rotate\(var\(--arm-left/s);
  assert.match(styles, /\.clawArmRight\s*\{[^}]*transform:\s*rotate\(var\(--arm-right/s);
  assert.match(styles, /\.clawClosed\s*\{[^}]*--arm-left:\s*-\d+deg[^}]*--arm-right:\s*\d+deg/s);
  assert.match(styles, /\.clawRig\s*\{[^}]*z-index:\s*40/s);
  assert.match(styles, /\.pileBag\s*\{[^}]*z-index:\s*var\(--bag-depth/s);
  assert.match(styles, /\.pileArea\s*\{[^}]*z-index:\s*5/s);
  // Pile bags scale with the stage, with no width cap, so the size variety in the layout is visible.
  assert.match(styles, /\.pileBag\s*\{[^}]*width:\s*calc\(var\(--phone-width\) \* 100cqw \/ 390\)/s);
  assert.match(styles, /width:\s*calc\(var\(--pad-width\) \* 100cqw \/ 820\)/);
  assert.doesNotMatch(styles, /width:\s*min\(var\(--(phone|pad)-(carry-)?width\)/);
  // No blur, glow or soft focus on the claw or the pile.
  const clawStyles = styles.slice(styles.indexOf(".clawRig {"), styles.indexOf(".newYearStage {"));
  assert.doesNotMatch(clawStyles, /blur|drop-shadow|box-shadow|filter:/);
});

test("the opening suspense and burst use the configured 4-second reveal timing", () => {
  assert.deepEqual(settings.timing, {
    openingSuspenseMs: 4000,
    revealBurstMs: 900,
    resultAfterOpeningMs: 5000,
  });
  assert.ok(settings.timing.resultAfterOpeningMs >= settings.timing.openingSuspenseMs + settings.timing.revealBurstMs);
  assert.match(component, /styles\.suspenseRays/);
  assert.match(component, /drawSettings\.timing\.resultAfterOpeningMs/);
  assert.match(component, /--opening-suspense-duration/);
  assert.match(styles, /animation:\s*suspenseRaysTurn var\(--opening-suspense-duration/);
  assert.match(styles, /rotate\(220deg\)/);
  assert.match(styles, /animation:\s*revealBurstExpand var\(--reveal-burst-duration[^;]*var\(--opening-suspense-duration/);
  assert.match(styles, /calc\(var\(--opening-suspense-duration[^;]*--particle-delay/);
  assert.doesNotMatch(styles, /5\.9s/);
  for (const name of ["suspenseRaysTurn"]) {
    const keyframes = styles.match(new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
    assert.ok(keyframes);
    assert.doesNotMatch(keyframes, /filter|box-shadow|mix-blend-mode|text-shadow/);
  }
});

test("the claw carry uses the existing soft tick at pickup and handoff", () => {
  assert.match(component, /setPhase\("carrying"\);\s*playJoystickTick\(\);/);
  assert.match(component, /setClawX\(0\.5\);[\s\S]{0,120}playJoystickTick\(\);/);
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

test("the console banner carries the campaign name and tag line in every locale", () => {
  for (const locale of ["en", "zh", "ms"]) {
    assert.equal(settings.copy[locale].bannerSub, "福袋满满");
    assert.equal(settings.copy[locale].sealLines, undefined);
  }
  assert.match(component, /drawSettings\.campaignName/);
  assert.match(component, /copy\.bannerSub/);
});

test("the public link /luckycny opens the ready screen, is noindex, ignores URL states in production and has no site entry", () => {
  assert.match(luckyCnyPage, /robots:\s*\{\s*index:\s*false/);
  assert.match(luckyCnyPage, /environment === "production"\s*\?\s*parseDemoState\("ready", undefined, \[\]\)/);
  assert.match(luckyCnyPage, /params\.demo \?\? "ready"/);
  assert.match(page, /if \(environment === "production"\) notFound\(\);/);
});

test("the background music tries to start when the page opens and falls back to the first tap", () => {
  assert.match(component, /void audio\.play\(\)\.then\(\(\) => \{\s*if \(cancelled\)/);
  assert.match(component, /readSoundPreference\(\) === false\) return;/);
  assert.match(component, /function handlePagePointerDown/);
});

test("no customer-facing copy says demo, sample or preview in any locale and the DEMO badge is gone", () => {
  const strings = [];
  const walk = (value) => {
    if (typeof value === "string") strings.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") {
      for (const [key, inner] of Object.entries(value)) if (key !== "id") walk(inner);
    }
  };
  for (const locale of ["en", "zh", "ms"]) walk(settings.copy[locale]);
  for (const text of strings) {
    assert.doesNotMatch(text, /\bdemo\b|\bsample\b|preview|示例|演示/i, text);
  }
  assert.doesNotMatch(component, /styles\.demoBadge/);
});

test("the result goat and the stage bag are served straight from /public", () => {
  assert.match(component, /src=\{assets\.ui\.goat\}[^>]*unoptimized/);
  assert.match(component, /src=\{assets\.openBag\.src \?\? assets\.ui\.stageBag\}[\s\S]{0,300}unoptimized/);
});

test("Draw Now never wraps onto two lines", () => {
  const drawLabel = styles.match(/\.drawLabel \{[^}]*\}/)?.[0] ?? "";
  assert.match(drawLabel, /white-space:\s*nowrap/);
});

test("tablet landscape gets a two-column layout and phone/portrait keep the original one", () => {
  const query = "@media (min-width: 900px) and (min-height: 560px) and (orientation: landscape)";
  assert.ok(styles.includes(query), "landscape media query missing");
  const block = styles.slice(styles.indexOf(query));
  assert.match(block, /grid-template-columns:\s*minmax\(0, 1fr\) clamp\(/);
  assert.match(block, /\.machineStage \{[^}]*grid-row:\s*1 \/ 5/);
  assert.match(block, /\.resultMascot \{[^}]*grid-column:\s*1/);
  // the portrait phone grid is still defined outside the landscape query
  assert.match(styles.slice(0, styles.indexOf(query)), /grid-template-rows: clamp\(92px, 12svh, 136px\) minmax\(0, 1fr\) clamp\(316px, 37svh, 392px\)/);
});
