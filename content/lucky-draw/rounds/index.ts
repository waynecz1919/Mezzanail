import seventhAnniversary2026 from "./7th-anniversary-2026.json";

export type LuckyDrawRound = {
  slug: string;
  title: { en: string; zh: string };
  headline: { en: string; zh: string };
  intro?: string;
  introZh?: string;
  campaignPeriodText: string;
  drawDatesText: string;
  lastUpdated: string;
  winnerCount: number;
  groups: Array<{
    title: string;
    titleZh?: string;
    presentation?: string;
    winners: Array<{
      name: string;
      phoneLast4: string;
      prize?: string;
      prizeImage?: { src: string; alt: string; width: number; height: number };
    }>;
  }>;
};

// Keep rounds newest first. Add each round's JSON file here so pages and the sitemap stay data-driven.
// Add the confirmed Dyson model later by editing only its winner.prize field in the round JSON.
export const luckyDrawRounds: readonly LuckyDrawRound[] = [seventhAnniversary2026];
