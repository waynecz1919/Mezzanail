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
import { useLanguage } from "@/components/providers";
import drawSettings from "@/config/cny-lucky-fortune-bag-claw.json";
import { fortuneBagClawAssetMap as assets } from "@/config/cny-lucky-fortune-bag-claw-assets";
import {
  buildDemoUrl,
  canStartDemoDraw,
  getBlessingPosition,
  createBagLayout,
  DRAW_BEAT_SECONDS,
  getBackgroundMusicSource,
  getBackgroundMusicTargetVolume,
  pickBagUnderClaw,
} from "@/lib/cny-lucky-fortune-bag-claw.mjs";
import type { DemoState, FortuneBag } from "@/lib/cny-lucky-fortune-bag-claw.mjs";
import styles from "./FortuneBagClawDraw.module.css";

type Phase = DemoState | "requesting" | "sweeping" | "dropping" | "carrying" | "landed" | "opening";
type DialogName = "howToPlay" | "prizes" | "rules" | null;
type SampleResult = (typeof drawSettings.sampleResults)[number];
type CustomStyle = CSSProperties & Record<string, string | number | undefined>;

const revealParticleCount = 14;
const soundPreferenceKey = "cny-lucky-draw-sound-enabled";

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
  const { locale } = useLanguage();
  const copy = drawSettings.copy[locale];
  const backgroundMusicSource = getBackgroundMusicSource(drawSettings.backgroundMusic);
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
  const [clawSettling, setClawSettling] = useState(false);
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
  const soundPreferenceRef = useRef<boolean | null>(null);
  const moveSoundAt = useRef(0);
  const clawX = useRef(0.5);
  const clawDirection = useRef(1);
  const steer = useRef(0);
  const drawLayout = useRef<"phone" | "pad">("phone");
  const pointerId = useRef<number | null>(null);
  const openingStarted = useRef(false);
  const bgmFadeTimer = useRef<number | null>(null);
  const drawStartAudio = useRef<HTMLAudioElement>(null);
  const bagRevealAudio = useRef<HTMLAudioElement>(null);
  const joystickAudio = useRef<HTMLAudioElement>(null);
  const backgroundMusicAudio = useRef<HTMLAudioElement>(null);
  const phaseRef = useRef(phase);
  const fadeBackgroundMusicRef = useRef<(targetVolume: number, duration: number, pauseAfter?: boolean) => void>(() => {});
  const resumeBackgroundMusicRef = useRef<() => void>(() => {});

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    fadeBackgroundMusicRef.current = fadeBackgroundMusicTo;
    resumeBackgroundMusicRef.current = resumeBackgroundMusic;
  });

  useEffect(() => {
    const audio = backgroundMusicAudio.current;
    if (!audio || !soundOn || !audioUnlocked.current || document.hidden) return;
    fadeBackgroundMusicRef.current(
      getBackgroundMusicTargetVolume(drawSettings.backgroundMusic, phase),
      drawSettings.backgroundMusic.fadeMs,
    );
  }, [phase, soundOn]);

  useEffect(() => {
    const drawStartElement = drawStartAudio.current;
    const bagRevealElement = bagRevealAudio.current;
    const joystickElement = joystickAudio.current;
    const backgroundMusicElement = backgroundMusicAudio.current;
    if (clawRef.current) clawRef.current.style.setProperty("--claw-x", "50cqw");
    const pauseAudioWhenHidden = () => {
      if (document.hidden) {
        drawStartAudio.current?.pause();
        bagRevealAudio.current?.pause();
        joystickAudio.current?.pause();
        fadeBackgroundMusicRef.current(0, drawSettings.backgroundMusic.fadeMs, true);
      } else if (soundOnRef.current && audioUnlocked.current) {
        resumeBackgroundMusicRef.current();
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
      backgroundMusicElement?.pause();
      if (bgmFadeTimer.current !== null) window.clearInterval(bgmFadeTimer.current);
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
      if (next < 0.18) {
        next = 0.18;
        clawDirection.current = 1;
      } else if (next > 0.82) {
        next = 0.82;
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

  function readSoundPreference(): boolean | null {
    if (soundPreferenceRef.current !== null) return soundPreferenceRef.current;
    try {
      const savedChoice = window.sessionStorage.getItem(soundPreferenceKey);
      if (savedChoice === "on" || savedChoice === "off") {
        soundPreferenceRef.current = savedChoice === "on";
        return soundPreferenceRef.current;
      }
    } catch {
      // Fall back to the default-on-after-a-gesture behavior.
    }
    return null;
  }

  function fadeBackgroundMusicTo(targetVolume: number, duration: number, pauseAfter = false) {
    const audio = backgroundMusicAudio.current;
    if (!audio) return;
    if (bgmFadeTimer.current !== null) {
      window.clearInterval(bgmFadeTimer.current);
      bgmFadeTimer.current = null;
    }

    const startVolume = audio.volume;
    const startTime = window.performance.now();
    const updateVolume = () => {
      const progress = duration <= 0 ? 1 : Math.min(1, (window.performance.now() - startTime) / duration);
      audio.volume = Math.max(0, Math.min(1, startVolume + (targetVolume - startVolume) * progress));
      if (progress >= 1) {
        if (bgmFadeTimer.current !== null) window.clearInterval(bgmFadeTimer.current);
        bgmFadeTimer.current = null;
        if (pauseAfter || targetVolume === 0) audio.pause();
      }
    };

    updateVolume();
    if (duration > 0 && startVolume !== targetVolume) {
      bgmFadeTimer.current = window.setInterval(updateVolume, 50);
    } else if (pauseAfter || targetVolume === 0) {
      audio.pause();
    }
  }

  function startBackgroundMusicFromGesture() {
    const audio = backgroundMusicAudio.current;
    if (!audio || !soundOnRef.current || !audioUnlocked.current || document.hidden) return;
    audio.loop = drawSettings.backgroundMusic.loop;
    const targetVolume = getBackgroundMusicTargetVolume(drawSettings.backgroundMusic, phaseRef.current);
    if (audio.paused) {
      audio.volume = 0;
      void audio.play().then(() => {
        fadeBackgroundMusicTo(targetVolume, drawSettings.backgroundMusic.fadeMs);
      }).catch(() => {
        audio.pause();
        audio.volume = 0;
      });
    } else {
      fadeBackgroundMusicTo(targetVolume, drawSettings.backgroundMusic.fadeMs);
    }
  }

  function resumeBackgroundMusic() {
    const audio = backgroundMusicAudio.current;
    if (!audio || !soundOnRef.current || !audioUnlocked.current || document.hidden) return;
    audio.loop = drawSettings.backgroundMusic.loop;
    if (audio.paused) {
      audio.volume = 0;
      void audio.play().then(() => {
        fadeBackgroundMusicTo(
          getBackgroundMusicTargetVolume(drawSettings.backgroundMusic, phaseRef.current),
          drawSettings.backgroundMusic.fadeMs,
        );
      }).catch(() => {
        audio.pause();
        audio.volume = 0;
      });
    } else {
      fadeBackgroundMusicTo(
        getBackgroundMusicTargetVolume(drawSettings.backgroundMusic, phaseRef.current),
        drawSettings.backgroundMusic.fadeMs,
      );
    }
  }

  function setSoundEnabled(enabled: boolean, rememberChoice: boolean) {
    audioUnlocked.current = true;
    soundPreferenceRef.current = enabled;
    soundOnRef.current = enabled;
    setSoundOn(enabled);
    if (rememberChoice) {
      try {
        window.sessionStorage.setItem(soundPreferenceKey, enabled ? "on" : "off");
      } catch {
        // The sound switch still works for the current page visit.
      }
    }

    if (enabled) {
      startBackgroundMusicFromGesture();
      return;
    }

    drawStartAudio.current?.pause();
    bagRevealAudio.current?.pause();
    joystickAudio.current?.pause();
    fadeBackgroundMusicTo(0, drawSettings.backgroundMusic.fadeMs, true);
  }

  function handlePagePointerDown(event: ReactPointerEvent<HTMLElement>) {
    audioUnlocked.current = true;
    const target = event.target;
    if (target instanceof Element && target.closest(`.${styles.soundButton}`)) return;

    const savedChoice = readSoundPreference();
    if (savedChoice === false) {
      if (soundOnRef.current) setSoundEnabled(false, false);
      return;
    }
    setSoundEnabled(true, savedChoice === null);
  }

  function handleSoundToggle() {
    const nextValue = !soundOnRef.current;
    setSoundEnabled(nextValue, true);
  }

  function unlockSoundForDraw() {
    if (audioUnlocked.current) return;
    const savedChoice = readSoundPreference();
    setSoundEnabled(savedChoice ?? true, savedChoice === null);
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
    if (stageRef.current) stageRef.current.style.setProperty("--claw-x", percent * 100 + "cqw");
  }

  function revealSampleResult() {
    if (!drawStarted.current || !drawResult || openingStarted.current || phase !== "landed") return;
    openingStarted.current = true;
    setPhase("opening");
    playSound(bagRevealAudio.current);
    if (reduceMotion) {
      schedule(() => setPhase("result"), 300);
      return;
    }
    clearTimers();
    DRAW_BEAT_SECONDS.forEach((seconds, index) => {
      schedule(() => {
        setBeatIndex(index);
        playJoystickTick();
      }, seconds * 1000);
    });
    // Keep the bag visible until the configured burst has faded.
    schedule(() => setPhase("result"), drawSettings.timing.resultAfterOpeningMs);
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
    setClawSettling(false);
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
      playJoystickTick();
    }, 5700);
    schedule(() => {
      setClawX(0.5);
      setClawSettling(true);
      playJoystickTick();
    }, 6150);
    schedule(() => {
      setClawClosed(false);
      setPhase("landed");
      setCountdown(null);
    }, 6600);
  }

  async function handleDrawNow() {
    if (!canStartDemoDraw(phase, drawStarted.current)) return;
    unlockSoundForDraw();
    drawStarted.current = true;
    setDrawStartedState(true);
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
      setDrawError(copy.drawError);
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
    setClawSettling(false);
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

  function revealParticleStyle(index: number): CSSProperties {
    const angle = (Math.PI * 2 * index) / revealParticleCount;
    return cssVars({
      "--particle-x": (Math.cos(angle) * 30).toFixed(2) + "cqw",
      "--particle-y": (Math.sin(angle) * 30).toFixed(2) + "cqw",
      "--particle-rotation": 180 + index * 31 + "deg",
      "--particle-delay": index * 0.012 + "s",
    });
  }

  function carryBagStyle(bag: FortuneBag): CSSProperties {
    return cssVars({
      "--phone-carry-width": bag.phone.width + "px",
      "--pad-carry-width": bag.pad.width + "px",
    });
  }

  const currentBag = winnerBagId ? layout.find((bag) => bag.id === winnerBagId) ?? null : null;
  const displayResult = drawResult
    ? copy.sampleResults.find((result) => result.id === drawResult.id) ?? copy.sampleResults[0]
    : null;
  const resultCategory = drawResult
    ? copy.prizeTypes.find((type) => type.id === drawResult.categoryId)
    : null;
  const isDrawing = phase === "requesting" || phase === "sweeping" || phase === "dropping" || phase === "carrying";
  const isTerminalState = phase === "invalid" || phase === "expired" || phase === "used";
  const hasPrizeDialog = phase === "result" && drawResult !== null;

  return (
    <main
      className={styles.page}
      aria-label={copy.pageLabel}
      onPointerDownCapture={handlePagePointerDown}
    >
      <section className={styles.machineScreen}>
        <header className={styles.titleArea}>
          <div className={styles.titleCopy}>
            <p className={styles.campaignName}>
              {copy.campaignEyebrow} {drawSettings.campaignYear} <span aria-hidden="true">·</span> {drawSettings.campaignName}
            </p>
            <h1>{copy.pageTitle}</h1>
          </div>
          {demoMode ? <span className={styles.demoBadge}>{copy.demoBadge}</span> : null}
        </header>

        <div
          className={styles.machineStage}
          ref={stageRef}
          role="group"
          aria-label={copy.machineLabel}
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
          <div className={styles.pileArea} role="group" aria-label={copy.bagPileLabel}>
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

          {isDrawing || phase === "ready" ? (
            <div
              ref={clawRef}
              className={cx(
                styles.clawRig,
                phase === "ready" && styles.clawIdle,
                phase === "dropping" && styles.clawDescending,
                clawClosed && styles.clawClosed,
                clawSettling && styles.clawSettling,
              )}
              style={cssVars({
                "--claw-x": "50cqw",
              })}
              aria-hidden="true"
            >
              <span className={styles.clawCarriage} aria-hidden="true">
                <span className={cx(styles.carriageWheel, styles.carriageWheelLeft)} />
                <span className={cx(styles.carriageWheel, styles.carriageWheelRight)} />
              </span>
              <div
                className={styles.clawSuspension}
                style={cssVars({
                  "--claw-y": clawY + "px",
                  "--cable-scale": Math.min(1, (clawY + 26) / 360),
                })}
              >
              <span className={styles.clawCable} aria-hidden="true" />
              <div className={styles.clawHeadAssembly}>
              <svg className={styles.clawHead} viewBox="0 0 120 148" aria-hidden="true">
                <defs>
                  <linearGradient id="claw-metal" x1="0" x2="1" y1="0" y2="1">
                    <stop offset="0" stopColor="#fff2bd" />
                    <stop offset="0.48" stopColor="#dba943" />
                    <stop offset="1" stopColor="#946016" />
                  </linearGradient>
                  <linearGradient id="claw-prong" x1="0" x2="1" y1="0" y2="1">
                    <stop offset="0" stopColor="#fff0b0" />
                    <stop offset="0.36" stopColor="#e2b447" />
                    <stop offset="0.72" stopColor="#bd8427" />
                    <stop offset="1" stopColor="#774813" />
                  </linearGradient>
                </defs>
                <g className={styles.clawArmBack}>
                  <path d="M56 49 C53 60 49 69 50 79 C51 89 57 98 67 103 L70 91 C65 87 63 81 64 75 C65 67 69 60 74 55 Z" fill="url(#claw-prong)" stroke="#805315" strokeWidth="2" strokeLinejoin="round" />
                  <circle cx="61" cy="53" r="5.5" fill="url(#claw-metal)" stroke="#805315" strokeWidth="1.5" />
                </g>
                <path d="M35 29 C35 15 45 8 60 8 C75 8 85 15 85 29 L81 43 C77 50 69 54 60 54 C51 54 43 50 39 43 Z" fill="#49290e" stroke="#f2cd69" strokeWidth="2.5" />
                <path d="M39 29 C40 17 49 12 60 12 C71 12 80 17 81 29 L77 38 C73 44 67 47 60 47 C53 47 47 44 43 38 Z" fill="url(#claw-metal)" stroke="#805315" strokeWidth="2.5" />
                <path d="M44 26 C49 17 70 16 76 26" fill="none" stroke="#fff4ca" strokeOpacity="0.72" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="60" cy="29" r="6" fill="#a51f17" stroke="#65100c" strokeWidth="1.8" />
                <circle cx="58.2" cy="27" r="1.5" fill="#ffe6b6" />
                <g className={styles.clawArmRight}>
                  <path d="M78 49 C89 54 97 64 101 76 C105 88 102 99 93 106 L79 91 C84 86 85 81 83 75 C81 67 75 60 68 55 Z" fill="url(#claw-prong)" stroke="#805315" strokeWidth="2.5" strokeLinejoin="round" />
                  <path d="M93 106 L99 115 C89 114 82 106 79 91 Z" fill="#98611c" stroke="#805315" strokeWidth="1.5" strokeLinejoin="round" />
                  <circle cx="79" cy="52" r="6" fill="url(#claw-metal)" stroke="#805315" strokeWidth="1.8" />
                </g>
                <g className={styles.clawArmLeft}>
                  <path d="M42 49 C31 54 23 64 19 76 C15 88 18 99 27 106 L42 91 C37 87 36 82 38 76 C40 68 46 61 53 56 Z" fill="url(#claw-prong)" stroke="#805315" strokeWidth="2.5" strokeLinejoin="round" />
                  <path d="M27 106 L23 116 C34 114 40 104 42 91 Z" fill="#98611c" stroke="#805315" strokeWidth="1.5" strokeLinejoin="round" />
                  <circle cx="42" cy="52" r="6" fill="url(#claw-metal)" stroke="#805315" strokeWidth="1.8" />
                </g>
              </svg>
              <span className={styles.clawContactShadow} aria-hidden="true" />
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
              </div>
            </div>
          ) : null}

          {countdown !== null ? (
            <div className={styles.countdown} role="status" aria-live="assertive" aria-atomic="true">
              {copy.countdownWords[countdown]}
            </div>
          ) : null}
          {beatIndex >= 0 && isDrawing ? (
            <span key={"draw-beat-" + beatIndex} className={styles.beatRing} aria-hidden="true" />
          ) : null}

          {phase === "landed" || phase === "opening" ? (
            <div className={cx(
              styles.newYearStage,
              phase === "opening" && styles.stageOpening,
              phase === "opening" && reduceMotion && styles.stageReducedReveal,
            )} style={cssVars({
              "--opening-suspense-duration": drawSettings.timing.openingSuspenseMs + "ms",
              "--reveal-burst-duration": drawSettings.timing.revealBurstMs + "ms",
              "--opening-total-duration": drawSettings.timing.resultAfterOpeningMs + "ms",
            })}>
              <div className={styles.stageDecor} aria-hidden="true">
                <Image src={assets.decorations.cloud} width={104} height={50} sizes="104px" alt="" loading="lazy" />
                <Image src={assets.decorations.petal} width={34} height={34} sizes="34px" alt="" loading="lazy" />
              </div>
              {phase === "opening" ? (
                <>
                  <span className={styles.suspenseGlow} aria-hidden="true" />
                  <span className={styles.suspenseRays} aria-hidden="true" />
                  <span className={styles.revealGlow} aria-hidden="true" />
                  <span className={styles.revealBurst} aria-hidden="true">
                    <Image
                      src={assets.decorations.burst}
                      width={180}
                      height={180}
                      sizes="(max-width: 600px) 80vw, 60vw"
                      alt=""
                      loading="lazy"
                    />
                  </span>
                </>
              ) : null}
              <div className={styles.stageGreeting}>
                <span className={styles.stageGreetingMain}>{copy.stageGreeting}</span>
                <span className={styles.stageGreetingSub}>{copy.stageGreetingSecondary}</span>
              </div>
              {currentBag ? (
                <button
                  className={cx(styles.stageBag, phase === "opening" && styles.suspenseBag)}
                  type="button"
                  aria-label={copy.openBagLabel}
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
                <p className={styles.tapBagHint}>{copy.tapBagHint}</p>
              ) : (
                <p className={styles.tapBagHint} aria-live="polite">{copy.openingHint}</p>
              )}
              {phase === "opening" ? (
                <>
                  {copy.blessings.map((blessing, index) => (
                    <span
                      key={blessing}
                      className={styles.blessing}
                      style={cssVars({
                        "--blessing-x": getBlessingPosition(index)[0] + "%",
                        "--blessing-y": getBlessingPosition(index)[1] + "%",
                        "--blessing-delay": index * 0.42 + "s",
                      })}
                      aria-hidden="true"
                    >
                      {blessing}
                    </span>
                  ))}
                  {Array.from({ length: revealParticleCount }, (_, index) => (
                    <span
                      key={`reveal-particle-${index}`}
                      className={cx(
                        styles.revealParticle,
                        index % 2 === 0 ? styles.revealPetal : styles.revealCoin,
                      )}
                      style={revealParticleStyle(index)}
                      aria-hidden="true"
                    >
                      {index % 2 === 0 ? (
                        <Image
                          src={assets.decorations.petal}
                          width={30}
                          height={30}
                          sizes="30px"
                          alt=""
                          loading="lazy"
                        />
                      ) : <span className={styles.sparkleShape} />}
                    </span>
                  ))}
                  {beatIndex >= 0 ? (
                    <span key={"reveal-beat-" + beatIndex} className={styles.revealRing} aria-hidden="true" />
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}

          {isTerminalState ? (
            <div className={styles.statusOverlay} role="status" aria-live="polite">
              <div className={styles.statusCard}>
                {phase === "used" ? <h2>{copy.terminal.usedTitle}</h2> : null}
                {phase === "expired" ? <h2>{copy.terminal.expiredTitle}</h2> : null}
                {phase === "invalid" ? <h2>{copy.terminal.invalidTitle}</h2> : null}
                {phase === "used" && displayResult ? (
                  <p>
                    {copy.terminal.sampleResultLabel} <strong>{displayResult.name}</strong>
                    <br />
                    {copy.terminal.referenceCodeLabel} <strong>{displayResult.referenceCode}</strong>
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <footer className={styles.console}>
          <p className={cx(styles.hintPill, isDrawing && styles.hintActive)} aria-live="polite">
            {copy.hints[phase]}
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
              aria-label={copy.joystickLabel}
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
            <div className={styles.goodLuckSeal} aria-label={copy.sealLabel}>
              {copy.sealLines.map((line) => <span key={line}>{line}</span>)}
            </div>
          </div>

          <button
            className={cx(styles.drawButton, phase !== "ready" && styles.drawButtonDisabled)}
            type="button"
            onClick={handleDrawNow}
            disabled={phase !== "ready"}
          >
            {phase === "requesting" ? copy.preparing : phase === "sweeping" ? copy.drawCountdown : copy.drawButton}
          </button>
          <p className={styles.demoNotice}>
            {copy.demoNotice}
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
              {copy.actions.whatCouldBeInside}
            </button>
            <button className={styles.secondaryButton} type="button" onClick={handleReplay} disabled={drawStartedState}>
              {copy.actions.replay}
            </button>
          </div>
          <div className={styles.consoleUtilities}>
            <button
              className={styles.soundButton}
              type="button"
              aria-pressed={soundOn}
              onClick={handleSoundToggle}
            >
              {copy.actions.sound}: {soundOn ? copy.actions.soundOn : copy.actions.soundOff}
            </button>
            <button className={styles.rulesButton} type="button" onClick={() => setDialog("howToPlay")}>
              {copy.actions.howToPlay}
            </button>
            <button className={styles.rulesButton} type="button" onClick={() => setDialog("rules")}>
              {copy.actions.viewRules}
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
                {dialog === "howToPlay" ? copy.actions.howToPlay : dialog === "prizes" ? copy.actions.whatCouldBeInside : copy.actions.viewRules}
              </h2>
              <button className={styles.closeButton} type="button" onClick={() => setDialog(null)} aria-label={copy.dialogs.close}>
                ×
              </button>
            </div>
            {dialog === "howToPlay" ? (
              <ol className={styles.rulesList}>
                {copy.howToPlay.map((step) => (
                  <li key={step.title}>
                    <strong>{step.title}</strong>{step.text ? <> — {step.text}</> : null}
                  </li>
                ))}
              </ol>
            ) : dialog === "prizes" ? (
              <>
                <p className={styles.dialogIntro}>{copy.dialogs.prizeIntro}</p>
                <div className={styles.prizeTypeList}>
                  {copy.prizeTypes.map((item, index) => (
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
                {copy.rules.map((rule) => <li key={rule}>{rule}</li>)}
              </ol>
            )}
            <button className={styles.dialogCloseAction} type="button" onClick={() => setDialog(null)}>
              {copy.dialogs.backToDraw}
            </button>
          </section>
        </div>
      ) : null}

      {hasPrizeDialog && drawResult && displayResult && resultCategory ? (
        <div className={styles.dialogBackdrop}>
          <section className={cx(styles.infoDialog, styles.resultDialog)} role="dialog" aria-modal="true" aria-labelledby="result-heading">
            <p className={styles.resultEyebrow}>{copy.result.eyebrow}</p>
            <h2 id="result-heading">{displayResult.name}</h2>
            <span className={styles.resultType}>{resultCategory.name} · {copy.result.sampleMarker}</span>
            <dl className={styles.resultDetails}>
              <div>
                <dt>{copy.result.referenceCode}</dt>
                <dd>{displayResult.referenceCode}</dd>
              </div>
              <div>
                <dt>{copy.result.validity}</dt>
                <dd>{displayResult.validity}</dd>
              </div>
            </dl>
            <p className={styles.showScreen}>{copy.result.showScreen}</p>
            <p className={styles.resultCaveat}>{copy.result.caveat}</p>
            <button className={styles.doneButton} type="button" onClick={handleDone}>{copy.result.done}</button>
          </section>
        </div>
      ) : null}

      <audio ref={drawStartAudio} src={assets.sound.drawStart} preload="none" />
      <audio ref={bagRevealAudio} src={assets.sound.bagReveal} preload="none" />
      <audio ref={joystickAudio} src={assets.sound.joystickTick} preload="none" />
      {backgroundMusicSource ? (
        <audio
          ref={backgroundMusicAudio}
          src={backgroundMusicSource}
          loop={drawSettings.backgroundMusic.loop}
          preload="none"
        />
      ) : null}
    </main>
  );
}
