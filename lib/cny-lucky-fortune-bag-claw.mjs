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
const COLORS = ["red", "gold", "pink", "orange", "jade"];

const phoneBagSpec = [
  [60, 215, 128, 2, -8], [190, 200, 150, 1, 5], [330, 215, 135, 3, 10],
  [118, 320, 124, 4, -6], [262, 325, 140, 0, 7],
  [48, 410, 172, 0, -10], [200, 420, 186, 3, 4], [340, 412, 172, 2, 9],
  [112, 505, 160, 1, -5], [286, 510, 164, 4, 6],
  [92, 565, 246, 2, -7], [300, 578, 250, 0, 8], [200, 645, 214, 1, 3],
  [196, 515, 92, 3, 0], [352, 468, 86, 1, 12], [30, 488, 84, 4, -12],
];

const phoneFillerSpec = [
  [25, 280, 56, 3], [365, 300, 48, 1], [22, 360, 54, 4], [370, 380, 52, 2],
  [25, 555, 58, 1], [365, 560, 54, 0], [140, 610, 52, 4], [250, 600, 54, 3],
  [58, 665, 48, 2], [345, 650, 52, 1],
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

function phonePosition(x, y, height, tilt) {
  const visibleTop = Math.max(1, Math.min(99, ((y - 155) / 535) * 100));
  return {
    x: (x / PHONE_WIDTH) * 100,
    y: visibleTop,
    width: height * 0.54 * 0.905,
    height: height * 0.54,
    canvasWidth: PHONE_WIDTH,
    canvasHeight: PHONE_HEIGHT,
    tilt,
  };
}

function createPadPositions() {
  const random = createSeededRandom(20270208);
  const positions = [];
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const jitterX = (random() - 0.5) * 7;
      const jitterY = (random() - 0.5) * 8;
      const height = 136 + random() * 28 + (row === 3 ? 32 : 0);
      positions.push({
        x: Math.max(10, Math.min(90, 12.5 + column * 25 + jitterX)),
        y: Math.max(5, Math.min(96, 13 + row * 24 + jitterY)),
        width: height * 0.54 * 0.905,
        height: height * 0.54,
        canvasWidth: PAD_WIDTH,
        canvasHeight: PAD_HEIGHT,
        tilt: Math.round((random() - 0.5) * 20),
      });
    }
  }
  return positions;
}

function createPadFillerPositions() {
  const random = createSeededRandom(20270209);
  const positions = [];
  for (let index = 0; index < 10; index += 1) {
    const row = Math.floor(index / 5);
    const column = index % 5;
    const height = 44 + random() * 16;
    positions.push({
      x: Math.max(4, Math.min(96, 8 + column * 21 + (random() - 0.5) * 7)),
      y: 14 + row * 69 + random() * 15,
      width: height * 0.54 * 0.905,
      height: height * 0.54,
      canvasWidth: PAD_WIDTH,
      canvasHeight: PAD_HEIGHT,
      tilt: Math.round((random() - 0.5) * 28),
    });
  }
  return positions;
}

export function createBagLayout() {
  const padPositions = createPadPositions();
  const padFillers = createPadFillerPositions();
  const grabbable = phoneBagSpec.map((spec, index) => {
    const phone = phonePosition(spec[0], spec[1], spec[2], spec[4]);
    const pad = padPositions[index];
    return {
      id: "bag-" + String(index + 1).padStart(2, "0"),
      color: COLORS[spec[3]],
      grabbable: true,
      depth: Math.round(20 + phone.y + (phone.y > 70 ? 80 : 0)),
      phone,
      pad: { ...pad, tilt: phone.tilt },
    };
  });

  const fillers = phoneFillerSpec.map((spec, index) => ({
    id: "filler-" + String(index + 1).padStart(2, "0"),
    color: COLORS[spec[3]],
    grabbable: false,
    depth: 1 + (index % 3),
    phone: phonePosition(spec[0], spec[1], spec[2], (index % 2 ? 1 : -1) * 7),
    pad: padFillers[index],
  }));

  return grabbable.concat(fillers).sort((left, right) => left.depth - right.depth);
}

export function pickBagUnderClaw(layout, clawXPercent, layoutName) {
  const variant = layoutName === "pad" ? "pad" : "phone";
  const grabbable = layout.filter((bag) => bag.grabbable);
  if (grabbable.length === 0) return null;
  const x = Math.max(0, Math.min(100, Number(clawXPercent) || 0));
  const under = grabbable.filter((bag) => {
    const position = bag[variant];
    const widthPercent = (position.width / position.canvasWidth) * 100;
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
