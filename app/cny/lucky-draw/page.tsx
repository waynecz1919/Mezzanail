import type { Metadata } from "next";
import { notFound } from "next/navigation";
import settings from "@/config/cny-lucky-fortune-bag.json";
import { resolveDemoMode } from "@/lib/cny-lucky-fortune-bag-demo.mjs";
import { FortuneBagDraw } from "@/components/cny/FortuneBagDraw";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lucky Fortune Bag Draw — Preview Demo",
  description: "A private, noindex Preview prototype for the CNY 2027 Lucky Fortune Bag Draw.",
  robots: { index: false, follow: false, noarchive: true },
};

type PageProps = {
  searchParams: Promise<{ demo?: string | string[] }>;
};

export default async function LuckyFortuneBagDrawPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const environment = process.env.VERCEL_ENV;
  const productionEnabled = environment === "production" && settings.feature.productionEnabled;

  if (environment === "production" && !productionEnabled) notFound();

  const requestedMode = typeof params.demo === "string" ? params.demo : undefined;
  const demo = resolveDemoMode(requestedMode, environment);

  return <FortuneBagDraw initialState={demo.state} isDemo={demo.isDemo} />;
}
