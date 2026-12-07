import "server-only";
import type { BookingStore, StoredRequest } from "@/lib/cny-booking.server";

// The Google Sheet is the booking back office. A small Google Apps Script web app bound to the
// sheet (scripts/google-apps-script/cny-booking-sheet.gs) appends each request as a row, tells us
// whether a WhatsApp number already holds a Lucky Draw ticket, counts online requests per date,
// and emails Wayne for every new request.
//
// Two environment variables (never committed, never in chat):
//   CNY_BOOKING_SHEET_WEBHOOK_URL  the Apps Script web app URL
//   CNY_BOOKING_SHEET_SECRET       shared secret, also stored as a Script Property in the sheet

const TIMEOUT_MS = 10_000;

type SheetReply = {
  ok?: boolean;
  counts?: Record<string, number>;
  hasTicket?: boolean;
  ticketGranted?: boolean;
};

async function call(action: string, body: Record<string, unknown>): Promise<SheetReply> {
  const url = process.env.CNY_BOOKING_SHEET_WEBHOOK_URL?.trim();
  const secret = process.env.CNY_BOOKING_SHEET_SECRET?.trim();
  if (!url || !secret) throw new Error("CNY_BOOKING_SHEET_NOT_CONFIGURED");

  const response = await fetch(url, {
    method: "POST",
    // Apps Script web apps only accept simple content types without a pre-flight.
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, secret, ...body }),
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`CNY_BOOKING_SHEET_HTTP_${response.status}`);
  const reply = (await response.json()) as SheetReply;
  if (!reply.ok) throw new Error("CNY_BOOKING_SHEET_REFUSED");
  return reply;
}

export function createSheetStore(): BookingStore | null {
  if (!process.env.CNY_BOOKING_SHEET_WEBHOOK_URL?.trim() || !process.env.CNY_BOOKING_SHEET_SECRET?.trim()) {
    return null;
  }
  return {
    async getDayCounts(dates) {
      const reply = await call("counts", { dates });
      return reply.counts ?? {};
    },
    async hasTicket(phone) {
      const reply = await call("hasTicket", { phone });
      return reply.hasTicket === true;
    },
    async saveRequest(record: StoredRequest) {
      const reply = await call("append", { record });
      return { ticketGranted: reply.ticketGranted === true };
    },
  };
}
