import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FortuneBagClawDraw from "@/components/cny/FortuneBagClawDraw";
import drawSettings from "@/config/cny-lucky-fortune-bag-claw.json";
import { isClawDemoEnabled, parseDemoState } from "@/lib/cny-lucky-fortune-bag-claw.mjs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: drawSettings.copy.en.documentTitle,
  description: drawSettings.copy.en.metaDescription,
  robots: { index: false, follow: false, noarchive: true, nocache: true },
  referrer: "no-referrer",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function deploymentEnvironment() {
  if (process.env.VERCEL_ENV === "production") return "production";
  if (process.env.VERCEL_ENV === "preview") return "preview";
  if (process.env.NODE_ENV === "development") return "development";
  return "production";
}

export default async function LuckyFortuneBagClawPage({ searchParams }: PageProps) {
  const environment = deploymentEnvironment();
  // The public link is /luckycny. This earlier path only serves Preview and development.
  if (environment === "production") notFound();
  if (!isClawDemoEnabled(environment, drawSettings.featureFlag)) notFound();

  const params = await searchParams;
  const demo = parseDemoState(
    params.demo,
    params.prize,
    drawSettings.sampleResults.map((result) => result.id),
  );

  return (
    <FortuneBagClawDraw
      initialState={demo.state}
      demoMode={demo.demoMode}
      initialPrizeId={demo.prizeId}
    />
  );
}
