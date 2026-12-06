import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FortuneBagClawDraw from "@/components/cny/FortuneBagClawDraw";
import drawSettings from "@/config/cny-lucky-fortune-bag-claw.json";
import { isClawDemoEnabled, parseDemoState } from "@/lib/cny-lucky-fortune-bag-claw.mjs";

// Direct-link page: https://www.mezzanail.com/luckycny. It is not linked from the website
// navigation, the sitemap or any other page, and it stays noindex.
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

export default async function LuckyCnyPage({ searchParams }: PageProps) {
  const environment = deploymentEnvironment();
  if (!isClawDemoEnabled(environment, drawSettings.featureFlag)) notFound();

  const params = await searchParams;
  // The bare link opens straight into the ready screen. Production ignores any ?demo= / ?prize=
  // query so nobody can jump to a result screen by editing the URL.
  const demo = environment === "production"
    ? parseDemoState("ready", undefined, [])
    : parseDemoState(
        params.demo ?? "ready",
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
