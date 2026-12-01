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
    join: {
      title: "Join as a member",
      titleZh: "加入会员",
      text: "Joining Mezzanail as a member automatically enters you into that month's Lucky Draw.",
      textZh: "加入 Mezzanail 会员，即自动参与该月份的幸运抽奖。",
    },
    topUp: {
      title: "Top up your member credits",
      titleZh: "会员充值",
      text: "Topping up your member credits also automatically enters you into that month's Lucky Draw.",
      textZh: "会员充值也会自动参与该月份的幸运抽奖。",
    },
  },
  becomeMemberText: "",
};

export function getLuckyDrawStatusLabel() {
  if (luckyDrawStatus.status === "none") return "Next draw details coming soon";
  if (luckyDrawStatus.oneLine) return luckyDrawStatus.oneLine;
  if (luckyDrawStatus.dateText) return luckyDrawStatus.dateText;
  return luckyDrawStatus.status === "open" ? "Open" : "Upcoming";
}
