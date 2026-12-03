"use client";

import Image from "next/image";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import drawSettings from "@/config/cny-lucky-fortune-bag-claw.json";
import { fortuneBagClawAssetMap as assets } from "@/config/cny-lucky-fortune-bag-claw-assets";
import {
  buildDemoUrl,
  canStartDemoDraw,
  createBagLayout,
  DRAW_BEAT_SECONDS,
  pickBagUnderClaw,
} from "@/lib/cny-lucky-fortune-bag-claw.mjs";
import type { DemoState, FortuneBag } from "@/lib/cny-lucky-fortune-bag-claw.mjs";
import styles from "./FortuneBagClawDraw.module.css";

type Phase = DemoState | "requesting" | "sweeping" | "dropping" | "carrying" | "landed" | "opening";
type DialogName = "howToPlay" | "prizes" | "rules" | null;
type SampleResult = (typeof drawSettings.sampleResults)[number];
type CustomStyle = CSSProperties & Record<string, string | number | undefined>;

const blessings = [
  "新年快乐",
  "万事如意",
  "羊年大吉",
  "恭喜发财",
  "心想事成",
  "财源广进",
  "吉祥如意",
  "大吉大利",
  "福星高照",
  "步步高升",
  "羊羊得亿",
  "平安喜乐",
];

const blessingPositions = [
  [18, 18], [82, 24], [50, 30], [16, 40], [84, 43], [16, 59],
  [84, 62], [50, 71], [18, 80], [82, 82], [50, 90], [50, 50],
];

function cx(...classNames: Array<string | false | undefined>) {
  return classNames.filter(Boolean).join(" ");
}

function findSampleResult(id: string | null): SampleResult | null {
  if (!id) return null;
  return drawSettings.sampleResults.find((result) => result.id === id) ?? null;
}

function cssVars(values: Record<string, string | number>): CustomStyle {
  return values as CustomStyle;
}

function getBagPictureSource(color: FortuneBag["color"]) {
  return assets.closedBags[color].src;
}

type FortuneBagClawDrawProps = {
  initialState: DemoState;
  demoMode: boolean;
  initialPrizeId: string | null;
};

export default function FortuneBagClawDraw({
  initialState,
  demoMode: initialDemoMode,
  initialPrizeId,
}: FortuneBagClawDrawProps) {
  const layout = useMemo(() => createBagLayout(), []);
  const priorityBagIds = useMemo(
    () => new Set(layout.filter((bag) => bag.grabbable).slice(0, 5).map((bag) => bag.id)),
    [layout],
  );
  const initialResult = findSampleResult(initialPrizeId);
  const [phase, setPhase] = useState<Phase>(initialState);
  const [demoMode, setDemoMode] = useState(initialDemoMode);
  const [drawResult, setDrawResult] = useState<SampleResult | null>(
    initialState === "result" || initialState === "used"
      ? initialResult ?? drawSettings.sampleResults[0]
      : null,
  );
  const [winnerBagId, setWinnerBagId] = useState<string | null>(null);
  const [bagLifted, setBagLifted] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [beatIndex, setBeatIndex] = useState(-1);
  const [clawY, setClawY] = useState(0);
  const [clawClosed, setClawClosed] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [steerValue, setSteerValue] = useState(0);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [expandedPrize, setExpandedPrize] = useState<number | null>(null);
  const [drawError, setDrawError] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [drawStartedState, setDrawStartedState] = useState(initialState !== "ready");

  const stageRef = useRef<HTMLDivElement>(null);
  const clawRef = useRef<HTMLDivElement>(null);
  const bagElements = useRef<Record<string, HTMLDivElement | null>>({});
  const timerIds = useRef<number[]>([]);
  const animationFrameId = useRef<number | null>(null);
  const drawStarted = useRef(initialState !== "ready");
  const audioUnlocked = useRef(false);
  const soundOnRef = useRef(false);
  const moveSoundAt = useRef(0);
  const clawX = useRef(0.5);
  const clawDirection = useRef(1);
  const steer = useRef(0);
  const drawLayout = useRef<"phone" | "pad">("phone");
  const pointerId = useRef<number | null>(null);
  const openingStarted = useRef(false);
  const drawStartAudio = useRef<HTMLAudioElement>(null);
  const bagRevealAudio = useRef<HTMLAudioElement>(null);
  const joystickAudio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const drawStartElement = drawStartAudio.current;
    const bagRevealElement = bagRevealAudio.current;
    const joystickElement = joystickAudio.current;
    if (clawRef.current) clawRef.current.style.setProperty("--claw-x", "50cqw");
    const pauseAudioWhenHidden = () => {
      if (document.hidden) {
        drawStartAudio.current?.pause();
        bagRevealAudio.current?.pause();
        joystickAudio.current?.pause();
      }
    };
    document.addEventListener("visibilitychange", pauseAudioWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", pauseAudioWhenHidden);
      timerIds.current.forEach((timer) => window.clearTimeout(timer));
      timerIds.current = [];
      if (animationFrameId.current !== null) {
        window.cancelAnimationFrame(animationFrameId.current);
      }
      drawStartElement?.pause();
      bagRevealElement?.pause();
      joystickElement?.pause();
    };
  }, []);

  useEffect(() => {
    if (phase !== "sweeping") return;
    let previousTime = 0;
    const move = (time: number) => {
      if (previousTime === 0) previousTime = time;
      const delta = Math.min(40, time - previousTime);
      previousTime = time;
      let next = clawX.current + (clawDirection.current * 0.34 + steer.current * 0.48) * (delta / 1000);
      if (next < 0.12) {
        next = 0.12;
        clawDirection.current = 1;
      } else if (next > 0.88) {
        next = 0.88;
        clawDirection.current = -1;
      }
      clawX.current = next;
      if (clawRef.current) {
        clawRef.current.style.setProperty("--claw-x", (next * 100).toFixed(2) + "cqw");
        clawRef.current.style.setProperty(
          "--claw-angle",
          (clawDirection.current * 3 + steer.current * 5).toFixed(1) + "deg",
        );
      }
      animationFrameId.current = window.requestAnimationFrame(move);
    };
    animationFrameId.current = window.requestAnimationFrame(move);
    return () => {
      if (animationFrameId.current !== null) {
        window.cancelAnimationFrame(animationFrameId.current);
        animationFrameId.current = null;
      }
    };
  }, [phase]);

  function schedule(callback: () => void, milliseconds: number) {
    const timer = window.setTimeout(() => {
      timerIds.current = timerIds.current.filter((activeTimer) => activeTimer !== timer);
      callback();
    }, milliseconds);
    timerIds.current.push(timer);
    return timer;
  }

  function clearTimers() {
    timerIds.current.forEach((timer) => window.clearTimeout(timer));
    timerIds.current = [];
  }

  function replaceDemoUrl(state: DemoState, prizeId: string | null = null) {
    window.history.replaceState(null, "", window.location.pathname + buildDemoUrl(state, prizeId));
  }

  function playSound(audio: HTMLAudioElement | null) {
    if (!soundOnRef.current || !audioUnlocked.current || document.hidden || !audio) return;
    audio.pause();
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
  }

  function playJoystickTick() {
    const now = Date.now();
    if (now - moveSoundAt.current < 160) return;
    moveSoundAt.current = now;
    playSound(joystickAudio.current);
  }

  function updateJoystick(clientX: number, element: HTMLDivElement) {
    if (phase !== "sweeping") return;
    const bounds = element.getBoundingClientRect();
    const position = (clientX - bounds.left) / Math.max(1, bounds.width);
    const next = Math.max(-1, Math.min(1, (position - 0.5) * 2));
    steer.current = next;
    setSteerValue(next);
    playJoystickTick();
  }

  function handlePadPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    audioUnlocked.current = true;
    pointerId.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateJoystick(event.clientX, event.currentTarget);
  }

  function handlePadPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId) return;
    updateJoystick(event.clientX, event.currentTarget);
  }

  function stopJoystick() {
    pointerId.current = null;
    steer.current = 0;
    setSteerValue(0);
  }

  function handlePadKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (phase !== "sweeping" || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    audioUnlocked.current = true;
    const direction = event.key === "ArrowLeft" ? -1 : 1;
    const next = Math.max(-1, Math.min(1, steer.current + direction * 0.35));
    steer.current = next;
    setSteerValue(next);
    playJoystickTick();
  }

  function currentLayoutName(): "phone" | "pad" {
    return window.matchMedia("(min-width: 600px)").matches ? "pad" : "phone";
  }

  function setClawX(percent: number) {
    clawX.current = percent;
    if (clawRef.current) clawRef.current.style.setProperty("--claw-x", percent * 100 + "cqw");
  }

  function revealSampleResult() {
    if (!drawStarted.current || !drawResult || openingStarted.current || phase !== "landed") return;
    openingStarted.current = true;
    setPhase("opening");
    playSound(bagRevealAudio.current);
    if (reduceMotion) {
      setPhase("result");
      return;
    }
    clearTimers();
    DRAW_BEAT_SECONDS.forEach((seconds, index) => {
      schedule(() => {
        setBeatIndex(index);
        playJoystickTick();
      }, seconds * 1000);
    });
    schedule(() => setPhase("result"), 6400);
  }

  function beginClawAnimation() {
    clearTimers();
    const variant = currentLayoutName();
    drawLayout.current = variant;
    setPhase("sweeping");
    setCountdown(5);
    setBeatIndex(-1);
    setClawY(0);
    setClawClosed(false);
    setBagLifted(false);
    openingStarted.current = false;
    setSteerValue(0);
    steer.current = 0;
    clawDirection.current = Math.random() < 0.5 ? -1 : 1;
    setClawX(0.5);

    DRAW_BEAT_SECONDS.forEach((seconds, index) => {
      schedule(() => {
        setBeatIndex(index);
        playJoystickTick();
      }, seconds * 1000);
    });
    [4, 3, 2, 1].forEach((number, index) => {
      schedule(() => setCountdown(number), (index + 1) * 1000);
    });
    schedule(() => {
      const target = pickBagUnderClaw(layout, clawX.current * 100, variant);
      if (!target) return;
      setWinnerBagId(target.id);
      const bagBounds = bagElements.current[target.id]?.getBoundingClientRect();
      const stageBounds = stageRef.current?.getBoundingClientRect();
      if (bagBounds && stageBounds) {
        setClawY(Math.max(22, bagBounds.top - stageBounds.top - 74));
      }
      setPhase("dropping");
      setCountdown(null);
    }, 5000);
    schedule(() => setClawClosed(true), 5500);
    schedule(() => {
      setBagLifted(true);
      setClawY(0);
      setPhase("carrying");
    }, 5700);
    schedule(() => setClawX(0.5), 6150);
    schedule(() => {
      setClawClosed(false);
      setPhase("landed");
      setCountdown(null);
    }, 6600);
  }

  async function handleDrawNow() {
    if (!canStartDemoDraw(phase, drawStarted.current)) return;
    drawStarted.current = true;
    setDrawStartedState(true);
    audioUnlocked.current = true;
    setDrawError(null);
    setPhase("requesting");
    replaceDemoUrl("used");
    playSound(drawStartAudio.current);

    try {
      const response = await fetch("/api/cny/lucky-draw/draw", {
        method: "POST",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("The sample draw endpoint did not respond.");
      const payload = (await response.json()) as { demo?: boolean; result?: SampleResult };
      if (!payload.demo || !payload.result?.id) throw new Error("The sample result is unavailable.");

      setDrawResult(payload.result);
      setDemoMode(true);
      replaceDemoUrl("result", payload.result.id);
      if (reduceMotion) {
        drawLayout.current = currentLayoutName();
        setWinnerBagId(pickBagUnderClaw(layout, 50, drawLayout.current)?.id ?? layout[0].id);
        setPhase("landed");
        return;
      }
      beginClawAnimation();
    } catch {
      drawStarted.current = false;
      setDrawStartedState(false);
      setPhase("ready");
      replaceDemoUrl("ready");
      setDrawError("The sample draw could not start. Please try again.");
    }
  }

  function handleDone() {
    clearTimers();
    if (animationFrameId.current !== null) {
      window.cancelAnimationFrame(animationFrameId.current);
      animationFrameId.current = null;
    }
    drawStartAudio.current?.pause();
    bagRevealAudio.current?.pause();
    joystickAudio.current?.pause();
    setPhase("used");
    setCountdown(null);
    replaceDemoUrl("used", drawResult?.id ?? null);
  }

  function handleReplay() {
    if (drawStarted.current) return;
    clearTimers();
    if (animationFrameId.current !== null) {
      window.cancelAnimationFrame(animationFrameId.current);
      animationFrameId.current = null;
    }
    drawStartAudio.current?.pause();
    bagRevealAudio.current?.pause();
    joystickAudio.current?.pause();
    drawStarted.current = false;
    setWinnerBagId(null);
    openingStarted.current = false;
    setDrawResult(null);
    setBagLifted(false);
    setCountdown(null);
    setBeatIndex(-1);
    setClawY(0);
    setClawClosed(false);
    setDialog(null);
    setDrawError(null);
    setDemoMode(true);
    setPhase("ready");
    setClawX(0.5);
    replaceDemoUrl("ready");
  }

  function handleBagKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if ((event.key === "Enter" || event.key === " ") && phase === "landed") {
      event.preventDefault();
      revealSampleResult();
    }
  }

  function bagPositionStyle(bag: FortuneBag): CSSProperties {
    return cssVars({
      "--phone-x": bag.phone.x + "%",
      "--phone-y": bag.phone.y + "%",
      "--phone-width": bag.phone.width + "px",
      "--phone-tilt": bag.phone.tilt + "deg",
      "--pad-x": bag.pad.x + "%",
      "--pad-y": bag.pad.y + "%",
      "--pad-width": bag.pad.width + "px",
      "--pad-tilt": bag.pad.tilt + "deg",
      "--bag-depth": bag.depth,
    });
  }

  function carryBagStyle(bag: FortuneBag): CSSProperties {
    return cssVars({
      "--phone-carry-width": bag.phone.width + "px",
      "--pad-carry-width": bag.pad.width + "px",
    });
  }

  const currentBag = winnerBagId ? layout.find((bag) => bag.id === winnerBagId) ?? null : null;
  const isDrawing = phase === "requesting" || phase === "sweeping" || phase === "dropping" || phase === "carrying";
  const isTerminalState = phase === "invalid" || phase === "expired" || phase === "used";
  const hasPrizeDialog = phase === "result" && drawResult !== null;

  return (
    <main className={styles.page} aria-label="Lucky Fortune Bag Draw demo">
      <section className={styles.machineScreen}>
        <header className={styles.titleArea}>
          <div className={styles.titleCopy}>
            <p className={styles.campaignName}>
              CHINESE NEW YEAR {drawSettings.campaign.year} <span aria-hidden="true">·</span> {drawSettings.campaign.name}
            </p>
            <h1>{drawSettings.campaign.pageTitle}</h1>
          </div>
          {demoMode ? <span className={styles.demoBadge}>DEMO</span> : null}
        </header>

        <div
          className={styles.machineStage}
          ref={stageRef}
          role="group"
          aria-label="Fortune bag claw machine"
        >
          <Image
            className={cx(styles.lantern, styles.leftLantern)}
            src={assets.decorations.lanternLeft}
            width={80}
            height={155}
            sizes="80px"
            alt=""
            aria-hidden="true"
            loading="lazy"
          />
          <Image
            className={cx(styles.lantern, styles.rightLantern)}
            src={assets.decorations.lanternRight}
            width={64}
            height={146}
            sizes="64px"
            alt=""
            aria-hidden="true"
            loading="lazy"
          />
          <div className={styles.machineRail} aria-hidden="true">
            <span className={styles.railLight} />
          </div>
          <div className={styles.pileArea} role="group" aria-label="16 grabbable fortune bags with decorative bags">
            {layout.map((bag) => {
              const hiddenByClaw = bag.grabbable && bagLifted && bag.id === winnerBagId;
              return (
                <div
                  key={bag.id}
                  ref={(element) => {
                    bagElements.current[bag.id] = element;
                  }}
                  className={cx(styles.pileBag, !bag.grabbable && styles.decorativeBag, hiddenByClaw && styles.bagTaken)}
                  style={bagPositionStyle(bag)}
                  data-grabbable={bag.grabbable ? "true" : undefined}
                  aria-hidden="true"
                >
                  <Image
                    src={getBagPictureSource(bag.color)}
                    fill
                    sizes="(max-width: 600px) 30vw, 22vw"
                    alt=""
                    aria-hidden="true"
                    priority={priorityBagIds.has(bag.id)}
                  />
                </div>
              );
            })}
          </div>

          {isDrawing ? (
            <div
              ref={clawRef}
              className={cx(styles.clawRig, clawClosed && styles.clawClosed)}
              style={cssVars({
                "--claw-y": clawY + "px",
                "--cable-scale": Math.max(0.25, (clawY + 70) / 280),
              })}
              aria-hidden="true"
            >
              <span className={styles.clawCable} />
              <span className={styles.clawHead}>
                <span className={styles.clawArmLeft} />
                <span className={styles.clawArmRight} />
                <span className={styles.clawHub} />
              </span>
              {bagLifted && currentBag ? (
                <span className={styles.carryBag} style={carryBagStyle(currentBag)}>
                  <Image
                    src={getBagPictureSource(currentBag.color)}
                    fill
                    sizes="(max-width: 600px) 24vw, 18vw"
                    alt=""
                    aria-hidden="true"
                    priority
                  />
                </span>
              ) : null}
            </div>
          ) : null}

          {countdown !== null ? (
            <div className={styles.countdown} role="status" aria-live="assertive" aria-atomic="true">
              {["", "一", "二", "三", "四", "五"][countdown]}
            </div>
          ) : null}
          {beatIndex >= 0 && isDrawing ? (
            <span key={"draw-beat-" + beatIndex} className={styles.beatRing} aria-hidden="true" />
          ) : null}

          {phase === "landed" || phase === "opening" ? (
            <div className={cx(styles.newYearStage, phase === "opening" && styles.stageOpening)}>
              <div className={styles.stageDecor} aria-hidden="true">
                <Image src={assets.decorations.cloud} width={104} height={50} sizes="104px" alt="" loading="lazy" />
                <Image src={assets.decorations.burst} width={150} height={150} sizes="150px" alt="" loading="lazy" />
                <Image src={assets.decorations.petal} width={34} height={34} sizes="34px" alt="" loading="lazy" />
              </div>
              <p className={styles.stageEyebrow}>羊年大吉</p>
              {currentBag ? (
                <button
                  className={cx(styles.stageBag, phase === "opening" && styles.suspenseBag)}
                  type="button"
                  aria-label="Tap to open your fortune bag"
                  onClick={revealSampleResult}
                  onKeyDown={handleBagKeyDown}
                  disabled={phase !== "landed"}
                  data-open-bag-placeholder={assets.openBag.src === null ? "true" : undefined}
                >
                  <Image
                    src={assets.openBag.src ?? getBagPictureSource(currentBag.color)}
                    fill
                    sizes="(max-width: 600px) 48vw, 30vw"
                    alt=""
                    aria-hidden="true"
                    priority
                  />
                </button>
              ) : null}
              {phase === "landed" ? (
                <p className={styles.tapBagHint}>Tap the bag to reveal your sample reward</p>
              ) : (
                <p className={styles.tapBagHint} aria-live="polite">揭晓祝福 · Your sample reward is on its way</p>
              )}
              {phase === "opening" ? (
                <>
                  {blessings.map((blessing, index) => (
                    <span
                      key={blessing}
                      className={styles.blessing}
                      style={cssVars({
                        "--blessing-x": blessingPositions[index][0] + "%",
                        "--blessing-y": blessingPositions[index][1] + "%",
                        "--blessing-delay": Math.min(index * 0.08, 0.72) + "s",
                      })}
                      aria-hidden="true"
                    >
                      {blessing}
                    </span>
                  ))}
                  {beatIndex >= 0 ? (
                    <span key={"reveal-beat-" + beatIndex} className={styles.revealRing} aria-hidden="true" />
                  ) : null}
                  <span className={styles.flash} aria-hidden="true" />
                </>
              ) : null}
            </div>
          ) : null}

          {isTerminalState ? (
            <div className={styles.statusOverlay} role="status" aria-live="polite">
              <div className={styles.statusCard}>
                {phase === "used" ? <h2>Your draw has been used</h2> : null}
                {phase === "expired" ? <h2>This link has expired. Please ask our team for a new one.</h2> : null}
                {phase === "invalid" ? <h2>This link is not valid.</h2> : null}
                {phase === "used" && drawResult ? (
                  <p>
                    Sample result: <strong>{drawResult.name}</strong>
                    <br />
                    Reference code: <strong>{drawResult.referenceCode}</strong>
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <footer className={styles.console}>
          <p className={cx(styles.hintPill, isDrawing && styles.hintActive)} aria-live="polite">
            {phase === "ready" ? "Use the joystick to nudge the claw while it moves." : null}
            {phase === "requesting" ? "Preparing your sample draw…" : null}
            {phase === "sweeping" ? "五 · 四 · 三 · 二 · 一" : null}
            {phase === "dropping" ? "The claw is reaching for a bag…" : null}
            {phase === "carrying" ? "Bringing your bag to the centre…" : null}
            {phase === "landed" ? "Your fortune bag is ready." : null}
            {phase === "opening" ? "揭晓祝福 · A sample reward is on its way." : null}
            {phase === "result" ? "Your sample result is ready." : null}
            {phase === "used" ? "This draw has already been used." : null}
            {phase === "expired" ? "Please ask our team for a new link." : null}
            {phase === "invalid" ? "Open a valid demo link to begin." : null}
          </p>

          <div className={styles.controlConsole}>
            <Image
              className={styles.goatMascot}
              src={assets.goatMascot.src}
              width={96}
              height={96}
              sizes="72px"
              alt=""
              aria-hidden="true"
              loading="lazy"
            />
            <div
              className={cx(styles.joystickPad, phase === "sweeping" && styles.joystickActive)}
              role="slider"
              aria-label="Claw joystick. Arrow keys or horizontal movement nudge the claw; this does not change the reward."
              aria-valuemin={-1}
              aria-valuemax={1}
              aria-valuenow={Number(steerValue.toFixed(1))}
              aria-disabled={phase !== "sweeping"}
              tabIndex={0}
              onPointerDown={handlePadPointerDown}
              onPointerMove={handlePadPointerMove}
              onPointerUp={stopJoystick}
              onPointerCancel={stopJoystick}
              onKeyDown={handlePadKeyDown}
            >
              <span className={cx(styles.joystickArrow, styles.arrowLeft)} aria-hidden="true">◀</span>
              <span className={cx(styles.joystickArrow, styles.arrowRight)} aria-hidden="true">▶</span>
              <span className={styles.joystickSocket} aria-hidden="true" />
              <span
                className={styles.joystickStick}
                style={cssVars({ "--stick-tilt": steerValue * 23 + "deg" })}
                aria-hidden="true"
              >
                <span className={styles.joystickBall} />
              </span>
            </div>
            <div className={styles.goodLuckSeal} aria-label="羊年大吉">
              <span>羊年</span>
              <span>大吉</span>
            </div>
          </div>

          <button
            className={cx(styles.drawButton, phase !== "ready" && styles.drawButtonDisabled)}
            type="button"
            onClick={handleDrawNow}
            disabled={phase !== "ready"}
          >
            {phase === "requesting" ? "Preparing…" : phase === "sweeping" ? "五、四、三、二、一" : "Draw Now"}
          </button>
          <p className={styles.demoNotice}>
            One-time link for you only. Preview demo only; no real draw or redemption is issued.
          </p>
          {drawError ? <p className={styles.drawError} role="alert">{drawError}</p> : null}

          <div className={styles.secondaryActions}>
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={() => {
                setExpandedPrize(null);
                setDialog("prizes");
              }}
              aria-haspopup="dialog"
            >
              What could be inside?
            </button>
            <button className={styles.secondaryButton} type="button" onClick={handleReplay} disabled={drawStartedState}>
              Replay demo
            </button>
          </div>
          <div className={styles.consoleUtilities}>
            <button
              className={styles.soundButton}
              type="button"
              aria-pressed={soundOn}
              onClick={() => setSoundOn((current) => !current)}
            >
              Sound: {soundOn ? "on" : "off"}
            </button>
            <button className={styles.rulesButton} type="button" onClick={() => setDialog("howToPlay")}>
              How to Play
            </button>
            <button className={styles.rulesButton} type="button" onClick={() => setDialog("rules")}>
              View Full Rules
            </button>
          </div>
        </footer>
      </section>

      {dialog ? (
        <div className={styles.dialogBackdrop} onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDialog(null);
        }}>
          <section
            className={styles.infoDialog}
            role="dialog"
            aria-modal="true"
              aria-labelledby={dialog === "howToPlay" ? "how-to-play-heading" : dialog === "prizes" ? "prize-types-heading" : "full-rules-heading"}
            onKeyDown={(event) => {
              if (event.key === "Escape") setDialog(null);
            }}
          >
            <div className={styles.dialogHeader}>
              <h2 id={dialog === "howToPlay" ? "how-to-play-heading" : dialog === "prizes" ? "prize-types-heading" : "full-rules-heading"}>
                {dialog === "howToPlay" ? "How to Play" : dialog === "prizes" ? "What could be inside?" : "View Full Rules"}
              </h2>
              <button className={styles.closeButton} type="button" onClick={() => setDialog(null)} aria-label="Close">
                ×
              </button>
            </div>
            {dialog === "howToPlay" ? (
              <ol className={styles.rulesList}>
                {drawSettings.howToPlay.map((step) => (
                  <li key={step.title}>
                    <strong>{step.title}</strong> — {step.text}
                  </li>
                ))}
              </ol>
            ) : dialog === "prizes" ? (
              <>
                <p className={styles.dialogIntro}>Sample reward categories. Final CNY details are to be confirmed.</p>
                <div className={styles.prizeTypeList}>
                  {drawSettings.prizeTypes.map((item, index) => (
                    <button
                      className={cx(styles.prizeType, expandedPrize === index && styles.prizeTypeExpanded)}
                      type="button"
                      key={item.name}
                      onClick={() => setExpandedPrize((current) => current === index ? null : index)}
                      aria-expanded={expandedPrize === index}
                    >
                      <span className={styles.prizeTypeName}>{item.name}</span>
                      {expandedPrize === index ? <span className={styles.prizeTypeDescription}>{item.description}</span> : null}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <ol className={styles.rulesList}>
                {drawSettings.rules.map((rule) => <li key={rule}>{rule}</li>)}
              </ol>
            )}
            <button className={styles.dialogCloseAction} type="button" onClick={() => setDialog(null)}>
              Back to the draw
            </button>
          </section>
        </div>
      ) : null}

      {hasPrizeDialog && drawResult ? (
        <div className={styles.dialogBackdrop}>
          <section className={cx(styles.infoDialog, styles.resultDialog)} role="dialog" aria-modal="true" aria-labelledby="result-heading">
            <p className={styles.resultEyebrow}>YOUR SAMPLE REWARD</p>
            <h2 id="result-heading">{drawResult.name}</h2>
            <span className={styles.resultType}>{drawResult.type} · SAMPLE</span>
            <dl className={styles.resultDetails}>
              <div>
                <dt>Reference code</dt>
                <dd>{drawResult.referenceCode}</dd>
              </div>
              <div>
                <dt>Validity</dt>
                <dd>{drawResult.validity}</dd>
              </div>
            </dl>
            <p className={styles.showScreen}>Show this screen to our team.</p>
            <p className={styles.resultCaveat}>Sample only. This is not a real reward.</p>
            <button className={styles.doneButton} type="button" onClick={handleDone}>Done</button>
          </section>
        </div>
      ) : null}

      <audio ref={drawStartAudio} src={assets.sound.drawStart} preload="none" />
      <audio ref={bagRevealAudio} src={assets.sound.bagReveal} preload="none" />
      <audio ref={joystickAudio} src={assets.sound.joystickTick} preload="none" />
    </main>
  );
}
