// Fortune pinball: a fixed-step physics simulation that is run ahead of time.
// The prize is decided first (by the server); planPinballRun() then searches seeded launches
// until the real simulated ball comes to rest in the slot that was picked, and returns that
// path to be played back. The motion on screen is real physics; the outcome is not left to chance.

export const BOARD_WIDTH = 1000;
export const BOARD_HEIGHT = 620;
export const SLOT_COUNT = 7;
export const SLOT_WIDTH = BOARD_WIDTH / SLOT_COUNT;
export const SLOT_TOP = 470;
export const BALL_RADIUS = 13;
export const PEG_RADIUS = 9;
export const BUMPER_RADIUS = 21;

const GRAVITY = 900;
const RESTITUTION = 0.6;
const STEP = 1 / 120;
const FRAME_EVERY = 2; // 60 frames per second of playback
const MAX_STEPS = 120 * 16;
const FLOOR_Y = BOARD_HEIGHT - 34;
const MIN_SECONDS = 5;
const MAX_SECONDS = 9;
const MAX_ATTEMPTS = 6000;

export function createPegs() {
  const pegs = [];
  const rows = [128, 186, 244, 302, 360, 418];
  rows.forEach((y, row) => {
    const offset = row % 2 === 0 ? 50 : 0;
    for (let x = offset; x <= BOARD_WIDTH; x += 100) {
      if (x < 34 || x > BOARD_WIDTH - 34) continue;
      pegs.push({ x, y, r: PEG_RADIUS, bumper: false });
    }
  });
  // Three larger lantern bumpers sit between the rows.
  for (const [x, y] of [[250, 215], [500, 273], [750, 215]]) {
    pegs.push({ x, y, r: BUMPER_RADIUS, bumper: true });
  }
  // Rounded tops of the slot dividers.
  for (let i = 1; i < SLOT_COUNT; i += 1) {
    pegs.push({ x: i * SLOT_WIDTH, y: SLOT_TOP, r: 6, bumper: false, divider: true });
  }
  return pegs;
}

export const PEGS = createPegs();

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function slotForX(x) {
  return Math.min(SLOT_COUNT - 1, Math.max(0, Math.floor(x / SLOT_WIDTH)));
}

/** Simulates one launch. Pure and deterministic for a given seed. */
export function simulateLaunch(seed) {
  const rand = mulberry32(seed);
  let x = BOARD_WIDTH / 2 + (rand() - 0.5) * 760;
  let y = 44;
  let vx = (rand() - 0.5) * 240;
  let vy = 0;
  const frames = [{ x, y }];
  const hits = [];
  for (let step = 1; step <= MAX_STEPS; step += 1) {
    vy += GRAVITY * STEP;
    x += vx * STEP;
    y += vy * STEP;

    if (x < BALL_RADIUS) { x = BALL_RADIUS; vx = Math.abs(vx) * RESTITUTION; }
    if (x > BOARD_WIDTH - BALL_RADIUS) { x = BOARD_WIDTH - BALL_RADIUS; vx = -Math.abs(vx) * RESTITUTION; }

    for (let i = 0; i < PEGS.length; i += 1) {
      const peg = PEGS[i];
      const dx = x - peg.x;
      const dy = y - peg.y;
      const min = BALL_RADIUS + peg.r;
      if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
      const dist = Math.hypot(dx, dy);
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      x = peg.x + nx * min;
      y = peg.y + ny * min;
      const dot = vx * nx + vy * ny;
      if (dot < 0) {
        const e = peg.bumper ? 0.85 : RESTITUTION;
        vx -= (1 + e) * dot * nx;
        vy -= (1 + e) * dot * ny;
        if (peg.bumper) { vx += nx * 60; vy += ny * 60; }
        hits.push({ frame: Math.floor(step / FRAME_EVERY), peg: i, strength: Math.min(1, -dot / 500) });
      }
    }

    if (y > SLOT_TOP) {
      // Inside a slot: the dividers are walls.
      const slot = slotForX(x);
      const left = slot * SLOT_WIDTH + BALL_RADIUS + 2;
      const right = (slot + 1) * SLOT_WIDTH - BALL_RADIUS - 2;
      if (x < left) { x = left; vx = Math.abs(vx) * 0.4; }
      if (x > right) { x = right; vx = -Math.abs(vx) * 0.4; }
      vx *= 0.995;
    }

    if (y > FLOOR_Y) {
      y = FLOOR_Y;
      if (Math.abs(vy) > 60) {
        vy = -vy * 0.32;
        hits.push({ frame: Math.floor(step / FRAME_EVERY), peg: -1, strength: Math.min(1, Math.abs(vy) / 300) });
      } else vy = 0;
      vx *= 0.9;
    }

    if (step % FRAME_EVERY === 0) frames.push({ x, y });
    if (y >= FLOOR_Y && Math.abs(vy) < 1 && Math.abs(vx) < 4) break;
  }
  const last = frames[frames.length - 1];
  return { seed, frames, hits, slot: slotForX(last.x), settled: last.y >= FLOOR_Y - 0.5 };
}

/** Finds a real simulated path that ends in `targetSlot`. */
export function planPinballRun(targetSlot, startSeed = 1) {
  if (!Number.isInteger(targetSlot) || targetSlot < 0 || targetSlot >= SLOT_COUNT) {
    throw new RangeError("targetSlot out of range");
  }
  let fallback = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const run = simulateLaunch(startSeed + attempt);
    if (!run.settled || run.slot !== targetSlot) continue;
    const seconds = run.frames.length / 60;
    const bounces = run.hits.filter((hit) => hit.peg >= 0).length;
    if (seconds >= MIN_SECONDS && seconds <= MAX_SECONDS && bounces >= 14) return run;
    fallback ??= run;
  }
  if (fallback) return fallback;
  throw new Error("no pinball path found for slot " + targetSlot);
}

export function pickRandomSlot(random = Math.random) {
  return Math.min(SLOT_COUNT - 1, Math.floor(random() * SLOT_COUNT));
}
