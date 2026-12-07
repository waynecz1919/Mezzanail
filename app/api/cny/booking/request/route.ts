import settings from "@/config/cny-booking.json";
import { isBookingEnabled } from "@/lib/cny-booking.mjs";
import { getBookingStore, submitRequest } from "@/lib/cny-booking.server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const MAX_BODY_BYTES = 8 * 1024;

function deploymentEnvironment() {
  if (process.env.VERCEL_ENV === "production") return "production";
  if (process.env.VERCEL_ENV === "preview") return "preview";
  if (process.env.NODE_ENV === "development") return "development";
  return "production";
}

export async function POST(request: Request) {
  if (!isBookingEnabled(deploymentEnvironment(), settings.featureFlag)) {
    return new Response(null, { status: 404 });
  }
  const store = getBookingStore();
  if (!store) return Response.json({ ok: false, errors: { form: "unavailable" } }, { status: 503, headers: NO_STORE });

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return Response.json({ ok: false, errors: { form: "generic" } }, { status: 413, headers: NO_STORE });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return Response.json({ ok: false, errors: { form: "generic" } }, { status: 400, headers: NO_STORE });
  }

  // Hidden field that real customers never fill in. Bots that do get a normal-looking reply
  // and nothing is saved.
  if (payload && typeof payload === "object" && "website" in payload && (payload as { website?: unknown }).website) {
    return Response.json({ ok: true, reference: "CNY-000000", ticket: null, ticketAlreadyHeld: false }, { headers: NO_STORE });
  }

  let result;
  try {
    result = await submitRequest(store, payload);
  } catch (error) {
    // Never log the request itself: it holds a name and a phone number.
    console.error("cny-booking: save failed", error instanceof Error ? error.message : "unknown");
    return Response.json({ ok: false, errors: { form: "generic" } }, { status: 502, headers: NO_STORE });
  }
  if (!result.ok) return Response.json(result, { status: 422, headers: NO_STORE });
  return Response.json(result, { headers: NO_STORE });
}
