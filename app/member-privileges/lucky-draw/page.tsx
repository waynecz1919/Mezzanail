import type { Metadata } from "next";
import { LuckyDrawHub } from "@/components/member-privileges/MemberPrivilegesPages";
import { createPublicMetadata } from "@/lib/metadata";

export const metadata: Metadata = {
  ...createPublicMetadata({
    title: "Lucky Draw | Member Privileges | Mezzanail Nail Studio",
    description: "See the latest Mezzanail Lucky Draw details and browse winners of past rounds.",
    path: "/member-privileges/lucky-draw",
  }),
  title: { absolute: "Lucky Draw | Member Privileges | Mezzanail Nail Studio" },
};

export default function Page() {
  return <LuckyDrawHub />;
}
