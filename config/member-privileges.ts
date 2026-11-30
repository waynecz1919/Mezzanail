export const memberPrivileges = [
  {
    slug: "lucky-draw",
    title: "Lucky Draw",
    titleZh: "幸运抽奖",
    description:
      "Regular draws for our members. See the next draw and the winners of every past round.",
    href: "/member-privileges/lucky-draw",
  },
] as const;

export const luckyDrawStatus = {
  status: "none" as "upcoming" | "open" | "none",
  dateText: "",
  oneLine: "",
};

export const memberPrivilegeCopy = {
  howItWorks: {
    membershipDetails: "",
    entryRule: "",
  },
  becomeMemberText: "",
};

export function getLuckyDrawStatusLabel() {
  if (luckyDrawStatus.status === "none") return "Next draw details coming soon";
  if (luckyDrawStatus.oneLine) return luckyDrawStatus.oneLine;
  if (luckyDrawStatus.dateText) return luckyDrawStatus.dateText;
  return luckyDrawStatus.status === "open" ? "Open" : "Upcoming";
}
