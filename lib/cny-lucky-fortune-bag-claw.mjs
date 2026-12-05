export const DEMO_STATES = ["ready", "result", "used", "expired", "invalid"];

export const DRAW_BEAT_SECONDS = [
  0.15, 0.85, 1.424, 1.895, 2.281, 2.597, 2.857, 3.069, 3.269, 3.469,
];

// Two side columns beside the centered bag, between the greeting and hint safe zones.
export const BLESSING_POSITIONS = [
  [8, 40], [92, 40],
  [8, 52], [92, 52],
  [8, 64], [92, 64],
];

export function getBlessingPosition(index) {
  const slot = ((Math.trunc(Number(index) || 0) % BLESSING_POSITIONS.length) + BLESSING_POSITIONS.length)
    % BLESSING_POSITIONS.length;
  return BLESSING_POSITIONS[slot];
}

const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 980;
const PAD_WIDTH = 820;
const PAD_HEIGHT = 1180;
const PHONE_PILE_HEIGHT = Math.round(PHONE_HEIGHT * 0.8);
const PAD_PILE_HEIGHT = Math.round(PAD_HEIGHT * 0.82);
const COLORS = ["red", "gold", "pink", "orange", "jade"];

// Loose staggered tiers make an uneven mound; the first three tiers leave a clear claw lane.
const PILE_TIERS = [
  { y: 17, anchors: [17, 83] },
  { y: 31, anchors: [10, 30, 70, 90] },
  { y: 45, anchors: [8, 29, 50, 71, 92] },
  { y: 59, anchors: [12, 32, 53, 74, 91] },
  { y: 73, anchors: [8, 29, 50, 71, 92] },
  { y: 86, anchors: [17, 50, 83] },
];

const FILLER_TIERS = [
  { y: 24, anchors: [21, 39, 61, 79] },
  { y: 40, anchors: [16, 37, 63, 84] },
  { y: 56, anchors: [18, 41, 59, 82] },
  { y: 72, anchors: [22, 41, 59, 78] },
];

function createSeededRandom(seed) {
  let value = seed >>> 0;
  return function next() {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scaleForTier(tier, random, decorative) {
  if (decorative) return 0.55 + random() * 0.25;
  const ranges = [
    [0.55, 0.7],
    [0.6, 0.76],
    [0.66, 0.84],
    [0.72, 0.92],
    [0.86, 1.08],
    [1.12, 1.3],
  ];
  const [min, max] = ranges[tier];
  return min + random() * (max - min);
}

function createOrganicPositions({ seed, canvasWidth, canvasHeight, baseHeight, decorative }) {
  const random = createSeededRandom(seed);
  const tiers = decorative ? FILLER_TIERS : PILE_TIERS;
  const positions = [];

  tiers.forEach((tier, tierIndex) => {
    const rowStagger = tierIndex % 2 === 0 ? -4 : 4;
    tier.anchors.forEach((anchor) => {
      const scale = decorative
        ? scaleForTier(tierIndex, random, true)
        : scaleForTier(tierIndex, random, false);
      const nominalHeight = baseHeight + (random() - 0.5) * (decorative ? 12 : 16);
      const width = nominalHeight * (194 / 200) * scale;
      const height = width * (200 / 194);
      let x = anchor + rowStagger + (random() - 0.5) * (decorative ? 8 : 10);
      const y = tier.y + (random() - 0.5) * (decorative ? 11 : 13);

      // Keep the full width of the resting claw path clear through the upper tiers.
      if (tierIndex < 3 && Math.abs(x - 50) < 34) {
        x = anchor < 50 ? 16 + random() * 2 : 82 + random() * 2;
      }

      const sideInset = (width / canvasWidth) * 50 + (canvasWidth < 500 ? 5 : 2.5);
      x = Math.max(sideInset, Math.min(100 - sideInset, x));

      positions.push({
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        width: Number(width.toFixed(2)),
        height: Number(height.toFixed(2)),
        canvasWidth,
        canvasHeight,
        tilt: Number(((random() * 36) - 18).toFixed(1)),
        scale: Number(scale.toFixed(3)),
        tier: tierIndex,
      });
    });
  });

  return positions;
}

export function bagsTouch(left, right, variant = "phone") {
  const a = left[variant];
  const b = right[variant];
  const widthLimit = variant === "pad" ? 0.24 : 0.31;
  const leftWidth = Math.min(a.width, a.canvasWidth * widthLimit);
  const rightWidth = Math.min(b.width, b.canvasWidth * widthLimit);
  const xRadius = ((leftWidth + rightWidth) / 2 / a.canvasWidth) * 100;
  const yRadius = ((a.height + b.height) / 2 / a.canvasHeight) * 100;
  if (xRadius === 0 || yRadius === 0) return false;
  const dx = Math.abs(a.x - b.x) / xRadius;
  const dy = Math.abs(a.y - b.y) / yRadius;
  // A small edge margin keeps touching bags on different colours.
  return (dx * dx) + (dy * dy) <= 1.02;
}

function shuffle(values, random) {
  const result = values.slice();
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function assignOrganicColors(bags) {
  const random = createSeededRandom(20270214);
  const neighbors = new Map(bags.map((bag) => [bag.id, []]));
  for (let leftIndex = 0; leftIndex < bags.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < bags.length; rightIndex += 1) {
      const left = bags[leftIndex];
      const right = bags[rightIndex];
      if (bagsTouch(left, right, "phone") || bagsTouch(left, right, "pad")) {
        neighbors.get(left.id).push(right.id);
        neighbors.get(right.id).push(left.id);
      }
    }
  }

  const preferences = new Map(bags.map((bag) => [bag.id, shuffle(COLORS, random)]));
  const assigned = new Map();
  let searchSteps = 0;

  function assignNext() {
    if (assigned.size === bags.length) return true;
    if (++searchSteps > 500_000) return false;

    const next = bags
      .filter((bag) => !assigned.has(bag.id))
      .map((bag) => {
        const neighborColors = new Set(
          neighbors.get(bag.id).map((neighborId) => assigned.get(neighborId)).filter(Boolean),
        );
        return { bag, neighborColors, saturation: neighborColors.size, degree: neighbors.get(bag.id).length };
      })
      .sort((left, right) => right.saturation - left.saturation || right.degree - left.degree)[0];

    const candidates = preferences.get(next.bag.id).filter((color) => !next.neighborColors.has(color));
    for (const color of candidates) {
      assigned.set(next.bag.id, color);
      if (assignNext()) return true;
      assigned.delete(next.bag.id);
    }
    return false;
  }

  if (!assignNext()) throw new Error("The seeded fortune bag pile could not be colored without adjacent repeats.");
  return bags.map((bag) => ({ ...bag, color: assigned.get(bag.id) }));
}

export function createBagLayout() {
  const phoneBags = createOrganicPositions({
    seed: 20270212,
    canvasWidth: PHONE_WIDTH,
    canvasHeight: PHONE_PILE_HEIGHT,
    baseHeight: 112,
    decorative: false,
  });
  const padBags = createOrganicPositions({
    seed: 20270212,
    canvasWidth: PAD_WIDTH,
    canvasHeight: PAD_PILE_HEIGHT,
    baseHeight: 176,
    decorative: false,
  });
  const phoneFillers = createOrganicPositions({
    seed: 20270213,
    canvasWidth: PHONE_WIDTH,
    canvasHeight: PHONE_PILE_HEIGHT,
    baseHeight: 104,
    decorative: true,
  });
  const padFillers = createOrganicPositions({
    seed: 20270213,
    canvasWidth: PAD_WIDTH,
    canvasHeight: PAD_PILE_HEIGHT,
    baseHeight: 156,
    decorative: true,
  });

  const grabbable = phoneBags.map((phone, index) => ({
    id: "bag-" + String(index + 1).padStart(2, "0"),
    grabbable: true,
    phone,
    pad: padBags[index],
  }));
  const fillers = phoneFillers.map((phone, index) => ({
    id: "filler-" + String(index + 1).padStart(2, "0"),
    grabbable: false,
    phone,
    pad: padFillers[index],
  }));

  return assignOrganicColors(grabbable.concat(fillers))
    .map((bag) => ({
      ...bag,
      depth: Math.round(bag.phone.y * 100 + bag.phone.scale * 80 + (bag.grabbable ? 200 : 0)),
    }))
    .sort((left, right) => left.depth - right.depth);
}

export function pickBagUnderClaw(layout, clawXPercent, layoutName) {
  const variant = layoutName === "pad" ? "pad" : "phone";
  const grabbable = layout.filter((bag) => bag.grabbable);
  if (grabbable.length === 0) return null;
  const x = Math.max(0, Math.min(100, Number(clawXPercent) || 0));
  const under = grabbable.filter((bag) => {
    const position = bag[variant];
    const widthLimit = variant === "pad" ? 0.24 : 0.31;
    const visibleWidth = Math.min(position.width, position.canvasWidth * widthLimit);
    const widthPercent = (visibleWidth / position.canvasWidth) * 100;
    return Math.abs(position.x - x) <= widthPercent / 2;
  });
  const candidates = under.length > 0
    ? under
    : grabbable.slice().sort((left, right) =>
      Math.abs(left[variant].x - x) - Math.abs(right[variant].x - x));
  return candidates.slice().sort((left, right) => {
    const a = left[variant];
    const b = right[variant];
    const aTop = a.y - (a.height / a.canvasHeight) * 50;
    const bTop = b.y - (b.height / b.canvasHeight) * 50;
    return aTop - bTop || right.depth - left.depth;
  })[0];
}

export function isClawDemoEnabled(environment, featureFlag) {
  if (environment === "preview") return featureFlag.previewEnabled === true;
  if (environment === "development") return featureFlag.developmentEnabled === true;
  return featureFlag.productionEnabled === true && environment === "production";
}

export function canStartDemoDraw(phase, alreadyStarted) {
  return phase === "ready" && alreadyStarted !== true;
}

export function getBackgroundMusicSource(backgroundMusic) {
  const source = backgroundMusic?.src;
  return typeof source === "string" && source.trim() ? source : null;
}

const BGM_DUCKED_PHASES = new Set(["sweeping", "dropping", "carrying", "opening"]);

export function getBackgroundMusicTargetVolume(backgroundMusic, phase) {
  const baseVolume = backgroundMusic?.volume ?? 0;
  return BGM_DUCKED_PHASES.has(phase)
    ? (backgroundMusic?.duckedVolume ?? baseVolume)
    : baseVolume;
}

export function parseDemoState(demoValue, prizeValue, allowedPrizeIds = []) {
  const demo = Array.isArray(demoValue) ? demoValue[0] : demoValue;
  const requestedPrize = Array.isArray(prizeValue) ? prizeValue[0] : prizeValue;
  if (typeof demo !== "string" || !DEMO_STATES.includes(demo)) {
    return { state: "invalid", demoMode: typeof demo === "string", prizeId: null };
  }
  const prizeId = allowedPrizeIds.includes(requestedPrize) ? requestedPrize : null;
  return { state: demo, demoMode: true, prizeId };
}

export function buildDemoUrl(state, prizeId) {
  const query = new URLSearchParams({ demo: state });
  // Demo-only URL convenience. Production must resolve the result from a one-time-token server API;
  // never put a prize in the URL, and a reload after a completed draw must show only "used".
  if ((state === "result" || state === "used") && prizeId) {
    query.set("prize", prizeId);
  }
  return "?"+query.toString();
}
