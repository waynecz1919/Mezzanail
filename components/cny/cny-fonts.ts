import { Noto_Serif_SC } from "next/font/google";

// Real Songti-style Chinese display font for the draw page, loaded in true weights
// (no browser-faked bold). Only the glyphs on screen are downloaded.
export const cnySerif = Noto_Serif_SC({
  subsets: ["chinese-simplified", "latin"],
  display: "swap",
  variable: "--font-cny-serif",
  weight: ["600", "700", "900"],
  preload: false,
});
