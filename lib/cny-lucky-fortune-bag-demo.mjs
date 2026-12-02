import settings from "../config/cny-lucky-fortune-bag.json" with { type: "json" };

export const demoStates = Object.freeze(["ready", "result", "used", "expired", "invalid"]);

export function resolveDemoMode(queryValue, environment) {
  if (environment === "production" && settings.feature.productionEnabled !== true) {
    return { isDemo: false, state: "invalid" };
  }

  if (typeof queryValue === "string" && demoStates.includes(queryValue)) {
    return { isDemo: true, state: queryValue };
  }

  return { isDemo: false, state: "invalid" };
}

export function buildHighlightPlan(randomSource = Math.random) {
  const bagIndices = Array.from({ length: 50 }, (_, index) => index);

  for (let index = bagIndices.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(randomSource() * (index + 1));
    [bagIndices[index], bagIndices[swapIndex]] = [bagIndices[swapIndex], bagIndices[index]];
  }

  const highlightCount = 25;
  return bagIndices.slice(0, highlightCount).map((bagIndex, index) => {
    const progress = index / (highlightCount - 1);
    return {
      bagIndex,
      delayMs: Math.round(50 + 250 * progress ** 2),
    };
  });
}

// Demo-only boundary. Replace this module with the server result API for a real campaign;
// this fixed sample must never be used to decide a Production prize.
export function getDrawResult(_demoToken) {
  return {
    nameKey: settings.demoResult.nameKey,
    typeKey: settings.demoResult.typeKey,
    referenceCode: settings.demoResult.referenceCode,
    validityKey: settings.demoResult.validityKey,
    isDemo: true,
  };
}
