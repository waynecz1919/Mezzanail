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

  return {
    ...createPublicMetadata({
      title: "7th Anniversary Lucky Draw Winners | Mezzanail Nail Studio",
      description: "View the 7th Anniversary Lucky Draw winners and public prize details.",
      path: `/member-privileges/lucky-draw/${round.slug}`,
    }),
    title: { absolute: "7th Anniversary Lucky Draw Winners | Mezzanail Nail Studio" },
  };
}

export default async function Page({ params }: RouteProps) {
  const { slug } = await params;
  const round = luckyDrawRounds.find((item) => item.slug === slug);
  if (!round) notFound();
  return <LuckyDrawRoundPage round={round} />;
}
