import settings from "@/config/cny-booking.json";
import { canIssueTicket, isBookingEnabled, todayInStudio, validateRequest, type BookingSeason } from "@/lib/cny-booking.mjs";
import { getAvailability, getAvailabilityStore } from "@/lib/cny-booking.server";
import { sendBookingCopyEmail } from "@/lib/cny-booking-email.server";
import { generateBookingCopyPdf } from "@/lib/cny-booking-pdf.server";

// Office copy only (Wayne, 7 Dec): the customer sends the request on WhatsApp; this route emails
// a PDF copy to the company inbox for the record. It stores nothing and never blocks the customer.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const season = settings.season as BookingSeason;
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const MAX_BODY_BYTES = 8 * 1024;
const REFERENCE = /^CNY-[A-Z0-9]{6}$/;

// Best-effort limit per instance so the form cannot be used to flood the inbox.
const recent = new Map<string, number[]>();
function tooMany(ip: string, now: number) {
  const window = recent.get(ip)?.filter((time) => now - time < 10 * 60_000) ?? [];
  window.push(now);
  recent.set(ip, window);
  if (recent.size > 500) recent.clear();
  return window.length > 6;
}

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
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return Response.json({ ok: false }, { status: 413, headers: NO_STORE });
  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") throw new Error("shape");
    payload = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }

  // Hidden field that real customers never fill in: bots get a normal reply and nothing is sent.
  if (payload.website) return Response.json({ ok: true }, { headers: NO_STORE });

  const now = new Date();
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (tooMany(ip, now.getTime())) return Response.json({ ok: false }, { status: 429, headers: NO_STORE });

  const reference = typeof payload.reference === "string" ? payload.reference : "";
  if (!REFERENCE.test(reference)) return Response.json({ ok: false }, { status: 422, headers: NO_STORE });
  const language = payload.language === "zh" ? "zh" : "en";

  const levels = await getAvailability(getAvailabilityStore(), now).catch(() => null);
  if (!levels) return Response.json({ ok: false }, { status: 503, headers: NO_STORE });
  const checked = validateRequest(payload, {
    season,
    services: settings.services,
    customerTypes: settings.customerTypes,
    levels,
    today: todayInStudio(now, season),
  });
  if (!checked.ok) return Response.json({ ok: false }, { status: 422, headers: NO_STORE });

  try {
    const input = {
      reference,
      receivedAt: now,
      language,
      request: checked.value,
      ticketRequested: canIssueTicket(now, settings.earlyBird),
    } as const;
    const pdf = await generateBookingCopyPdf(input);
    // Preview only: lets the team look at the PDF without sending an email.
    if (deploymentEnvironment() !== "production" && new URL(request.url).searchParams.get("preview") === "pdf") {
      return new Response(Buffer.from(pdf), { headers: { ...NO_STORE, "Content-Type": "application/pdf" } });
    }
    await sendBookingCopyEmail(input, pdf);
  } catch (error) {
    // Never log the request itself: it holds a name and a phone number.
    const reason = error instanceof Error ? error.message.slice(0, 80) : "unknown";
    console.error("cny-booking: office copy failed", reason);
    // The reason is a short internal code (no customer data); shown outside Production only.
    return Response.json(
      deploymentEnvironment() === "production" ? { ok: false } : { ok: false, reason },
      { status: 502, headers: NO_STORE },
    );
  }
  return Response.json({ ok: true }, { headers: NO_STORE });
}
