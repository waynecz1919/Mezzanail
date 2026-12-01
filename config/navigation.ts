import { MEMBER_CENTER_URL } from "@/config/member-center";

export const MEMBER_PRIVILEGES_NEW_BADGE_ENABLED = true;

export const primaryNavigation = [
  { href: "/", labelKey: "home" },
  { href: "/services", labelKey: "services" },
  { href: MEMBER_CENTER_URL, labelKey: "rewards" },
  { href: "/member-privileges", labelKey: "memberPrivileges" },
  { href: "/promotion", labelKey: "promo" },
  { href: "/about", labelKey: "story" },
  { href: "/contact", labelKey: "contact" },
] as const;
