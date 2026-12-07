import { randomBytes } from "node:crypto";
import settings from "@/config/cny-booking.json";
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
 * Wayne has not chosen either yet, so only the Preview store below exists. A Production store
 * must implement this interface; until then the page stays off in Production (feature flag).
 */
export interface BookingStore {
  /** Appointments already on the books per date (the studio's own record). Never sent to the browser. */
  getDayCounts(dates: string[]): Promise<Record<string, number>>;
  /** True when this WhatsApp number already holds a Lucky Draw ticket for the season. */
  hasTicket(phone: string): Promise<boolean>;
  saveRequest(record: StoredRequest): Promise<void>;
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
  },
};

export function getBookingStore(): BookingStore | null {
  if (process.env.VERCEL_ENV === "production") return null; // no real store connected yet
  return previewStore;
}

export async function getAvailability(store: BookingStore, now = new Date()) {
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
  await store.saveRequest(record);

  return {
    ok: true,
    reference: record.reference,
    // A number that already holds a ticket is never shown that ticket's code, so nobody can read
    // another customer's ticket by typing their number.
    ticket: ticketCode ? { code: ticketCode, state: "reserved" } : null,
    ticketAlreadyHeld: alreadyHeld,
  };
}
