export const DEMO_STATES = ["ready", "result", "used", "expired", "invalid"];

export const DRAW_BEAT_SECONDS = [
  0.15, 0.85, 1.424, 1.895, 2.281, 2.597, 2.857, 3.069, 3.269, 3.469,
];

// Blessings fill the whole stage in four sizes; some sit behind the bag and some in front.
// Entries are [x%, y%, size, inFront]. Slots keep clear of the 羊年大吉 greeting (top) and the status line (about 79%).
export const BLESSING_POSITIONS = [
  [68, 70, "XL", true], [26, 64, "M", true],
  [80, 37, "S", false], [31, 47, "XL", true],
  [22, 37, "M", false], [76, 53, "L", true],
  [14, 74, "S", false], [14, 83, "S", false],
  [87, 83, "S", true], [86, 44, "S", false],
  [79, 60, "M", true], [13, 57, "S", true],
];

export function getBlessingPosition(index) {
  const slot = ((Math.trunc(Number(index) || 0) % BLESSING_POSITIONS.length) + BLESSING_POSITIONS.length)
    % BLESSING_POSITIONS.length;
  return BLESSING_POSITIONS[slot];
}

const COLORS = ["red", "wine", "gold", "pink", "orange", "jade", "teal"];

// The pile is drawn in "stage widths": x is a percentage of the stage width, y is a percentage
// of the pile height and bag widths are real pixels measured against canvasWidth, so a bag is
// always width / canvasWidth of the stage width. Phone and pad get their own packing because
// their pile areas have different proportions.
const VARIANT_SETTINGS = {
  phone: { canvasWidth: 390, aspect: 1.12 },
  pad: { canvasWidth: 820, aspect: 1.29 },
};
const BAG_HEIGHT_RATIO = 200 / 194;
const BAG_SEED = 3;


// Sizes are percentages of the stage width. A few large bags sit in front, many small ones
// sit behind and on top, so the pile reads as a heap rather than as rows of equal bags.
const BAG_SIZE_CLASSES = [
  { name: "large", count: 6, min: 31, max: 37, grabbable: true },
  { name: "medium", count: 18, min: 22, max: 29, grabbable: true },
  { name: "small", count: 22, min: 13, max: 19.5, grabbable: false },
];
const OVERLAP_FACTOR = 0.6;
const CLAW_LANE_HALF_WIDTH = 16;
const CLAW_LANE_MIN_Y = 50;
const SIDE_PEAK_Y = 17;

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

function collides(a, b) {
  const dx = a.x - b.x;
  const dy = a.cy - b.cy;
  const rx = ((a.w + b.w) / 2) * OVERLAP_FACTOR;
  const ry = ((a.h + b.h) / 2) * OVERLAP_FACTOR;
  return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) < 1;
}

// Highest point (as a percentage of the pile height) a bag centre may reach at horizontal position x.
// The lane under the resting claw stays low and clear, then the heap rises smoothly towards both sides.
function highestCentre(x, width) {
  const distance = Math.abs(x - 50);
  const laneEdge = width / 2 + CLAW_LANE_HALF_WIDTH;
  if (distance <= laneEdge) return CLAW_LANE_MIN_Y;
  const t = Math.min(1, (distance - laneEdge) / Math.max(1, 50 - laneEdge));
  const smooth = t * t * (3 - 2 * t);
  return CLAW_LANE_MIN_Y - (CLAW_LANE_MIN_Y - SIDE_PEAK_Y) * smooth;
}

// Drops bags one at a time (large first, small last) and keeps the candidate that settles
// lowest, which packs the floor first and then builds an uneven heap upwards. Bags that would
// poke above the heap outline are pushed down into the pile instead, so the pile stays dense.
function packPile(variant, seed) {
  const { aspect } = VARIANT_SETTINGS[variant];
  const random = createSeededRandom(seed);
  const stageHeight = 100 / aspect;
  const placed = [];
  let index = 0;

  for (const sizeClass of BAG_SIZE_CLASSES) {
    for (let count = 0; count < sizeClass.count; count += 1) {
      const w = sizeClass.min + random() * (sizeClass.max - sizeClass.min);
      const h = w * BAG_HEIGHT_RATIO;
      const floorY = stageHeight - h * 0.34;
      let best = null;

      for (let attempt = 0; attempt < 16; attempt += 1) {
        const x = w * 0.36 + random() * (100 - w * 0.72);
        let cy = -h;
        const candidate = { x, cy, w, h };
        while (cy < floorY) {
          candidate.cy = cy + 0.5;
          if (placed.some((other) => collides(candidate, other))) break;
          cy += 0.5;
        }
        candidate.cy = Math.min(cy, floorY);
        const limit = (highestCentre(x, w) / 100) * stageHeight;
        let score = candidate.cy + random() * 3.2;
        if (candidate.cy < limit) {
          candidate.cy = limit + random() * 2;
          score = candidate.cy - 100;
        }
        if (!best || score > best.score) best = { ...candidate, score };
      }

      placed.push({
        id: index,
        x: best.x,
        cy: best.cy,
        w,
        h,
        tilt: (random() * 32) - 16,
        sizeClass: sizeClass.name,
        grabbable: sizeClass.grabbable,
      });
      index += 1;
    }
  }

  return placed.map((bag) => ({
    ...bag,
    yPercent: (bag.cy / stageHeight) * 100,
  }));
}

function toPosition(bag, variant) {
  const { canvasWidth, aspect } = VARIANT_SETTINGS[variant];
  const canvasHeight = canvasWidth / aspect;
  const width = (bag.w / 100) * canvasWidth;
  return {
    x: Number(bag.x.toFixed(2)),
    y: Number(bag.yPercent.toFixed(2)),
    width: Number(width.toFixed(2)),
    height: Number((width * BAG_HEIGHT_RATIO).toFixed(2)),
    canvasWidth,
    canvasHeight: Number(canvasHeight.toFixed(2)),
    tilt: Number(bag.tilt.toFixed(1)),
    scale: Number((bag.w / 24).toFixed(3)),
    sizeClass: bag.sizeClass,
  };
}

// Rasterises the pile in depth order (the same order the page paints it) and returns the pairs of
// bags whose visible bodies meet. Hidden overlaps do not count, so the colour rule only applies
// to bags a person can actually see side by side. `bags` must already be sorted back to front.
export function findVisibleNeighbours(bags, variant = "phone") {
  const resolution = 2;
  const first = bags[0][variant];
  const columns = Math.ceil(100 / resolution);
  const rows = Math.ceil((first.canvasHeight / first.canvasWidth) * 100 / resolution);
  const grid = new Int16Array(columns * rows).fill(-1);
  bags.forEach((bag, index) => {
    const position = bag[variant];
    const widthPercent = (position.width / position.canvasWidth) * 100;
    const heightPercent = (position.height / position.canvasWidth) * 100;
    const centreX = position.x;
    const centreY = (position.y / 100) * (position.canvasHeight / position.canvasWidth) * 100;
    const rx = widthPercent * 0.46;
    const ry = heightPercent * 0.46;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const dx = (column + 0.5) * resolution - centreX;
        const dy = (row + 0.5) * resolution - centreY;
        if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) grid[row * columns + column] = index;
      }
    }
  });
  const pairs = new Set();
  const remember = (left, right) => {
    if (left < 0 || right < 0 || left === right) return;
    pairs.add(Math.min(left, right) + ":" + Math.max(left, right));
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const here = grid[row * columns + column];
      if (column + 1 < columns) remember(here, grid[row * columns + column + 1]);
      if (row + 1 < rows) remember(here, grid[(row + 1) * columns + column]);
    }
  }
  return Array.from(pairs).map((pair) => pair.split(":").map(Number));
}

function shuffle(values, random) {
  const result = values.slice();
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

// Colours are spread with a seeded greedy search over the visible-neighbour graph of both
// packings, then polished so every one of the seven colours is used about equally.
function assignOrganicColors(bags) {
  const random = createSeededRandom(20270214);
  const neighbours = bags.map(() => new Set());
  for (const variant of ["phone", "pad"]) {
    for (const [left, right] of findVisibleNeighbours(bags, variant)) {
      neighbours[left].add(right);
      neighbours[right].add(left);
    }
  }
  const target = bags.length / COLORS.length;

  function attempt() {
    const assignment = bags.map(() => null);
    const counts = new Map(COLORS.map((color) => [color, 0]));
    const order = bags.map((_, index) => index).sort((left, right) =>
      neighbours[right].size - neighbours[left].size || random() - 0.5);
    for (const index of order) {
      const blocked = new Set(Array.from(neighbours[index]).map((other) => assignment[other]).filter(Boolean));
      const options = shuffle(COLORS, random).filter((color) => !blocked.has(color));
      const pool = options.length > 0 ? options : shuffle(COLORS, random);
      let chosen = pool[0];
      for (const color of pool) {
        if (counts.get(color) < counts.get(chosen)) chosen = color;
      }
      assignment[index] = chosen;
      counts.set(chosen, counts.get(chosen) + 1);
    }
    return assignment;
  }

  const clashes = (assignment) => {
    let total = 0;
    neighbours.forEach((others, index) => {
      others.forEach((other) => {
        if (other > index && assignment[other] === assignment[index]) total += 1;
      });
    });
    return total;
  };
  const imbalance = (assignment) => COLORS.reduce(
    (sum, color) => sum + Math.abs(assignment.filter((entry) => entry === color).length - target),
    0,
  );

  let colors = null;
  let bestScore = Infinity;
  for (let restart = 0; restart < 60; restart += 1) {
    const candidate = attempt();
    const score = clashes(candidate) * 100 + imbalance(candidate);
    if (score < bestScore) {
      colors = candidate;
      bestScore = score;
    }
  }

  return bags.map((bag, index) => ({ ...bag, color: colors[index] }));
}

export function createBagLayout(seed = BAG_SEED) {
  const phoneBags = packPile("phone", seed);
  const padBags = packPile("pad", seed);

  const bags = phoneBags.map((phone, index) => {
    const position = toPosition(phone, "phone");
    return {
      id: (phone.grabbable ? "bag-" : "filler-") + String(index + 1).padStart(2, "0"),
      grabbable: phone.grabbable,
      phone: position,
      pad: toPosition(padBags[index], "pad"),
      depth: Math.round(position.y * 100 + position.width * 2 + (phone.grabbable ? 100 : 0)),
    };
  }).sort((left, right) => left.depth - right.depth);

  return assignOrganicColors(bags);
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
