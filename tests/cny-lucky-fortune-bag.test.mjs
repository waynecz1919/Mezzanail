import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import settings from "../config/cny-lucky-fortune-bag.json" with { type: "json" };
import { buildHighlightPlan, getDrawResult, resolveDemoMode } from "../lib/cny-lucky-fortune-bag-demo.mjs";

const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("CNY Lucky Fortune Bag route and Production flag stay disabled by default", () => {
  assert.equal(settings.route, "/cny/lucky-draw");
  assert.equal(settings.feature.productionEnabled, false);
  const route = source("../app/cny/lucky-draw/page.tsx");
  const sitemap = source("../app/sitemap.ts");
  assert.match(route, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false/);
  assert.match(route, /environment === "production" && !productionEnabled\) notFound\(\)/);
  assert.doesNotMatch(sitemap, /\/cny\/lucky-draw/);
});

test("demo query selects only the requested Preview state and Production remains disabled", () => {
  for (const state of ["ready", "result", "used", "expired", "invalid"]) {
    assert.deepEqual(resolveDemoMode(state, "preview"), { isDemo: true, state });
  }
  assert.deepEqual(resolveDemoMode(undefined, "preview"), { isDemo: false, state: "invalid" });
  assert.deepEqual(resolveDemoMode("ready", "production"), { isDemo: false, state: "invalid" });
  assert.deepEqual(resolveDemoMode("unknown", "preview"), { isDemo: false, state: "invalid" });
});

test("draw animation visits 25 unique bags over about three to four seconds", () => {
  let seed = 0;
  const plan = buildHighlightPlan(() => ((seed = (seed + 0.61803398875) % 1)));
  assert.equal(plan.length, 25);
  assert.equal(new Set(plan.map(({ bagIndex }) => bagIndex)).size, 25);
  assert.ok(plan.every(({ bagIndex }) => bagIndex >= 0 && bagIndex < 50));
  assert.ok(plan.every(({ delayMs }, index) => index === 0 || delayMs >= plan[index - 1].delayMs));
  const duration = plan.reduce((total, { delayMs }) => total + delayMs, 0);
  assert.ok(duration >= 3000 && duration <= 4000, `duration was ${duration}ms`);
});

test("the independent prize-result interface always returns an explicitly fake configured sample", () => {
  const first = getDrawResult("demo-token-a");
  const second = getDrawResult("demo-token-b");
  assert.deepEqual(first, second);
  assert.equal(first.isDemo, true);
  assert.equal(first.referenceCode, settings.demoResult.referenceCode);
  assert.match(settings.copy.en[first.nameKey], /sample/i);
  assert.match(settings.copy.en[first.typeKey], /demo/i);
});

test("page source contains no persistence, backend, balance, QR, or token issuance path", () => {
  const page = source("../components/cny/FortuneBagDraw.tsx");
  const route = source("../app/cny/lucky-draw/page.tsx");
  assert.doesNotMatch(`${page}\n${route}`, /localStorage|sessionStorage|indexedDB|fetch\s*\(|\/api\/|database|credit center|member balance|qrcode|one.time.token/i);
  assert.match(page, /history\.replaceState/);
  assert.match(page, /query\.set\("demo", "used"\)/);
});

test("copy keeps unconfirmed entitlement and rule placeholders and has all three locales", () => {
  for (const locale of ["en", "zh", "ms"]) {
    assert.equal(settings.copy[locale].steps[0].text, "[entitlement rule — to be confirmed]");
    assert.ok(settings.copy[locale].rules.length >= 4);
    assert.ok(settings.campaignNamePlaceholder[locale].includes("[") && settings.campaignNamePlaceholder[locale].includes("]"));
    assert.equal(settings.copy[locale].prizeTypes.length, 4);
  }
  assert.doesNotMatch(JSON.stringify(settings), /Spend RM100|羊羊得亿|羊羊得意/);
  assert.match(settings.translationReviewNote, /machine-written/i);
});

test("the new route remains unlinked and the interaction shows 50 shared bag images", () => {
  const component = source("../components/cny/FortuneBagDraw.tsx");
  const pageFiles = ["../components/official-site.tsx", "../config/navigation.ts", "../app/sitemap.ts"]
    .map(source)
    .join("\n");
  assert.doesNotMatch(pageFiles, /\/cny\/lucky-draw/);
  assert.match(component, /Array\.from\(\{ length: 50 \}/);
  assert.match(component, /settings\.assets\.bag\.src/);
});
