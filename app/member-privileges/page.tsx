import type { Metadata } from "next";
import { MemberPrivilegesLanding } from "@/components/member-privileges/MemberPrivilegesPages";
import { createPublicMetadata } from "@/lib/metadata";

export const metadata: Metadata = {
  ...createPublicMetadata({
    title: "Member Privileges | Mezzanail Nail Studio",
    description: "Explore Mezzanail member privileges, including Lucky Draw details and winners of past rounds.",
    path: "/member-privileges",
  }),
  title: { absolute: "Member Privileges | Mezzanail Nail Studio" },
};

export default function Page() {
  return <MemberPrivilegesLanding />;
}
