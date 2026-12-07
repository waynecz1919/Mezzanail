import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CnyBookingRequest from "@/components/cny/CnyBookingRequest";
import settings from "@/config/cny-booking.json";
import { canIssueTicket, isBookingEnabled } from "@/lib/cny-booking.mjs";
import { getAvailability, getBookingStore } from "@/lib/cny-booking.server";

// Direct-link page: https://www.mezzanail.com/cnybooking (QR code and ad links).
// Not in the website navigation or sitemap, and noindex. Held off in Production by the
// feature flag in config/cny-booking.json until Wayne approves the release.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: settings.copy.en.documentTitle,
  description: settings.copy.en.metaDescription,
  robots: { index: false, follow: false, noarchive: true, nocache: true },
  referrer: "no-referrer",
};

function deploymentEnvironment() {
  if (process.env.VERCEL_ENV === "production") return "production";
  if (process.env.VERCEL_ENV === "preview") return "preview";
  if (process.env.NODE_ENV === "development") return "development";
  return "production";
}

export default async function CnyBookingPage() {
  const environment = deploymentEnvironment();
  if (!isBookingEnabled(environment, settings.featureFlag)) notFound();

  const store = getBookingStore();
  let availability = null;
  if (store) {
    try {
      availability = await getAvailability(store);
    } catch (error) {
      console.error("cny-booking: availability failed", error instanceof Error ? error.message : "unknown");
    }
  }

  return (
    <CnyBookingRequest
      availability={availability}
      ticketOpen={canIssueTicket(new Date(), settings.earlyBird)}
      previewNotice={environment !== "production"}
    />
  );
}
