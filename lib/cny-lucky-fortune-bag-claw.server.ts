import drawSettings from "@/config/cny-lucky-fortune-bag-claw.json";

// Preview-only stub. A real token-bound server draw will replace this later.
export function getDrawResult() {
  return {
    demo: true as const,
    result: drawSettings.sampleResults[0],
  };
}
