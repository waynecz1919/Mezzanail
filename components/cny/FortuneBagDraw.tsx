"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/providers";
import settings from "@/config/cny-lucky-fortune-bag.json";
import { buildHighlightPlan, getDrawResult, type DemoState } from "@/lib/cny-lucky-fortune-bag-demo.mjs";
import styles from "./FortuneBagDraw.module.css";

type Phase = "ready" | "drawing" | "await-open" | "opening" | "result" | "used" | "expired" | "invalid";
type PrizeIcon = { src: string; width: number; height: number };
const prizeIcons = settings.prizeIcons as Record<string, PrizeIcon>;
const DEMO_TOKEN = "CNY2027_DEMO_ONLY";

type Props = {
  initialState: DemoState;
  isDemo: boolean;
};

export function FortuneBagDraw({ initialState, isDemo }: Props) {
  const { locale } = useLanguage();
  const copy = settings.copy[locale];
  const [phase, setPhase] = useState<Phase>(initialState);
  const [selectedBagIndex, setSelectedBagIndex] = useState<number | null>(null);
  const [result, setResult] = useState(() => initialState === "result" ? getDrawResult(DEMO_TOKEN) : null);
  const [insideOpen, setInsideOpen] = useState(false);
  const [activePrizeType, setActivePrizeType] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const timerRef = useRef<number | null>(null);
  const openBagButtonRef = useRef<HTMLButtonElement>(null);
  const doneButtonRef = useRef<HTMLButtonElement>(null);
  const rulesCloseButtonRef = useRef<HTMLButtonElement>(null);
  const rulesTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    if (phase === "await-open") openBagButtonRef.current?.focus();
    if (phase === "result") doneButtonRef.current?.focus();
  }, [phase]);

  useEffect(() => {
    if (rulesOpen) rulesCloseButtonRef.current?.focus();
  }, [rulesOpen]);

  const startDraw = () => {
    if (!isDemo || initialState !== "ready" || phase !== "ready") return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      setResult(getDrawResult(DEMO_TOKEN));
      setPhase("result");
      return;
    }

    const plan = buildHighlightPlan();
    setPhase("drawing");
    setAnnouncement(copy.drawing);
    let stepIndex = 0;

    const advance = () => {
      const step = plan[stepIndex];
      setSelectedBagIndex(step.bagIndex);
      if (stepIndex === plan.length - 1) {
        setPhase("await-open");
        setAnnouncement(copy.selectedBagAnnouncement);
        return;
      }
      stepIndex += 1;
      timerRef.current = window.setTimeout(advance, step.delayMs);
    };

    advance();
  };

  const openSelectedBag = () => {
    if (phase !== "await-open") return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      setResult(getDrawResult(DEMO_TOKEN));
      setPhase("result");
      return;
    }

    setPhase("opening");
    timerRef.current = window.setTimeout(() => {
      setResult(getDrawResult(DEMO_TOKEN));
      setPhase("result");
    }, 420);
  };

  const finishDraw = () => {
    if (phase !== "result") return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setPhase("used");
    setAnnouncement(copy.usedAfterDone);

    const query = new URLSearchParams(window.location.search);
    query.set("demo", "used");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${query.toString()}`);
  };

  const closeRules = () => {
    setRulesOpen(false);
    rulesTriggerRef.current?.focus();
  };

  const isReady = phase === "ready" && initialState === "ready" && isDemo;
  const statusMessage = phase === "used"
    ? (initialState === "used" ? copy.usedTitle : copy.usedAfterDone)
    : phase === "expired"
      ? copy.expiredTitle
      : phase === "invalid"
        ? copy.invalidTitle
        : null;
  const localeClass = locale === "zh" ? styles.chinese : locale === "ms" ? styles.malay : "";

  return (
    <main className={`${styles.page} ${localeClass}`} lang={locale === "zh" ? "zh-CN" : locale}>
      <div className={styles.decorations} aria-hidden="true">
        <Image className={`${styles.lantern} ${styles.leftLantern}`} src={settings.assets.lantern.src} width={settings.assets.lantern.width} height={settings.assets.lantern.height} alt="" loading="lazy" sizes="72px" />
        <Image className={`${styles.lantern} ${styles.rightLantern}`} src={settings.assets.lantern.src} width={settings.assets.lantern.width} height={settings.assets.lantern.height} alt="" loading="lazy" sizes="72px" />
        <Image className={`${styles.blossoms} ${styles.leftBlossoms}`} src={settings.assets.blossoms.src} width={settings.assets.blossoms.width} height={settings.assets.blossoms.height} alt="" loading="lazy" sizes="180px" />
        <Image className={`${styles.blossoms} ${styles.rightBlossoms}`} src={settings.assets.blossoms.src} width={settings.assets.blossoms.width} height={settings.assets.blossoms.height} alt="" loading="lazy" sizes="180px" />
      </div>

      <div className={styles.pageContent}>
        <header className={styles.topBar}>
          <Image
            className={styles.wordmark}
            src={settings.assets.logo.src}
            width={settings.assets.logo.width}
            height={settings.assets.logo.height}
            alt="Mezzanail Nail Studio"
            priority
            sizes="220px"
          />
          {isDemo && <span className={styles.demoBadge}>{copy.demoBadge}</span>}
        </header>

        <section className={styles.titleBanner} aria-labelledby="fortune-draw-title">
          <div className={styles.titleCopy}>
            <p className={styles.yearLabel}>{copy.year}</p>
            <div className={styles.ribbon}>
              <p>{copy.ribbon}</p>
            </div>
            <h1 id="fortune-draw-title">{copy.title}</h1>
            <p className={styles.campaignLabel}>{copy.campaignLabel}</p>
            <p className={styles.campaignPlaceholder}>{settings.campaignNamePlaceholder[locale]}</p>
          </div>
          <Image
            className={styles.goat}
            src={settings.assets.goat.src}
            width={settings.assets.goat.width}
            height={settings.assets.goat.height}
            alt={locale === "zh" ? "新春山羊吉祥物插画" : locale === "ms" ? "Ilustrasi maskot kambing Tahun Baharu Cina" : "Chinese New Year goat mascot illustration"}
            priority
            sizes="(max-width: 640px) 104px, 164px"
          />
        </section>

        {isDemo && <p className={styles.demoNotice}>{copy.demoNotice}</p>}

        {statusMessage && (
          <section className={styles.statusCard} aria-live="polite" aria-atomic="true">
            <h2>{statusMessage}</h2>
          </section>
        )}

        <div className={styles.gameLayout}>
          <section className={styles.drawColumn} aria-labelledby="bag-wall-heading">
            <div className={styles.wallHeading}>
              <div>
                <h2 id="bag-wall-heading">{copy.wallHeading}</h2>
                <p>{copy.wallDescription}</p>
              </div>
              <span className={styles.bagCount} aria-hidden="true">50</span>
            </div>

            <div className={styles.wallFrame}>
              <div className={styles.bagWall} role="img" aria-label={copy.wallAccessibleName}>
                {Array.from({ length: 50 }, (_, index) => (
                  <div
                    className={`${styles.bagCell} ${selectedBagIndex === index ? styles.selectedBag : ""} ${phase === "opening" && selectedBagIndex === index ? styles.openingBagCell : ""}`}
                    key={index}
                    aria-hidden="true"
                  >
                    <Image
                      src={settings.assets.bag.src}
                      alt=""
                      width={settings.assets.bag.width}
                      height={settings.assets.bag.height}
                      sizes="(max-width: 640px) 58px, 70px"
                    />
                  </div>
                ))}
              </div>
              <div className={styles.wallFooter} aria-hidden="true" />
            </div>

            <p className={styles.liveAnnouncement} aria-live="polite" aria-atomic="true">{announcement}</p>
            <div className={styles.drawActions}>
              <button className={styles.drawButton} type="button" onClick={startDraw} disabled={!isReady}>
                <span>{phase === "drawing" ? copy.drawing : copy.drawNow}</span>
              </button>
              <p className={styles.oneTimeLine}>{copy.oneTimeLine}</p>
            </div>
          </section>

          <aside className={styles.sidePanel}>
            <section className={styles.infoCard} aria-labelledby="how-to-play-heading">
              <h2 className={styles.cardHeading} id="how-to-play-heading">{copy.howToPlay}</h2>
              <ol className={styles.stepsList}>
                {copy.steps.map((step, index) => {
                  const icon = settings.steps[index];
                  return (
                    <li className={styles.stepItem} key={step.title}>
                      <Image src={icon.icon} width={icon.width} height={icon.height} alt="" loading="lazy" sizes="32px" />
                      <div>
                        <h3>{step.title}</h3>
                        <p>{step.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className={styles.infoCard} aria-labelledby="prizes-heading">
              <h2 className={styles.cardHeading} id="prizes-heading">{copy.prizesInclude}</h2>
              <button
                className={styles.insideToggle}
                type="button"
                aria-expanded={insideOpen}
                aria-controls="prize-types-panel"
                onClick={() => setInsideOpen((open) => !open)}
              >
                <span>{copy.whatCouldBeInside}</span>
              </button>
              {insideOpen && (
                <div className={styles.prizePanel} id="prize-types-panel">
                  <p className={styles.panelHint}>{copy.selectPrizeType}</p>
                  <ul className={styles.prizeTypes}>
                    {copy.prizeTypes.map((prize) => {
                      const icon = prizeIcons[prize.id];
                      return (
                        <li key={prize.id}>
                          <button
                            className={`${styles.prizeTypeButton} ${activePrizeType === prize.id ? styles.prizeTypeActive : ""}`}
                            type="button"
                            aria-expanded={activePrizeType === prize.id}
                            onClick={() => setActivePrizeType((current) => current === prize.id ? null : prize.id)}
                          >
                            <Image src={icon.src} width={icon.width} height={icon.height} alt="" loading="lazy" sizes="28px" />
                            <span>{prize.label}</span>
                          </button>
                          {activePrizeType === prize.id && <p className={styles.prizeDescription}>{prize.description}</p>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <button className={styles.rulesButton} ref={rulesTriggerRef} type="button" onClick={() => setRulesOpen(true)}>
                {copy.viewFullRules}
              </button>
            </section>
          </aside>
        </div>
      </div>

      {(phase === "await-open" || phase === "opening") && selectedBagIndex !== null && (
        <div className={styles.modalBackdrop}>
          <section className={`${styles.openBagDialog} ${phase === "opening" ? styles.openingAnimation : ""}`} role="dialog" aria-modal="true" aria-labelledby="open-bag-title" tabIndex={-1} onKeyDown={(event) => { if (event.key === "Tab") { event.preventDefault(); openBagButtonRef.current?.focus(); } }}>
            <Image
              src={phase === "opening" ? settings.assets.openBag.src : settings.assets.bag.src}
              alt=""
              width={phase === "opening" ? settings.assets.openBag.width : settings.assets.bag.width}
              height={phase === "opening" ? settings.assets.openBag.height : settings.assets.bag.height}
              priority
              sizes="132px"
            />
            {phase === "await-open" && <>
              <h2 id="open-bag-title">{copy.tapToOpen}</h2>
              <button className={styles.openBagButton} ref={openBagButtonRef} type="button" onClick={openSelectedBag}>{copy.openBag}</button>
            </>}
            {phase === "opening" && <p id="open-bag-title" className={styles.openingText}>{copy.drawing}</p>}
          </section>
        </div>
      )}

      {phase === "result" && result && (
        <div className={styles.modalBackdrop}>
          <section className={styles.resultDialog} role="dialog" aria-modal="true" aria-labelledby="result-title" tabIndex={-1} onKeyDown={(event) => { if (event.key === "Tab") { event.preventDefault(); doneButtonRef.current?.focus(); } }}>
            <p className={styles.resultKicker}>{copy.resultTitle}</p>
            <h2 id="result-title">{copy.prizeName}</h2>
            <p className={styles.resultType}>{copy.prizeType}</p>
            <dl className={styles.resultDetails}>
              <div><dt>{copy.referenceCodeLabel}</dt><dd>{result.referenceCode}</dd></div>
              <div><dt>{copy.validityLabel}</dt><dd>{copy.demoValidity}</dd></div>
            </dl>
            <p className={styles.showScreen}>{copy.showThisScreen}</p>
            <p className={styles.resultDemoNote}>{copy.demoResultNote}</p>
            <button className={styles.doneButton} ref={doneButtonRef} type="button" onClick={finishDraw}>{copy.done}</button>
          </section>
        </div>
      )}

      {rulesOpen && (
        <div className={styles.modalBackdrop}>
          <section className={styles.rulesDialog} role="dialog" aria-modal="true" aria-labelledby="rules-title" tabIndex={-1} onKeyDown={(event) => { if (event.key === "Escape") closeRules(); if (event.key === "Tab") { event.preventDefault(); rulesCloseButtonRef.current?.focus(); } }}>
            <div className={styles.dialogHeading}>
              <h2 id="rules-title">{copy.rulesTitle}</h2>
              <button className={styles.closeButton} ref={rulesCloseButtonRef} type="button" onClick={closeRules}>{copy.close}</button>
            </div>
            <ol className={styles.rulesList}>{copy.rules.map((rule) => <li key={rule}>{rule}</li>)}</ol>
            <p className={styles.rulesPlaceholder}>{copy.demoNotice}</p>
          </section>
        </div>
      )}

      <span className={styles.srOnly} aria-live="polite" aria-atomic="true">{statusMessage ?? ""}</span>
    </main>
  );
}
