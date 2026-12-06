import localFont from "next/font/local";

// Songti-style Chinese display font (Noto Serif SC, SIL Open Font License) for the draw page.
// Real Bold and Black files cut down to the characters this page uses, so there is no
// browser-faked bold and no download from another host.
export const cnySerif = localFont({
  src: [
    { path: "./fonts/NotoSerifSC-Bold-subset.woff", weight: "600 700", style: "normal" },
    { path: "./fonts/NotoSerifSC-Black-subset.woff", weight: "800 900", style: "normal" },
  ],
  display: "swap",
  variable: "--font-cny-serif",
  preload: false,
  fallback: ["Songti SC", "Noto Serif CJK SC", "serif"],
});
