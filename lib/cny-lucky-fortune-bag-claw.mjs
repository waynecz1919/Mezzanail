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
  // The first row stays to the sides so the resting claw has a clear center lane.
  [42, 260, 118, 2, -7], [348, 260, 126, 4, 8],
  [32, 325, 136, 0, -10], [122, 325, 146, 1, 6], [270, 325, 140, 3, -6], [358, 325, 138, 4, 9],
  [28, 390, 170, 2, -10], [98, 390, 178, 4, 7], [195, 390, 184, 0, -3], [288, 390, 174, 3, 9], [360, 390, 176, 1, -10],
  [36, 455, 184, 1, -9], [112, 455, 192, 3, 5], [195, 455, 190, 4, 0], [278, 455, 188, 2, -6], [352, 455, 190, 0, 9],
  [38, 520, 206, 4, -8], [112, 520, 214, 0, 6], [195, 520, 220, 2, -2], [278, 520, 212, 1, -8], [352, 520, 210, 3, 9],
  [86, 585, 218, 3, -7], [195, 585, 238, 0, 2], [304, 585, 222, 4, 7],
];

const phoneFillerSpec = [
  [88, 282, 74, 3], [300, 285, 68, 1],
  [72, 350, 78, 4], [320, 350, 72, 2],
  [58, 420, 82, 0], [145, 420, 76, 3], [245, 420, 76, 1], [334, 420, 82, 4],
  [66, 488, 86, 2], [155, 488, 78, 4], [235, 488, 80, 0], [324, 488, 84, 3],
  [70, 552, 78, 1], [150, 552, 82, 3], [240, 552, 84, 2], [320, 552, 80, 0],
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
  for (let row = 0; row < 5; row += 1) {
    const columns = row === 0 ? [8, 30, 70, 92] : [8, 29, 50, 71, 92];
    for (const column of columns) {
      const jitterX = (random() - 0.5) * 7;
      const jitterY = (random() - 0.5) * 8;
      const height = 190 + random() * 22 + (row === 4 ? 16 : 0);
      positions.push({
        x: Math.max(6, Math.min(94, column + jitterX)),
        y: Math.max(6, Math.min(94, 15 + row * 17.5 + jitterY)),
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
  for (let index = 0; index < 16; index += 1) {
    const row = Math.floor(index / 4);
    const column = index % 4;
    const height = 70 + random() * 18;
    positions.push({
      x: [17, 41, 59, 83][column] + (random() - 0.5) * 4,
      y: 23 + row * 19 + random() * 7,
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
