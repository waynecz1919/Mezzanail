import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  buildAvailability,
  buildMonthGrid,
  canIssueTicket,
  canTransitionTicket,
  formatSlotTime,
  generateReference,
  generateTicketCode,
  getDayStatus,
  isBookingEnabled,
  isEarlyBirdOpen,
  levelForCount,
  listSlotTimes,
  listWindowDates,
  normalizePhone,
  todayInStudio,
  validateRequest,
  weekdayIndex,
} from "../lib/cny-booking.mjs";

const settings = JSON.parse(readFileSync("config/cny-booking.json", "utf8"));
const { season, earlyBird, services, customerTypes } = settings;
const nextConfig = readFileSync("next.config.ts", "utf8");
const page = readFileSync("app/cnybooking/page.tsx", "utf8");
const requestApi = readFileSync("app/api/cny/booking/request/route.ts", "utf8");
const sitemap = readFileSync("app/sitemap.ts", "utf8");
const navigation = readFileSync("config/navigation.ts", "utf8");

const TODAY = "2026-12-07";
const levels = buildAvailability(season, settings.previewDemoCounts, TODAY);

function goodPayload(overrides = {}) {
  return {
    services: ["manicure", "gel-colour"],
    people: 2,
    choices: [{ date: "2027-01-16", time: "11:00" }],
    customerType: "member",
    name: "Aileen Tan",
    whatsapp: "012-345 6789",
    consent: true,
    acceptTerms: true,
    ...overrides,
  };
}

const context = { season, services, customerTypes, levels, today: TODAY };

test("the page follows the feature flag in Production (released 7 Dec, flag on)", () => {
  assert.equal(typeof settings.featureFlag.productionEnabled, "boolean");
  assert.equal(isBookingEnabled("production", settings.featureFlag), settings.featureFlag.productionEnabled);
  assert.equal(isBookingEnabled("preview", settings.featureFlag), true);
  assert.equal(isBookingEnabled("development", settings.featureFlag), true);
  assert.equal(isBookingEnabled(undefined, settings.featureFlag), false);
});

test("season config matches the recorded CNY 2027 decisions", () => {
  assert.equal(season.dailyCapacity, 35);
  assert.equal(season.eveDate, "2027-02-05");
  assert.equal(season.dayOneDate, "2027-02-06");
  // Wayne, 7 Dec: 2-4 Feb show full; the shop is closed on CNY Eve (5 Feb) and shows closed
  // for Day 1 to Day 5 (6-10 Feb) for now.
  assert.deepEqual(season.forcedFullDates, ["2027-02-02", "2027-02-03", "2027-02-04"]);
  assert.deepEqual(season.closedDates, [
    "2027-02-05", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-02-10",
  ]);
  assert.equal(season.maxDatesPerRequest, 2);
  assert.equal(earlyBird.ticketsPerWhatsappNumber, 1);
  assert.equal(earlyBird.deadline, "2026-12-31T23:59:59+08:00");
  assert.deepEqual(services.map((s) => s.id), [
    "manicure", "pedicure", "gel-colour", "extension", "nail-art", "overlay", "not-sure",
  ]);
  assert.equal(weekdayIndex(season.eveDate), 4); // Friday
  assert.equal(weekdayIndex(season.dayOneDate), 5); // Saturday
});

test("busy levels follow the 0-14 / 15-24 / 25-34 / 35+ steps", () => {
  assert.equal(levelForCount(0, season), "available");
  assert.equal(levelForCount(14, season), "available");
  assert.equal(levelForCount(15, season), "filling");
  assert.equal(levelForCount(24, season), "filling");
  assert.equal(levelForCount(25, season), "few");
  assert.equal(levelForCount(34, season), "few");
  assert.equal(levelForCount(35, season), "full");
  assert.equal(levelForCount(80, season), "full");
  assert.equal(levelForCount(undefined, season), "available");
});

test("forced-full, closed and past days cannot be picked, and counts never leave the server", () => {
  assert.deepEqual(getDayStatus("2027-02-03", season, 0, TODAY), { level: "full", selectable: false });
  assert.deepEqual(getDayStatus("2027-02-05", season, 0, TODAY), { level: "closed", selectable: false });
  assert.deepEqual(getDayStatus("2027-02-06", season, 0, TODAY), { level: "closed", selectable: false });
  assert.deepEqual(getDayStatus("2027-02-10", season, 0, TODAY), { level: "closed", selectable: false });
  assert.equal(getDayStatus("2027-02-11", season, 0, TODAY).selectable, true);
  assert.deepEqual(getDayStatus("2027-01-12", season, 0, "2027-01-20"), { level: "closed", selectable: false });
  assert.deepEqual(getDayStatus("2027-01-29", season, 35, TODAY), { level: "full", selectable: false });
  assert.deepEqual(getDayStatus("2027-01-30", season, 33, TODAY), { level: "few", selectable: true });
  for (const status of Object.values(levels)) {
    assert.deepEqual(Object.keys(status).sort(), ["level", "selectable"]);
  }
});

test("the window lists every day once and the month grid starts on Monday", () => {
  const dates = listWindowDates(season);
  assert.equal(dates[0], season.requestWindow.start);
  assert.equal(dates.at(-1), season.requestWindow.end);
  assert.equal(new Set(dates).size, dates.length);
  const feb = buildMonthGrid(2027, 1);
  assert.equal(feb.filter(Boolean).length, 28);
  assert.equal(feb.findIndex(Boolean), 0); // 1 Feb 2027 is a Monday
  const jan = buildMonthGrid(2027, 0);
  assert.equal(jan.findIndex(Boolean), 4); // 1 Jan 2027 is a Friday
});

test("start times run 10:00 AM to 7:00 PM, one every hour", () => {
  const times = listSlotTimes(season);
  assert.equal(times[0], "10:00");
  assert.equal(times.at(-1), "19:00");
  assert.equal(times.length, 10);
  assert.deepEqual(times.slice(0, 3), ["10:00", "11:00", "12:00"]);
  assert.equal(formatSlotTime("10:00"), "10:00 AM");
  assert.equal(formatSlotTime("12:00"), "12:00 PM");
  assert.equal(formatSlotTime("19:00"), "7:00 PM");
});

test("WhatsApp numbers are normalised, and junk is refused", () => {
  assert.equal(normalizePhone("012-345 6789"), "+60123456789");
  assert.equal(normalizePhone("0123456789"), "+60123456789");
  assert.equal(normalizePhone("+60 12-345 6789"), "+60123456789");
  assert.equal(normalizePhone("60123456789"), "+60123456789");
  assert.equal(normalizePhone("011-2345 6789"), "+601123456789");
  assert.equal(normalizePhone("+65 9123 4567"), "+6591234567");
  assert.equal(normalizePhone("0612345678"), null); // landline
  assert.equal(normalizePhone("12345"), null);
  assert.equal(normalizePhone("abc"), null);
  assert.equal(normalizePhone(""), null);
  assert.equal(normalizePhone(null), null);
});

test("Early Bird tickets stop at the deadline unless Wayne extends it", () => {
  assert.equal(isEarlyBirdOpen(new Date("2026-12-31T15:59:59Z"), earlyBird), true); // 23:59:59 MYT
  assert.equal(isEarlyBirdOpen(new Date("2026-12-31T16:00:01Z"), earlyBird), false);
  assert.equal(canIssueTicket(new Date("2027-01-02T00:00:00Z"), earlyBird), false);
  assert.equal(canIssueTicket(new Date("2027-01-02T00:00:00Z"), { ...earlyBird, ticketAfterDeadline: true }), true);
  assert.equal(todayInStudio(new Date("2026-12-31T17:00:00Z"), season), "2027-01-01");
});

test("ticket states only move forward", () => {
  assert.equal(canTransitionTicket("reserved", "activated"), true);
  assert.equal(canTransitionTicket("activated", "redeemed"), true);
  assert.equal(canTransitionTicket("reserved", "redeemed"), false);
  assert.equal(canTransitionTicket("redeemed", "activated"), false);
  assert.equal(canTransitionTicket("cancelled", "activated"), false);
});

test("ticket codes and references use the readable alphabet", () => {
  const bytes = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 250, 251, 252, 253]);
  const code = generateTicketCode(bytes);
  assert.match(code, /^LD-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  assert.equal(generateTicketCode(bytes), code);
  assert.match(generateReference(bytes), /^CNY-[2-9A-HJKMNP-Z]{6}$/);
  assert.throws(() => generateTicketCode(Uint8Array.from([1, 2])));
});

test("a complete request passes and comes back cleaned", () => {
  const result = validateRequest(goodPayload({ name: "  Aileen   Tan " }), context);
  assert.equal(result.ok, true);
  assert.equal(result.value.name, "Aileen Tan");
  assert.equal(result.value.phone, "+60123456789");
  assert.deepEqual(result.value.choices, [{ date: "2027-01-16", time: "11:00" }]);
});

test("each missing piece is reported against its own field", () => {
  const result = validateRequest(
    { services: [], people: 0, choices: [], customerType: "", name: "", whatsapp: "", consent: false, acceptTerms: false },
    context,
  );
  assert.equal(result.ok, false);
  assert.deepEqual(Object.keys(result.errors).sort(), [
    "acceptTerms", "consent", "customerType", "dates", "name", "people", "services", "whatsapp",
  ]);
});

test("full, closed and out-of-window dates are refused on the server", () => {
  for (const date of ["2027-01-29", "2027-02-03", "2027-02-05", "2027-02-06", "2027-02-10", "2027-03-01", "2026-12-01"]) {
    const result = validateRequest(goodPayload({ choices: [{ date, time: "11:00" }] }), context);
    assert.equal(result.ok, false, date);
    assert.ok(result.errors.dates, date);
  }
});

test("at most two different dates, each with a valid start time", () => {
  const three = validateRequest(
    goodPayload({
      choices: [
        { date: "2027-01-16", time: "11:00" },
        { date: "2027-01-17", time: "11:00" },
        { date: "2027-01-18", time: "11:00" },
      ],
    }),
    context,
  );
  assert.equal(three.ok, false);
  const twice = validateRequest(
    goodPayload({ choices: [{ date: "2027-01-16", time: "11:00" }, { date: "2027-01-16", time: "12:00" }] }),
    context,
  );
  assert.equal(twice.ok, false);
  const badTime = validateRequest(goodPayload({ choices: [{ date: "2027-01-16", time: "09:00" }] }), context);
  assert.equal(badTime.ok, false);
  assert.equal(badTime.errors.times, "times");
  const odd = validateRequest(goodPayload({ choices: [{ date: "2027-01-16", time: "11:30" }] }), context);
  assert.equal(odd.ok, false);
  const two = validateRequest(
    goodPayload({ choices: [{ date: "2027-01-18", time: "14:00" }, { date: "2027-01-16", time: "11:00" }] }),
    context,
  );
  assert.equal(two.ok, true);
  assert.equal(two.value.choices[0].date, "2027-01-16"); // sorted
});

test("unknown services are dropped and unknown customer types are refused", () => {
  const dropped = validateRequest(goodPayload({ services: ["manicure", "free-iphone"] }), context);
  assert.equal(dropped.ok, true);
  assert.deepEqual(dropped.value.services, ["manicure"]);
  assert.equal(validateRequest(goodPayload({ services: ["free-iphone"] }), context).ok, false);
  assert.equal(validateRequest(goodPayload({ customerType: "vip" }), context).ok, false);
  assert.equal(validateRequest(goodPayload({ people: 7 }), context).ok, false);
  assert.equal(validateRequest(goodPayload({ consent: "true" }), context).ok, false);
});

test("the page and API stay unlisted, noindex, and behind the flag", () => {
  assert.match(page, /index:\s*false/);
  assert.match(page, /follow:\s*false/);
  assert.match(page, /isBookingEnabled/);
  assert.match(page, /notFound\(\)/);
  assert.match(requestApi, /isBookingEnabled/);
  assert.match(nextConfig, /source:\s*"\/cnybooking"/);
  assert.match(nextConfig, /source:\s*"\/api\/cny\/booking\/:path\*"/);
  assert.doesNotMatch(sitemap, /cnybooking/);
  assert.doesNotMatch(navigation, /cnybooking/);
});

test("prizes appear as pictures only, never named in the booking copy", () => {
  // The payment term legitimately mentions cash, so the terms are scanned without it.
  const withoutPayment = Object.fromEntries(
    Object.entries(settings.copy).map(([language, text]) => [
      language,
      { ...text, terms: text.terms.filter((term) => term.id !== "payment") },
    ]),
  );
  const copy = JSON.stringify(withoutPayment).toLowerCase();
  // Prize pictures are allowed (Wayne, 7 Dec); the words are not: no product, brand, value or odds in text.
  for (const word of [
    "iphone", "voucher", "cash", "gold bar", "dyson", "xiaomi", "apple", "watch", "vacuum", "dryer",
    "现金", "礼券", "odds", "jackpot",
  ]) {
    assert.equal(copy.includes(word), false, word);
  }
  assert.doesNotMatch(copy, /\brm\s?\d|\$\s?\d/); // no prices or prize values
});

test("Terms & Conditions are written in Wayne's order, in both languages", () => {
  const order = [
    "confirmation", "slot-priority", "cancellation", "arrival", "services",
    "prices", "credits", "payment", "final-decision",
  ];
  for (const language of ["en", "zh"]) {
    assert.deepEqual(settings.copy[language].terms.map((term) => term.id), order);
    for (const term of settings.copy[language].terms) assert.ok(term.title && term.body, term.id);
  }
  const en = Object.fromEntries(settings.copy.en.terms.map((term) => [term.id, term.body]));
  assert.match(en.cancellation, /2 weeks/);
  assert.match(en.arrival, /30 minutes/);
  assert.match(en.credits, /bonus credit and member credit cannot be used/);
  assert.match(en.payment, /cash, cashless payment and online banking/);
  assert.match(en["final-decision"], /Mezzanail management/);
  assert.equal(validateRequest(goodPayload({ acceptTerms: false }), context).ok, false);
});

test("any prize pictures shown on the early-bird block exist and are marked illustrative", () => {
  // Wayne 7 Dec 13:13: the 7th anniversary prizes must not appear; the block stays hidden until CNY pictures are supplied.
  assert.ok(!existsSync("public/cny/booking/prize-1.webp"), "7th anniversary prize images removed");
  for (const image of settings.prizeImages) {
    assert.ok(existsSync(`public${image.src}`), image.src);
    assert.ok(image.width > 0 && image.height > 0);
  }
  assert.match(settings.copy.en.prizeNote, /illustration/);
  assert.match(settings.copy.zh.prizeNote, /仅供参考/);
});

test("requests go to the Google Sheet through a secret-protected Apps Script, never with secrets in code", () => {
  const sheetStore = readFileSync("lib/cny-booking-sheet.server.ts", "utf8");
  const script = readFileSync("scripts/google-apps-script/cny-booking-sheet.gs", "utf8");
  const server = readFileSync("lib/cny-booking.server.ts", "utf8");
  assert.match(sheetStore, /CNY_BOOKING_SHEET_WEBHOOK_URL/);
  assert.match(sheetStore, /CNY_BOOKING_SHEET_SECRET/);
  assert.match(sheetStore, /AbortSignal\.timeout/);
  assert.doesNotMatch(sheetStore, /script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}/);
  assert.match(server, /createSheetStore\(\)/);
  // Production never falls back to the in-memory demo store.
  assert.match(server, /VERCEL_ENV === "production"\) return null/);
  // The script refuses a wrong secret, saves the row before emailing, and keeps the row if email fails.
  assert.match(script, /body\.secret !== secret/);
  assert.match(script, /appendRow[\s\S]*notify_\(record/);
  assert.match(script, /MailApp\.sendEmail/);
  assert.match(script, /'Requests'/);
  assert.match(script, /'Summary'/);
  assert.match(script, /LockService/);
});

test("the homepage CNY booking slide shares the booking switch and links to /cnybooking", () => {
  const slide = settings.heroSlide;
  assert.equal(slide.href, "/cnybooking");
  assert.equal(slide.poster, true);
  assert.equal(slide.width, 1080);
  assert.equal(slide.height, 1350);
  assert.ok(existsSync(`public${slide.src}`));
  for (const language of ["en", "zh", "ms"]) {
    assert.ok(slide.alt[language].length > 20, `alt ${language}`);
    assert.ok(slide.slogan[language].length > 5, `slogan ${language}`);
  }
  const hero = readFileSync("components/home/HomeHero.tsx", "utf8");
  const slideshow = readFileSync("components/home/HomeHeroSlideshow.tsx", "utf8");
  const styles = readFileSync("components/home/HomeHero.module.css", "utf8");
  // First slide only while the switch is on, so Production never links to a 404.
  assert.match(hero, /NEXT_PUBLIC_CNY_BOOKING_OPEN === "true"[\s\S]*?\[cnyBookingSlide, \.\.\.homepage\.heroImages\]/);
  assert.match(nextConfig, /NEXT_PUBLIC_CNY_BOOKING_OPEN/);
  assert.match(slideshow, /image\.href/);
  assert.match(slideshow, /tabIndex=\{active \? 0 : -1\}/);
  assert.match(styles, /\.posterImage\s*\{\s*object-fit:\s*contain/);
  assert.match(styles, /data-poster="true"\]\s*\.mobileOverlayCopy/);
  // Customers cannot tell a picture is tappable: a real label sits over the poster's round button.
  for (const language of ["en", "zh", "ms"]) {
    assert.ok(slide.cta[language].length >= 4, `cta ${language}`);
  }
  assert.match(slideshow, /image\.cta/);
  assert.match(slideshow, /posterCta/);
  assert.match(styles, /\.posterCta\s*\{/);
  assert.match(styles, /prefers-reduced-motion[\s\S]*?\.posterCta::after/);
  // next.config repeats the switch rule; it must agree with isBookingEnabled.
  assert.match(nextConfig, /environment === "production"\) return flag\.productionEnabled === true/);
  assert.match(nextConfig, /environment === "preview"\) return flag\.previewEnabled === true/);
  assert.match(nextConfig, /return flag\.developmentEnabled === true/);
  // Hidden in Production only while the flag is off.
  assert.equal(typeof settings.featureFlag.productionEnabled, "boolean");
});

test("WhatsApp hand-off message carries date, time, services, people and the ticket", async () => {
  const { buildWhatsappMessage, buildWhatsappLink } = await import("../lib/cny-booking.mjs");
  for (const language of ["en", "zh"]) {
    const labels = settings.copy[language].whatsappMessage;
    for (const key of ["intro", "reference", "name", "whatsapp", "customerType", "services", "people", "dates", "ticket", "closing"]) {
      assert.ok(labels[key]?.length > 0, `${language}.${key}`);
    }
    assert.ok(settings.copy[language].whatsappSendCta.length > 5);
    assert.ok(settings.copy[language].whatsappSendNote.length > 20);
  }
  const labels = settings.copy.en.whatsappMessage;
  const message = buildWhatsappMessage(
    {
      reference: "CNY-AB12CD",
      name: "Mei Ling",
      customerType: "I am a new customer",
      services: ["Manicure", "Nail art"],
      people: 2,
      choices: [{ date: "Sat 13 Feb", time: "2:00 PM" }, { date: "Mon 15 Feb", time: "11:00 AM" }],
      ticketCode: "ABCD-EFGH",
    },
    labels,
  );
  assert.match(message, /Manicure, Nail art/);
  assert.match(message, /People: 2/);
  assert.match(message, /Sat 13 Feb 2:00 PM \/ Mon 15 Feb 11:00 AM/);
  assert.match(message, /ABCD-EFGH/);
  const without = buildWhatsappMessage(
    { reference: "R", name: "N", customerType: "C", services: ["A"], people: 1, choices: [{ date: "d", time: "t" }] },
    labels,
  );
  assert.doesNotMatch(without, /Lucky Draw ticket/);
  const link = buildWhatsappLink("+60 16-212 1332", message);
  assert.match(link, /^https:\/\/wa\.me\/60162121332\?text=/);
  assert.equal(decodeURIComponent(link.split("?text=")[1]), message);
  // The component builds the link from the shop's own number.
  const component = readFileSync("components/cny/CnyBookingRequest.tsx", "utf8");
  assert.match(component, /buildWhatsappLink\(siteConfig\.whatsappNumber/);
  assert.match(component, /success\.whatsappLink/);
});

test("WhatsApp-only delivery: the page stores nothing and hands the request to the shop WhatsApp", () => {
  assert.equal(settings.delivery, "whatsapp");
  const component = readFileSync("components/cny/CnyBookingRequest.tsx", "utf8");
  const page = readFileSync("app/cnybooking/page.tsx", "utf8");
  assert.doesNotMatch(component, /getBookingStore|saveRequest/, "the form saves nothing");
  assert.match(component, /window\.open\(whatsappLink/);
  assert.match(component, /generateReference\(window\.crypto\.getRandomValues/);
  assert.match(page, /getAvailabilityStore\(\)/);
  for (const language of ["en", "zh"]) {
    const copy = settings.copy[language];
    for (const key of ["whatsapp", "ticketRequested"]) assert.ok(copy.whatsappMessage[key].length > 0, `${language}.${key}`);
    assert.ok(copy.ticketPending.length > 20);
    // The success screen must not claim the team already has the request.
    assert.doesNotMatch(copy.successTitle, /received|已收到/i);
  }
});

test("Early Bird block uses the CNY decoration pack: files exist, decorative, no prize products", () => {
  const component = readFileSync("components/cny/CnyBookingRequest.tsx", "utf8");
  for (const key of ["goat-hero", "bags-cluster", "ticket-blank", "corner-blossom", "clouds-strip"]) {
    const image = settings.art[key];
    assert.ok(image && existsSync(`public${image.src}`), key);
    assert.ok(image.width > 0 && image.height > 0);
    assert.match(component, new RegExp(`art\\["${key}"\\]`));
  }
  // Decorative images are hidden from screen readers and never block taps.
  assert.equal((component.match(/aria-hidden="true"/g) ?? []).length >= 5, true);
  const css = readFileSync("components/cny/CnyBookingRequest.module.css", "utf8");
  for (const cls of ["blossom", "goat", "clouds", "bags"]) {
    assert.match(css, new RegExp(`\\.${cls}\\s*\\{[^}]*pointer-events:\\s*none`), cls);
  }
});

test("email copy is sent first, WhatsApp opens after the email answered", () => {
  const source = readFileSync(new URL("../components/cny/CnyBookingRequest.tsx", import.meta.url), "utf8");
  const fetchAt = source.indexOf('fetch("/api/cny/booking/request"');
  const openAt = source.indexOf("window.open(whatsappLink");
  assert.ok(fetchAt > 0 && openAt > fetchAt, "email request must come before opening WhatsApp");
  assert.match(source, /AbortController/);
  assert.match(source, /email: "pending"/);
  for (const language of ["en", "zh"]) {
    const copy = settings.copy[language];
    for (const key of ["savingNote", "savedNote", "saveFailedNote"]) assert.ok(copy[key].length > 5, key);
  }
});
