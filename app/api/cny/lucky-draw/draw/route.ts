import drawSettings from "@/config/cny-lucky-fortune-bag-claw.json";
import { isClawDemoEnabled } from "@/lib/cny-lucky-fortune-bag-claw.mjs";
import { getDrawResult } from "@/lib/cny-lucky-fortune-bag-claw.server";

export const dynamic = "force-dynamic";

function deploymentEnvironment() {
  if (process.env.VERCEL_ENV === "production") return "production";
  if (process.env.VERCEL_ENV === "preview") return "preview";
  if (process.env.NODE_ENV === "development") return "development";
  return "production";
}

export async function POST() {
  if (!isClawDemoEnabled(deploymentEnvironment(), drawSettings.featureFlag)) {
    return new Response(null, { status: 404 });
  }

  return Response.json(getDrawResult(), {
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
