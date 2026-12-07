// Pure rules for the CNY early-appointment request page (/cnybooking).
// No I/O here: everything takes its settings as arguments so it can be tested on its own.

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_OF_DAY = /^\d{2}:\d{2}$/;

// Ticket codes avoid look-alike characters (0/O, 1/I/L) so staff can read them aloud.
export const TICKET_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const TICKET_STATES = ["reserved", "activated", "redeemed", "expired", "cancelled"];

const TICKET_TRANSITIONS = {
  reserved: ["activated", "cancelled", "expired"],
  activated: ["redeemed", "cancelled", "expired"],
  redeemed: [],
  expired: [],
  cancelled: [],
};

export function isBookingEnabled(environment, featureFlag) {
  if (environment === "production") return featureFlag?.productionEnabled === true;
  if (environment === "preview") return featureFlag?.previewEnabled === true;
  if (environment === "development") return featureFlag?.developmentEnabled === true;
  return false;
}

export function isIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function dateToMs(isoDate) {
  return Date.parse(`${isoDate}T00:00:00Z`);
}

function msToDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Today's calendar date in the studio's time zone, as YYYY-MM-DD. */
export function todayInStudio(now, season) {
  const shifted = new Date(now.getTime() + (season.utcOffsetMinutes ?? 480) * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/** Every date a customer can see in the calendar, in order. */
export function listWindowDates(season) {
  const { start, end } = season.requestWindow;
  const dates = [];
  for (let ms = dateToMs(start); ms <= dateToMs(end); ms += DAY_MS) dates.push(msToDate(ms));
  return dates;
}

/** 0 = Monday … 6 = Sunday, for an ISO date. */
export function weekdayIndex(isoDate) {
  return (new Date(`${isoDate}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export function levelForCount(count, season) {
  const safe = Math.max(0, Math.trunc(Number(count) || 0));
  for (const level of season.levels) {
    if (safe >= level.from && (level.to === null || safe <= level.to)) return level.id;
  }
  return "full";
}

/**
 * The only thing the browser ever learns about a day: a level and whether it can be picked.
 * Real appointment counts never leave the server.
 */
export function getDayStatus(date, season, count, today) {
  if (season.closedDates.includes(date)) return { level: "closed", selectable: false };
  if (today && date < today) return { level: "closed", selectable: false };
  if (season.forcedFullDates.includes(date)) return { level: "full", selectable: false };
  const level = levelForCount(count, season);
  return { level, selectable: level !== "full" };
}

export function buildAvailability(season, counts, today) {
  const levels = {};
  for (const date of listWindowDates(season)) {
    levels[date] = getDayStatus(date, season, counts?.[date] ?? 0, today);
  }
  return levels;
}

export function listSlotTimes(season) {
  const [startHour, startMinute] = season.slotTimes.start.split(":").map(Number);
  const [endHour, endMinute] = season.slotTimes.end.split(":").map(Number);
  const first = startHour * 60 + startMinute;
  const last = endHour * 60 + endMinute;
  const times = [];
  for (let minutes = first; minutes <= last; minutes += season.slotTimes.stepMinutes) {
    times.push(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
  }
  return times;
}

export function formatSlotTime(time) {
  const [hour, minute] = time.split(":").map(Number);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${String(minute).padStart(2, "0")} ${suffix}`;
}

/**
 * Normalise a typed WhatsApp number to +E.164.
 * Malaysian mobiles (012-345 6789, 6012…, +6012…) are the normal case; other international
 * numbers are accepted in +country form. Returns null when it cannot be a real number.
 */
export function normalizePhone(input) {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > 24) return null;
  if (!/^[+\d\s()\-.]+$/.test(trimmed)) return null;
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 0) return null;

  let national = null;
  if (hasPlus && digits.startsWith("60")) national = digits.slice(2);
  else if (!hasPlus && digits.startsWith("60") && digits.length >= 11) national = digits.slice(2);
  else if (!hasPlus && digits.startsWith("0")) national = digits.slice(1);
  else if (!hasPlus && digits.startsWith("1")) national = digits;

  if (national !== null) {
    // Malaysian mobile: 1x + 7 or 8 digits (9 or 10 digits in total).
    if (!/^1\d{8,9}$/.test(national)) return null;
    return `+60${national}`;
  }
  if (hasPlus && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  return null;
}

export function cleanName(input) {
  if (typeof input !== "string") return "";
  return input.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

/** Early Bird tickets are issued for requests sent up to the configured deadline. */
export function isEarlyBirdOpen(now, earlyBird) {
  return now.getTime() <= Date.parse(earlyBird.deadline);
}

export function canIssueTicket(now, earlyBird) {
  return isEarlyBirdOpen(now, earlyBird) || earlyBird.ticketAfterDeadline === true;
}

export function canTransitionTicket(from, to) {
  return (TICKET_TRANSITIONS[from] ?? []).includes(to);
}

/** `randomBytes` must come from a cryptographic source (the server passes crypto.randomBytes). */
export function generateTicketCode(randomBytes, groups = 2, groupLength = 4) {
  const needed = groups * groupLength;
  if (!randomBytes || randomBytes.length < needed) throw new Error("not enough random bytes");
  const parts = [];
  let cursor = 0;
  for (let g = 0; g < groups; g += 1) {
    let part = "";
    for (let i = 0; i < groupLength; i += 1) {
      part += TICKET_ALPHABET[randomBytes[cursor] % TICKET_ALPHABET.length];
      cursor += 1;
    }
    parts.push(part);
  }
  return `LD-${parts.join("-")}`;
}

export function generateReference(randomBytes) {
  if (!randomBytes || randomBytes.length < 6) throw new Error("not enough random bytes");
  let code = "";
  for (let i = 0; i < 6; i += 1) code += TICKET_ALPHABET[randomBytes[i] % TICKET_ALPHABET.length];
  return `CNY-${code}`;
}

/**
 * Validates a request payload from the browser.
 * Returns { ok: true, value } or { ok: false, errors } where errors maps a field to an error key.
 * `levels` is the availability map from buildAvailability, so full or closed dates are refused
 * on the server even if the browser was edited.
 */
export function validateRequest(payload, { season, services, customerTypes, levels, today }) {
  const errors = {};
  const body = payload && typeof payload === "object" ? payload : {};

  const serviceIds = new Set(services.map((service) => service.id));
  const chosenServices = Array.isArray(body.services)
    ? [...new Set(body.services.filter((id) => typeof id === "string" && serviceIds.has(id)))]
    : [];
  if (chosenServices.length === 0) errors.services = "services";

  const people = Number(body.people);
  if (!Number.isInteger(people) || people < 1 || people > season.maxPeoplePerRequest) errors.people = "people";

  const slotTimes = new Set(listSlotTimes(season));
  const rawChoices = Array.isArray(body.choices) ? body.choices : [];
  const seenDates = new Set();
  const choices = [];
  let dateProblem = null;
  let timeProblem = false;
  for (const choice of rawChoices.slice(0, season.maxDatesPerRequest + 1)) {
    const date = choice?.date;
    const time = choice?.time;
    if (!isIsoDate(date) || seenDates.has(date)) { dateProblem = dateProblem ?? "dates"; continue; }
    seenDates.add(date);
    const status = levels[date];
    if (!status) { dateProblem = dateProblem ?? "dates"; continue; }
    if (today && date < today) { dateProblem = dateProblem ?? "dates"; continue; }
    if (!status.selectable) { dateProblem = "dateFull"; continue; }
    if (typeof time !== "string" || !TIME_OF_DAY.test(time) || !slotTimes.has(time)) { timeProblem = true; continue; }
    choices.push({ date, time });
  }
  if (rawChoices.length > season.maxDatesPerRequest) dateProblem = dateProblem ?? "dates";
  if (rawChoices.length === 0) dateProblem = "dates";
  if (dateProblem) errors.dates = dateProblem;
  else if (timeProblem) errors.times = "times";
  choices.sort((a, b) => (a.date < b.date ? -1 : 1));

  const customerIds = new Set(customerTypes.map((type) => type.id));
  if (typeof body.customerType !== "string" || !customerIds.has(body.customerType)) errors.customerType = "customerType";

  const name = cleanName(body.name);
  if (name.length < 2 || name.length > 80) errors.name = "name";

  const phone = normalizePhone(body.whatsapp);
  if (!phone) errors.whatsapp = "whatsapp";

  if (body.acceptTerms !== true) errors.acceptTerms = "acceptTerms";
  if (body.consent !== true) errors.consent = "consent";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      services: chosenServices,
      people,
      choices,
      customerType: body.customerType,
      name,
      phone,
    },
  };
}

/** Month grids for the calendar: leading blanks so Monday is the first column. */
export function buildMonthGrid(year, monthIndex) {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < (first.getUTCDay() + 6) % 7; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(msToDate(Date.UTC(year, monthIndex, day)));
  }
  return cells;
}

// Message the customer sends to the shop's own WhatsApp after submitting a request, so the team
// sees the date, time, services and number of people straight in the chat. Plain text only.
export function buildWhatsappMessage(input, labels) {
  const lines = [
    labels.intro,
    `${labels.reference}: ${input.reference}`,
    `${labels.name}: ${input.name}`,
    ...(input.phone ? [`${labels.whatsapp}: ${input.phone}`] : []),
    `${labels.customerType}: ${input.customerType}`,
    `${labels.services}: ${input.services.join(", ")}`,
    `${labels.people}: ${input.people}`,
    `${labels.dates}: ${input.choices.map((choice) => `${choice.date} ${choice.time}`).join(" / ")}`,
  ];
  if (input.ticketCode) lines.push(`${labels.ticket}: ${input.ticketCode}`);
  lines.push(labels.closing);
  return lines.join("\n");
}

export function buildWhatsappLink(phone, message) {
  return `https://wa.me/${String(phone).replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}
