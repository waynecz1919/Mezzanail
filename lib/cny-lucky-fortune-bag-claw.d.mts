export type BagPosition = {
  x: number;
  y: number;
  width: number;
  height: number;
  canvasWidth: number;
  canvasHeight: number;
  tilt: number;
  scale: number;
  sizeClass: "large" | "medium" | "small";
};

export type FortuneBag = {
  id: string;
  color: "red" | "wine" | "gold" | "pink" | "orange" | "jade" | "teal";
  grabbable: boolean;
  depth: number;
  phone: BagPosition;
  pad: BagPosition;
};

export type DemoState = "ready" | "result" | "used" | "expired" | "invalid";
export declare const DEMO_STATES: DemoState[];
export declare const DRAW_BEAT_SECONDS: number[];
export declare const BLESSING_POSITIONS: [number, number, "S" | "M" | "L" | "XL", boolean][];
export declare function getBlessingPosition(index: number): [number, number, "S" | "M" | "L" | "XL", boolean];
export declare function createBagLayout(seed?: number): FortuneBag[];
export declare function findVisibleNeighbours(
  bags: FortuneBag[],
  variant?: "phone" | "pad",
): [number, number][];
export declare function pickBagUnderClaw(
  layout: FortuneBag[],
  clawXPercent: number,
  layoutName: "phone" | "pad",
): FortuneBag | null;
export declare function isClawDemoEnabled(
  environment: string | undefined,
  featureFlag: { developmentEnabled?: boolean; previewEnabled?: boolean; productionEnabled?: boolean },
): boolean;
export declare function canStartDemoDraw(phase: string, alreadyStarted: boolean): boolean;
export declare function getBackgroundMusicSource(
  backgroundMusic: { src?: string | null } | null | undefined,
): string | null;
export declare function getBackgroundMusicTargetVolume(
  backgroundMusic: { volume?: number; duckedVolume?: number } | null | undefined,
  phase: string,
): number;
export declare function parseDemoState(
  demoValue: string | string[] | undefined,
  prizeValue: string | string[] | undefined,
  allowedPrizeIds?: string[],
): { state: DemoState; demoMode: boolean; prizeId: string | null };
export declare function buildDemoUrl(state: DemoState, prizeId?: string | null): string;
