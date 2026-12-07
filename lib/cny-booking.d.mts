export type DayLevel = "available" | "filling" | "few" | "full" | "closed";
export type DayStatus = { level: DayLevel; selectable: boolean };
export type TicketState = "reserved" | "activated" | "redeemed" | "expired" | "cancelled";

export type BookingSeason = {
  year: number;
  label: string;
  timezone: string;
  utcOffsetMinutes: number;
  eveDate: string;
  dayOneDate: string;
  requestWindow: { start: string; end: string };
  dailyCapacity: number;
  forcedFullDates: string[];
  closedDates: string[];
  maxDatesPerRequest: number;
  maxPeoplePerRequest: number;
  slotTimes: { start: string; end: string; stepMinutes: number };
  levels: { id: string; from: number; to: number | null }[];
};

export type EarlyBirdSettings = {
  deadline: string;
  ticketsPerWhatsappNumber: number;
  ticketAfterDeadline: boolean;
  ticketStates: string[];
};

export type BookingChoice = { date: string; time: string };

export type ValidRequest = {
  services: string[];
  people: number;
  choices: BookingChoice[];
  customerType: string;
  name: string;
  phone: string;
};

export declare const TICKET_ALPHABET: string;
export declare const TICKET_STATES: TicketState[];
export declare function isBookingEnabled(
  environment: string | undefined,
  featureFlag: { developmentEnabled?: boolean; previewEnabled?: boolean; productionEnabled?: boolean },
): boolean;
export declare function isIsoDate(value: unknown): value is string;
export declare function todayInStudio(now: Date, season: Pick<BookingSeason, "utcOffsetMinutes">): string;
export declare function listWindowDates(season: Pick<BookingSeason, "requestWindow">): string[];
export declare function weekdayIndex(isoDate: string): number;
export declare function levelForCount(count: number, season: Pick<BookingSeason, "levels">): string;
export declare function getDayStatus(
  date: string,
  season: BookingSeason,
  count: number,
  today?: string,
): DayStatus;
export declare function buildAvailability(
  season: BookingSeason,
  counts: Record<string, number> | undefined,
  today?: string,
): Record<string, DayStatus>;
export declare function listSlotTimes(season: Pick<BookingSeason, "slotTimes">): string[];
export declare function formatSlotTime(time: string): string;
export declare function normalizePhone(input: unknown): string | null;
export declare function cleanName(input: unknown): string;
export declare function isEarlyBirdOpen(now: Date, earlyBird: Pick<EarlyBirdSettings, "deadline">): boolean;
export declare function canIssueTicket(now: Date, earlyBird: EarlyBirdSettings): boolean;
export declare function canTransitionTicket(from: TicketState, to: TicketState): boolean;
export declare function generateTicketCode(
  randomBytes: ArrayLike<number>,
  groups?: number,
  groupLength?: number,
): string;
export declare function generateReference(randomBytes: ArrayLike<number>): string;
export declare function validateRequest(
  payload: unknown,
  context: {
    season: BookingSeason;
    services: { id: string }[];
    customerTypes: { id: string }[];
    levels: Record<string, DayStatus>;
    today?: string;
  },
): { ok: true; value: ValidRequest } | { ok: false; errors: Record<string, string> };
export declare function buildMonthGrid(year: number, monthIndex: number): (string | null)[];

export declare function buildWhatsappMessage(
  input: {
    reference: string;
    name: string;
    phone?: string;
    customerType: string;
    services: string[];
    people: number;
    choices: { date: string; time: string }[];
    ticketCode?: string | null;
  },
  labels: Record<"intro" | "reference" | "name" | "whatsapp" | "customerType" | "services" | "people" | "dates" | "ticket" | "closing", string>,
): string;
export declare function buildWhatsappLink(phone: string, message: string): string;
