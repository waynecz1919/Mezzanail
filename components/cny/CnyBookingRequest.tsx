"use client";

import Image from "next/image";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { useLanguage } from "@/components/providers";
import settings from "@/config/cny-booking.json";
import {
  buildMonthGrid,
  formatSlotTime,
  listSlotTimes,
  listWindowDates,
  validateRequest,
  weekdayIndex,
  type BookingSeason,
  type DayLevel,
  type DayStatus,
  buildWhatsappLink,
  generateReference,
  buildWhatsappMessage,
} from "@/lib/cny-booking.mjs";
import { siteConfig } from "@/lib/site";
import styles from "./CnyBookingRequest.module.css";

type Language = "en" | "zh";
type Availability = Record<string, DayStatus>;
type Choice = { date: string; time: string };
type SuccessState = {
  name: string;
  reference: string;
  ticketRequested: boolean;
  whatsappLink: string;
  // Office copy email, sent first: the team has the request even if the customer never presses Send.
  email: "pending" | "sent" | "failed";
};

const season = settings.season as BookingSeason;
// Empty until Chinese New Year artwork is supplied; typed here so an empty list still compiles.
type ArtImage = { src: string; width: number; height: number };
const art = settings.art as Record<"goat-hero" | "bags-cluster" | "ticket-blank" | "corner-blossom" | "clouds-strip", ArtImage>;
const prizeImages = settings.prizeImages as { src: string; width: number; height: number }[];
const SLOT_TIMES = listSlotTimes(season);
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const LEVEL_CLASS: Record<DayLevel, string> = {
  available: styles.dayAvailable,
  filling: styles.dayFilling,
  few: styles.dayFew,
  full: styles.dayFull,
  closed: styles.dayClosed,
};

function cx(...names: (string | false | null | undefined)[]) {
  return names.filter(Boolean).join(" ");
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

function monthsInWindow() {
  const seen: { year: number; month: number }[] = [];
  for (const date of listWindowDates(season)) {
    const [year, month] = date.split("-").map(Number);
    if (!seen.some((entry) => entry.year === year && entry.month === month - 1)) {
      seen.push({ year, month: month - 1 });
    }
  }
  return seen;
}

type Props = {
  availability: Availability | null;
  ticketOpen: boolean;
  previewNotice: boolean;
};

export default function CnyBookingRequest({ availability, ticketOpen, previewNotice }: Props) {
  const { locale, setLocale } = useLanguage();
  const language: Language = locale === "zh" ? "zh" : "en";
  const copy = settings.copy[language];

  const [services, setServices] = useState<string[]>([]);
  const [people, setPeople] = useState(1);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [customerType, setCustomerType] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<SuccessState | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const months = useMemo(monthsInWindow, []);
  const windowDates = useMemo(() => new Set(listWindowDates(season)), []);
  const atMaxDates = choices.length >= season.maxDatesPerRequest;

  const dateLabel = (date: string) => {
    const [, month, day] = date.split("-").map(Number);
    const weekday = copy.weekdays[weekdayIndex(date)];
    return language === "zh"
      ? `${month} 月 ${day} 日（周${weekday}）`
      : `${weekday} ${day} ${MONTH_SHORT[month - 1]}`;
  };

  const setLanguage = (next: Language) => setLocale(next);

  const toggleService = (id: string) => {
    setServices((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
    setErrors((current) => ({ ...current, services: "" }));
  };

  const toggleDate = (date: string) => {
    setChoices((current) => {
      if (current.some((choice) => choice.date === date)) {
        return current.filter((choice) => choice.date !== date);
      }
      if (current.length >= season.maxDatesPerRequest) return current;
      return [...current, { date, time: "" }].sort((a, b) => (a.date < b.date ? -1 : 1));
    });
    setErrors((current) => ({ ...current, dates: "", times: "" }));
  };

  const setTime = (date: string, time: string) => {
    setChoices((current) => current.map((choice) => (choice.date === date ? { ...choice, time } : choice)));
    setErrors((current) => ({ ...current, times: "" }));
  };

  const scrollToFirstError = (keys: string[]) => {
    const order = ["services", "people", "dates", "times", "customerType", "name", "whatsapp", "acceptTerms", "consent"];
    const first = order.find((key) => keys.includes(key));
    if (!first) return;
    window.requestAnimationFrame(() => {
      document.getElementById(`field-${first}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  function onSubmit(event: FormEvent) {
    event.preventDefault();

    const payload = { services, people, choices, customerType, name, whatsapp, consent, acceptTerms };
    const local = validateRequest(payload, {
      season,
      services: settings.services,
      customerTypes: settings.customerTypes,
      levels: availability ?? {},
    });
    if (!local.ok) {
      setErrors(local.errors);
      scrollToFirstError(Object.keys(local.errors));
      return;
    }

    setErrors({});
    // Bots fill the hidden field; they get the normal-looking screen and nothing opens.
    const reference = generateReference(window.crypto.getRandomValues(new Uint8Array(6)));
    const serviceLabels = local.value.services.map((id) => {
      const entry = settings.services.find((service) => service.id === id);
      return entry ? entry[language] : id;
    });
    const typeEntry = settings.customerTypes.find((type) => type.id === local.value.customerType);
    const message = buildWhatsappMessage(
      {
        reference,
        name: local.value.name,
        phone: local.value.phone,
        customerType: typeEntry ? typeEntry[language] : local.value.customerType,
        services: serviceLabels,
        people: local.value.people,
        choices: local.value.choices.map((choice) => ({
          date: dateLabel(choice.date),
          time: formatSlotTime(choice.time),
        })),
        ticketCode: ticketOpen ? copy.whatsappMessage.ticketRequested : null,
      },
      copy.whatsappMessage,
    );
    const whatsappLink = buildWhatsappLink(siteConfig.whatsappNumber, message);
    setSuccess({
      name: local.value.name,
      reference,
      ticketRequested: ticketOpen,
      whatsappLink,
      email: "pending",
    });
    // Email first: the server emails a PDF copy to the company inbox, so the team has the request
    // even if the customer closes WhatsApp without pressing Send. WhatsApp opens once the email
    // answered (or after 8 seconds), and the green button below is there if the phone blocked it.
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    fetch("/api/cny/booking/request", {
      method: "POST",
      keepalive: true,
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, reference, language, website }),
    })
      .then((response) => response.ok)
      .catch(() => false)
      .then((saved) => {
        window.clearTimeout(timer);
        setSuccess((current) =>
          current && current.reference === reference ? { ...current, email: saved ? "sent" : "failed" } : current,
        );
        if (!website) window.open(whatsappLink, "_blank", "noopener");
      });
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function startOver() {
    setSuccess(null);
    setServices([]);
    setPeople(1);
    setChoices([]);
    setCustomerType("");
    setName("");
    setWhatsapp("");
    setAcceptTerms(false);
    setConsent(false);
    setErrors({});
  }

  const errorText = (key: string) => {
    const code = errors[key];
    if (!code) return null;
    const table = copy.errors as Record<string, string>;
    return table[code] ?? copy.errors.generic;
  };

  const peopleLabel = (n: number) => fill(n === 1 ? copy.personOne : copy.personMany, { n });

  return (
    <div className={cx(styles.page, language === "zh" && styles.zh)} ref={topRef}>
      {previewNotice && (
        <div className={styles.previewBar} role="note">
          PREVIEW · demo availability, nothing is saved
        </div>
      )}

      <header className={styles.header}>
        <Image
          className={styles.logo}
          src={siteConfig.logoPath}
          alt="Mezzanail Nail Studio"
          width={3456}
          height={1152}
          priority
        />
        <div className={styles.langToggle} role="group" aria-label={copy.language}>
          <button
            type="button"
            className={cx(styles.langButton, language === "en" && styles.langActive)}
            aria-pressed={language === "en"}
            onClick={() => setLanguage("en")}
          >
            EN
          </button>
          <button
            type="button"
            className={cx(styles.langButton, language === "zh" && styles.langActive)}
            aria-pressed={language === "zh"}
            onClick={() => setLanguage("zh")}
          >
            中文
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.hero}>
          <p className={styles.eyebrow}>{copy.eyebrow}</p>
          <h1 className={styles.title}>{copy.title}</h1>
          <p className={styles.intro}>{copy.intro}</p>

          {success ? null : ticketOpen ? (
            <>
              <div className={styles.earlyBird}>
                <Image
                  className={styles.blossom}
                  src={art["corner-blossom"].src}
                  width={art["corner-blossom"].width}
                  height={art["corner-blossom"].height}
                  alt=""
                  aria-hidden="true"
                  sizes="160px"
                />
                <div className={styles.ticketArt}>
                  <Image
                    className={styles.ticketImage}
                    src={art["ticket-blank"].src}
                    width={art["ticket-blank"].width}
                    height={art["ticket-blank"].height}
                    alt=""
                    aria-hidden="true"
                    priority
                    sizes="(max-width: 640px) 92vw, 560px"
                  />
                  <div className={styles.ticketText}>
                    <p className={styles.artKicker}>{copy.ticketKicker}</p>
                    <p className={styles.artTitle}>{copy.ticketTitle}</p>
                  </div>
                </div>
                <div className={styles.earlyRow}>
                  <Image
                    className={styles.goat}
                    src={art["goat-hero"].src}
                    width={art["goat-hero"].width}
                    height={art["goat-hero"].height}
                    alt=""
                    aria-hidden="true"
                    sizes="(max-width: 640px) 38vw, 200px"
                  />
                  <p className={styles.earlyBody}>{copy.ticketBody}</p>
                </div>
                <Image
                  className={styles.clouds}
                  src={art["clouds-strip"].src}
                  width={art["clouds-strip"].width}
                  height={art["clouds-strip"].height}
                  alt=""
                  aria-hidden="true"
                  sizes="(max-width: 640px) 80vw, 420px"
                />
                <Image
                  className={styles.bags}
                  src={art["bags-cluster"].src}
                  width={art["bags-cluster"].width}
                  height={art["bags-cluster"].height}
                  alt=""
                  aria-hidden="true"
                  sizes="(max-width: 640px) 70vw, 340px"
                />
              </div>
              {prizeImages.length > 0 ? (
              <div className={styles.prizes}>
                <p className={styles.prizeKicker}>{copy.prizeKicker}</p>
                <ul className={styles.prizeGrid}>
                  {prizeImages.map((image) => (
                    <li key={image.src} className={styles.prizeTile}>
                      <Image src={image.src} alt="" width={image.width} height={image.height} sizes="(max-width: 640px) 30vw, 200px" />
                    </li>
                  ))}
                </ul>
                <p className={styles.prizeNote}>{copy.prizeNote}</p>
              </div>
              ) : null}
            </>
          ) : (
            <p className={styles.ticketClosed}>{copy.ticketAfterDeadline}</p>
          )}
        </section>

        {success ? (
          <section className={styles.success} aria-live="polite">
            <h2 className={styles.successTitle}>{copy.successTitle}</h2>
            <p className={styles.successBody}>{fill(copy.successBody, { name: success.name })}</p>

            {success.ticketRequested ? <p className={styles.ticketClosed}>{copy.ticketPending}</p> : null}

            <p className={styles.reference}>
              <span>{copy.referenceLabel}</span>
              <strong>{success.reference}</strong>
            </p>

            {success.email === "failed" ? (
              <p className={styles.formError} role="alert">{copy.saveFailedNote}</p>
            ) : (
              <p className={styles.whatsappNote}>
                {success.email === "pending" ? copy.savingNote : copy.savedNote}
              </p>
            )}
            <p className={styles.whatsappNote}>{copy.whatsappSendNote}</p>
            <div className={styles.successActions}>
              <a className={styles.whatsappButton} href={success.whatsappLink} target="_blank" rel="noopener noreferrer">
                {copy.whatsappSendCta}
              </a>
              <button type="button" className={styles.linkButton} onClick={startOver}>
                {copy.sendAnother}
              </button>
            </div>
          </section>
        ) : availability === null ? (
          <p className={styles.formError} role="alert">{copy.errors.unavailable}</p>
        ) : (
          <form className={styles.form} onSubmit={onSubmit} noValidate>
            <p className={styles.notice}>{copy.requestNotice}</p>

            <fieldset className={styles.step} id="field-services">
              <legend className={styles.stepTitle}>
                <span className={styles.stepNumber}>1</span>
                {copy.stepServices}
              </legend>
              <p className={styles.stepHint}>{copy.stepServicesHint}</p>
              <div className={styles.chips}>
                {settings.services.map((service) => {
                  const on = services.includes(service.id);
                  return (
                    <button
                      key={service.id}
                      type="button"
                      className={cx(styles.chip, on && styles.chipOn)}
                      aria-pressed={on}
                      onClick={() => toggleService(service.id)}
                    >
                      {service[language]}
                    </button>
                  );
                })}
              </div>
              {errorText("services") && <p className={styles.fieldError}>{errorText("services")}</p>}
            </fieldset>

            <fieldset className={styles.step} id="field-people">
              <legend className={styles.stepTitle}>
                <span className={styles.stepNumber}>2</span>
                {copy.stepPeople}
              </legend>
              <div className={styles.stepper}>
                <button
                  type="button"
                  className={styles.stepperButton}
                  aria-label="−"
                  disabled={people <= 1}
                  onClick={() => setPeople((n) => Math.max(1, n - 1))}
                >
                  −
                </button>
                <output className={styles.stepperValue} aria-live="polite">{peopleLabel(people)}</output>
                <button
                  type="button"
                  className={styles.stepperButton}
                  aria-label="+"
                  disabled={people >= season.maxPeoplePerRequest}
                  onClick={() => setPeople((n) => Math.min(season.maxPeoplePerRequest, n + 1))}
                >
                  +
                </button>
              </div>
              {errorText("people") && <p className={styles.fieldError}>{errorText("people")}</p>}
            </fieldset>

            <fieldset className={styles.step} id="field-dates">
              <legend className={styles.stepTitle}>
                <span className={styles.stepNumber}>3</span>
                {copy.stepDates}
              </legend>
              <p className={styles.stepHint}>{copy.stepDatesHint}</p>

              <ul className={styles.legend} aria-hidden="true">
                {(["available", "filling", "few", "full", "closed"] as DayLevel[]).map((level) => (
                  <li key={level}>
                    <i className={cx(styles.legendDot, LEVEL_CLASS[level])} />
                    {copy[`legend${level[0].toUpperCase()}${level.slice(1)}` as "legendAvailable"]}
                  </li>
                ))}
              </ul>

              <div className={styles.months}>
                {months.map(({ year, month }) => (
                  <div key={`${year}-${month}`} className={styles.month}>
                    <h3 className={styles.monthTitle}>
                      {language === "zh" ? `${year} 年 ${month + 1} 月` : `${MONTH_LONG[month]} ${year}`}
                    </h3>
                    <div className={styles.weekdays} aria-hidden="true">
                      {copy.weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
                    </div>
                    <div className={styles.grid}>
                      {buildMonthGrid(year, month).map((date, index) => {
                        if (!date) return <span key={`blank-${index}`} />;
                        const day = Number(date.slice(8));
                        const status = windowDates.has(date) ? availability[date] : undefined;
                        if (!status) {
                          return <span key={date} className={cx(styles.day, styles.dayOutside)}>{day}</span>;
                        }
                        const chosen = choices.some((choice) => choice.date === date);
                        const blocked = !status.selectable || (atMaxDates && !chosen);
                        const statusWord = (copy.dayStatus as Record<string, string>)[status.level];
                        return (
                          <button
                            key={date}
                            type="button"
                            className={cx(styles.day, LEVEL_CLASS[status.level], chosen && styles.dayChosen, blocked && !chosen && styles.dayBlocked)}
                            disabled={blocked && !chosen}
                            aria-pressed={chosen}
                            aria-label={`${dateLabel(date)}, ${statusWord}`}
                            onClick={() => toggleDate(date)}
                          >
                            {day}
                            {chosen && <span className={styles.dayTick} aria-hidden="true">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              {errorText("dates") && <p className={styles.fieldError}>{errorText("dates")}</p>}
            </fieldset>

            <fieldset className={styles.step} id="field-times">
              <legend className={styles.stepTitle}>
                <span className={styles.stepNumber}>4</span>
                {copy.stepTimes}
              </legend>
              <p className={styles.stepHint}>{copy.stepTimesHint}</p>
              {choices.length === 0 ? (
                <p className={styles.placeholder}>{copy.pickDateFirst}</p>
              ) : (
                <div className={styles.timeRows}>
                  {choices.map((choice, index) => (
                    <label key={choice.date} className={styles.timeRow}>
                      <span>{fill(copy.selectedDate, { n: index + 1 })} · {dateLabel(choice.date)}</span>
                      <select value={choice.time} onChange={(event) => setTime(choice.date, event.target.value)}>
                        <option value="">—</option>
                        {SLOT_TIMES.map((time) => (
                          <option key={time} value={time}>{formatSlotTime(time)}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              )}
              {errorText("times") && <p className={styles.fieldError}>{errorText("times")}</p>}
            </fieldset>

            <fieldset className={styles.step} id="field-customerType">
              <legend className={styles.stepTitle}>
                <span className={styles.stepNumber}>5</span>
                {copy.stepCustomer}
              </legend>
              <div className={styles.radioRow}>
                {settings.customerTypes.map((type) => (
                  <label key={type.id} className={cx(styles.radio, customerType === type.id && styles.radioOn)}>
                    <input
                      type="radio"
                      name="customerType"
                      value={type.id}
                      checked={customerType === type.id}
                      onChange={() => {
                        setCustomerType(type.id);
                        setErrors((current) => ({ ...current, customerType: "" }));
                      }}
                    />
                    {type[language]}
                  </label>
                ))}
              </div>
              {errorText("customerType") && <p className={styles.fieldError}>{errorText("customerType")}</p>}
            </fieldset>

            <fieldset className={styles.step}>
              <legend className={styles.stepTitle}>
                <span className={styles.stepNumber}>6</span>
                {copy.stepDetails}
              </legend>
              <div className={styles.field} id="field-name">
                <label htmlFor="cny-name">{copy.name}</label>
                <input
                  id="cny-name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(event) => { setName(event.target.value); setErrors((c) => ({ ...c, name: "" })); }}
                />
                {errorText("name") && <p className={styles.fieldError}>{errorText("name")}</p>}
              </div>
              <div className={styles.field} id="field-whatsapp">
                <label htmlFor="cny-whatsapp">{copy.whatsapp}</label>
                <input
                  id="cny-whatsapp"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={24}
                  placeholder={copy.whatsappHint}
                  value={whatsapp}
                  onChange={(event) => { setWhatsapp(event.target.value); setErrors((c) => ({ ...c, whatsapp: "" })); }}
                />
                {errorText("whatsapp") && <p className={styles.fieldError}>{errorText("whatsapp")}</p>}
              </div>
              {/* Honeypot: hidden from people, filled in by bots. */}
              <div className={styles.honeypot} aria-hidden="true">
                <label htmlFor="cny-website">Website</label>
                <input id="cny-website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
              </div>
            </fieldset>

            <section className={styles.terms} aria-labelledby="cny-terms-title">
              <h2 id="cny-terms-title" className={styles.termsTitle}>{copy.termsTitle}</h2>
              <p className={styles.stepHint}>{copy.termsIntro}</p>
              <ol className={styles.termsList}>
                {copy.terms.map((term) => (
                  <li key={term.id}>
                    <strong>{term.title}</strong>
                    <span>{term.body}</span>
                  </li>
                ))}
              </ol>
            </section>

            <div className={styles.checks}>
              <label className={styles.check} id="field-acceptTerms">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(event) => { setAcceptTerms(event.target.checked); setErrors((c) => ({ ...c, acceptTerms: "" })); }}
                />
                <span>{copy.acceptTerms}</span>
              </label>
              {errorText("acceptTerms") && <p className={styles.fieldError}>{errorText("acceptTerms")}</p>}
              <label className={styles.check} id="field-consent">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => { setConsent(event.target.checked); setErrors((c) => ({ ...c, consent: "" })); }}
                />
                <span>
                  {copy.consent}{" "}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer">{copy.privacyLink}</a>
                </span>
              </label>
              {errorText("consent") && <p className={styles.fieldError}>{errorText("consent")}</p>}
            </div>

            {errors.form && <p className={styles.formError} role="alert">{errorText("form")}</p>}

            <button type="submit" className={styles.submit}>
              {copy.submit}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
