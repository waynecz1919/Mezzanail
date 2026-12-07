import type { NextConfig } from "next";
import { MEMBER_CENTER_URL } from "./config/member-center";
import cnyBookingSettings from "./config/cny-booking.json";

// The CNY booking slide on the homepage uses the same switch as /cnybooking, so the homepage
// never links to a page that is still switched off in Production.
function cnyBookingEnvironment() {
  if (process.env.VERCEL_ENV === "production") return "production";
  if (process.env.VERCEL_ENV === "preview") return "preview";
  if (process.env.NODE_ENV === "development") return "development";
  return "production";
}

// Same rule as isBookingEnabled in lib/cny-booking.mjs (a test keeps the two in step). It is
// written out here because next.config cannot always import an .mjs file.
function cnyBookingOpen() {
  const flag = cnyBookingSettings.featureFlag;
  const environment = cnyBookingEnvironment();
  if (environment === "production") return flag.productionEnabled === true;
  if (environment === "preview") return flag.previewEnabled === true;
  return flag.developmentEnabled === true;
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_CNY_BOOKING_OPEN: String(cnyBookingOpen()),
  },
  experimental: { optimizePackageImports: ["lucide-react", "framer-motion"] },
  async redirects() {
    return [
      {
        source: "/rewards",
        destination: MEMBER_CENTER_URL,
        permanent: true,
      },
      {
        source: "/login",
        destination: MEMBER_CENTER_URL,
        permanent: true,
      },
      {
        source: "/vacancy",
        destination: "/job",
        permanent: true,
      },
      {
        source: "/career",
        destination: "/job",
        permanent: true,
      },
    ];
  },
  async headers() {
    const internalHeaders = [
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    const clawDrawHeaders = [
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    const tvHeaders = [
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "fullscreen=(self)" },
    ];
    return [
      { source: "/cny/lucky-draw", headers: clawDrawHeaders },
      { source: "/luckycny", headers: clawDrawHeaders },
      { source: "/cnybooking", headers: clawDrawHeaders },
      { source: "/api/cny/booking/:path*", headers: clawDrawHeaders },
      { source: "/api/cny/lucky-draw/:path*", headers: clawDrawHeaders },
      { source: "/tv-slide", headers: tvHeaders },
      { source: "/slideshow", headers: tvHeaders },
      {
        source: "/data/slideshow.json",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/sw-tv-slide.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      { source: "/redeem/:path*", headers: internalHeaders },
      { source: "/api/redeem/:path*", headers: internalHeaders },
      { source: "/anniversary-jackpot/:path*", headers: internalHeaders },
      { source: "/api/anniversary-jackpot/:path*", headers: internalHeaders },
      {
        source: "/api/job/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/job/application-received",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
    ];
  },
};

export default nextConfig;

