import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FortuneBagPinball from "@/components/cny/FortuneBagPinball";
import pinballSettings from "@/config/cny-lucky-pinball.json";

// Preview-only prototype: https://<preview>/luckycny/pinball. It answers 404 in Production, is not
// linked from anywhere and stays noindex. Switching it on for Production is a separate decision.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: pinballSettings.copy.en.documentTitle,
  description: pinballSettings.copy.en.metaDescription,
  robots: { index: false, follow: false, noarchive: true, nocache: true },
  referrer: "no-referrer",
};

export default function LuckyCnyPinballPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  if (process.env.VERCEL_ENV !== "preview" && process.env.NODE_ENV !== "development") notFound();
  return <FortuneBagPinball />;
}
