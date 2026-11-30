import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LuckyDrawRoundPage } from "@/components/member-privileges/MemberPrivilegesPages";
import { luckyDrawRounds } from "@/content/lucky-draw/rounds";
import { createPublicMetadata } from "@/lib/metadata";

type RouteProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return luckyDrawRounds.map((round) => ({ slug: round.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { slug } = await params;
  const round = luckyDrawRounds.find((item) => item.slug === slug);
  if (!round) return {};

  const metadata = {
    ...createPublicMetadata({
      title: "7th Anniversary Lucky Draw Winners | Mezzanail Nail Studio",
      description: "View the 7th Anniversary Lucky Draw winners and public prize details.",
      path: `/member-privileges/lucky-draw/${round.slug}`,
    }),
    title: { absolute: "7th Anniversary Lucky Draw Winners | Mezzanail Nail Studio" },
  };
  const grandJackpotImage = round.groups
    .find((group) => group.title === "Grand Jackpot")
    ?.winners.find((winner) => winner.prizeImage)?.prizeImage;

  if (!grandJackpotImage) return metadata;

  return {
    ...metadata,
    openGraph: {
      ...(metadata.openGraph ?? {}),
      images: [{
        url: grandJackpotImage.src,
        width: grandJackpotImage.width,
        height: grandJackpotImage.height,
        alt: grandJackpotImage.alt,
      }],
    },
  };
}

export default async function Page({ params }: RouteProps) {
  const { slug } = await params;
  const round = luckyDrawRounds.find((item) => item.slug === slug);
  if (!round) notFound();
  return <LuckyDrawRoundPage round={round} />;
}
