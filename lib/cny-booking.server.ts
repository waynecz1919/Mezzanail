import { randomBytes } from "node:crypto";
import settings from "@/config/cny-booking.json";
import { createSheetStore } from "@/lib/cny-booking-sheet.server";
import {
  buildAvailability,
  canIssueTicket,
  generateReference,
  generateTicketCode,
  todayInStudio,
  validateRequest,
  type BookingSeason,
  type DayStatus,
  type TicketState,
  type ValidRequest,
} from "@/lib/cny-booking.mjs";

const season = settings.season as BookingSeason;

export type StoredRequest = ValidRequest & {
  reference: string;
  createdAt: string;
  ticketCode: string | null;
  ticketState: TicketState | null;
};

/**
 * Where requests are kept, and where the per-day appointment counts come from.
 * The real store is the Google Sheet in lib/cny-booking-sheet.server.ts. The in-memory store
 * below exists only so Preview can be reviewed before the sheet is connected.
 */
export interface BookingStore {
  /** Appointments already on the books per date (the studio's own record). Never sent to the browser. */
  getDayCounts(dates: string[]): Promise<Record<string, number>>;
  /** True when this WhatsApp number already holds a Lucky Draw ticket for the season. */
  hasTicket(phone: string): Promise<boolean>;
  /**
   * Saves the request. The store has the last word on the ticket: if this number already holds
   * one (checked again under a lock where the store can), the request is kept without a ticket.
   */
  saveRequest(record: StoredRequest): Promise<{ ticketGranted: boolean }>;
}

// Preview only: lives in memory, is lost on every restart, and the day counts are made-up demo
// numbers so the colour levels can be reviewed. Nothing here is a real customer record.
const previewRequests: StoredRequest[] = [];

const previewStore: BookingStore = {
  async getDayCounts() {
    return settings.previewDemoCounts as Record<string, number>;
  },
  async hasTicket(phone) {
    return previewRequests.some((record) => record.phone === phone && record.ticketCode !== null);
  },
  async saveRequest(record) {
    previewRequests.push(record);
    return { ticketGranted: record.ticketCode !== null };
  },
};

export function getBookingStore(): BookingStore | null {
  // The Google Sheet is the real store (Wayne, 7 Dec). Preview falls back to the in-memory demo
  // store when the sheet is not connected; Production never does.
  const sheet = createSheetStore();
  if (sheet) return sheet;
  if (process.env.VERCEL_ENV === "production") return null;
  return previewStore;
}

export async function getAvailability(store: Pick<BookingStore, "getDayCounts">, now = new Date()) {
  const dates = Object.keys(buildAvailability(season, {}, undefined));
  const counts = await store.getDayCounts(dates);
  return buildAvailability(season, counts, todayInStudio(now, season));
}

export type SubmitResult =
  | { ok: true; reference: string; ticket: { code: string; state: TicketState } | null; ticketAlreadyHeld: boolean }
  | { ok: false; errors: Record<string, string> };

export async function submitRequest(
  store: BookingStore,
  payload: unknown,
  now = new Date(),
): Promise<SubmitResult> {
  const levels: Record<string, DayStatus> = await getAvailability(store, now);
  const checked = validateRequest(payload, {
    season,
    services: settings.services,
    customerTypes: settings.customerTypes,
    levels,
    today: todayInStudio(now, season),
  });
  if (!checked.ok) return { ok: false, errors: checked.errors };

  const eligible = canIssueTicket(now, settings.earlyBird);
  const alreadyHeld = eligible ? await store.hasTicket(checked.value.phone) : false;
  const issueTicket = eligible && !alreadyHeld;
  const ticketCode = issueTicket ? generateTicketCode(randomBytes(8)) : null;

  const record: StoredRequest = {
    ...checked.value,
    reference: generateReference(randomBytes(6)),
    createdAt: now.toISOString(),
    ticketCode,
    ticketState: issueTicket ? "reserved" : null,
  };
  const saved = await store.saveRequest(record);
  const granted = issueTicket && saved.ticketGranted;

  return {
    ok: true,
    reference: record.reference,
    // A number that already holds a ticket is never shown that ticket's code, so nobody can read
    // another customer's ticket by typing their number.
    ticket: granted && ticketCode ? { code: ticketCode, state: "reserved" } : null,
    ticketAlreadyHeld: alreadyHeld || (issueTicket && !saved.ticketGranted),
  };
}

// WhatsApp-only mode (Wayne, 7 Dec): the website stores nothing. Dates that are full or closed
// come from config; Preview still shows demo colours, Production shows every other date open.
const emptyCountsStore: Pick<BookingStore, "getDayCounts"> = {
  async getDayCounts() {
    return {};
  },
};

export function getAvailabilityStore(): Pick<BookingStore, "getDayCounts"> {
  return getBookingStore() ?? emptyCountsStore;
}
