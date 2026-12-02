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
      title: "New members",
      titleZh: "新会员",
      text: "Every new member is automatically entered into that month's Lucky Draw.",
      textZh: "每位新会员加入后，自动参与该月份的幸运抽奖。",
    },
    topUp: {
      title: "Every top-up counts",
      titleZh: "每次充值",
      text: "Every time you top up your member credits, you are automatically entered into that month's Lucky Draw.",
      textZh: "每次会员充值，都会自动参与该月份的幸运抽奖。",
    },
  },
};

export function getLuckyDrawStatusLabel() {
  if (luckyDrawStatus.status === "none") return "Next draw details coming soon";
  if (luckyDrawStatus.oneLine) return luckyDrawStatus.oneLine;
  if (luckyDrawStatus.dateText) return luckyDrawStatus.dateText;
  return luckyDrawStatus.status === "open" ? "Open" : "Upcoming";
}
