export type DemoState = "ready" | "result" | "used" | "expired" | "invalid";

export declare const demoStates: readonly DemoState[];

export declare function resolveDemoMode(
  queryValue: string | undefined,
  environment: string | undefined,
): { isDemo: boolean; state: DemoState };

export declare function buildHighlightPlan(
  randomSource?: () => number,
): Array<{ bagIndex: number; delayMs: number }>;

export declare function getDrawResult(demoToken: string): {
  nameKey: string;
  typeKey: string;
  referenceCode: string;
  validityKey: string;
  isDemo: true;
};
