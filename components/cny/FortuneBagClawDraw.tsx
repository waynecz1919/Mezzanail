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
import { cnySerif } from "./cny-fonts";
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

function FanIcon() {
  return (
    <svg className={styles.btnIconSvg} viewBox="0 0 48 40" aria-hidden="true">
      <path d="M24 36 4 14c10-12 30-12 40 0z" fill="#d3121a" stroke="#f0c75a" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 36 9 12M24 36 16 8M24 36 24 6M24 36 32 8M24 36 39 12" stroke="#f0c75a" strokeWidth="1.6" fill="none" />
      <path d="M6 15c10-9 26-9 36 0" stroke="#f9e08e" strokeWidth="2" fill="none" />
      <circle cx="24" cy="36" r="2.6" fill="#f0c75a" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg className={styles.btnIconSvg} viewBox="0 0 48 44" aria-hidden="true">
      <rect x="6" y="19" width="36" height="22" rx="3" fill="#d3121a" stroke="#f0c75a" strokeWidth="2" />
      <rect x="4" y="13" width="40" height="8" rx="2.5" fill="#e11d24" stroke="#f0c75a" strokeWidth="2" />
      <path d="M24 13v28" stroke="#f0c75a" strokeWidth="4" />
      <path d="M24 13c-6-9-15-7-12-2 2 3 9 2 12 2zM24 13c6-9 15-7 12-2-2 3-9 2-12 2z" fill="#f6cd5c" stroke="#b9801f" strokeWidth="1.4" />
    </svg>
  );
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
  const [beatIndex, setBeatIndex] = useState(-1);
  const [clawY, setClawY] = useState(0);
  const [clawClosed, setClawClosed] = useState(false);
  const [clawSettling, setClawSettling] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [expandedPrize, setExpandedPrize] = useState<number | null>(null);
  const [drawError, setDrawError] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [drawStartedState, setDrawStartedState] = useState(initialState !== "ready");

  const stageRef = useRef<HTMLDivElement>(null);
  const clawRef = useRef<HTMLDivElement>(null);
  const bagElements = useRef<Record<string, HTMLDivElement | null>>({});
  const clawAssemblyRef = useRef<HTMLDivElement>(null);
  const clawGripRef = useRef<HTMLSpanElement>(null);
  const timerIds = useRef<number[]>([]);
  const animationFrameId = useRef<number | null>(null);
  const drawStarted = useRef(initialState !== "ready");
  const audioUnlocked = useRef(false);
  const soundOnRef = useRef(false);
  const soundPreferenceRef = useRef<boolean | null>(null);
  const moveSoundAt = useRef(0);
  const clawX = useRef(0.5);
  const clawDirection = useRef(1);
  const drawLayout = useRef<"phone" | "pad">("phone");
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

  // Try to start the background music as soon as the page opens. Most phone browsers refuse
  // sound before a first touch; then the existing first-tap handler starts it instead.
  useEffect(() => {
    const audio = backgroundMusicAudio.current;
    if (!audio || document.hidden || readSoundPreference() === false) return;
    audio.loop = drawSettings.backgroundMusic.loop;
    audio.volume = 0;
    let cancelled = false;
    void audio.play().then(() => {
      if (cancelled) {
        audio.pause();
        return;
      }
      audioUnlocked.current = true;
      soundPreferenceRef.current = true;
      soundOnRef.current = true;
      setSoundOn(true);
      fadeBackgroundMusicRef.current(
        getBackgroundMusicTargetVolume(drawSettings.backgroundMusic, phaseRef.current),
        drawSettings.backgroundMusic.fadeMs,
      );
    }).catch(() => {
      audio.pause();
      audio.volume = 0;
    });
    return () => {
      cancelled = true;
    };
    // Runs once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      let next = clawX.current + (clawDirection.current * 0.34) * (delta / 1000);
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
          (clawDirection.current * 3).toFixed(1) + "deg",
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
    setBeatIndex(-1);
    setClawY(0);
    setClawClosed(false);
    setClawSettling(false);
    setBagLifted(false);
    openingStarted.current = false;
    clawDirection.current = Math.random() < 0.5 ? -1 : 1;
    setClawX(0.5);

    DRAW_BEAT_SECONDS.forEach((seconds, index) => {
      schedule(() => {
        setBeatIndex(index);
        playJoystickTick();
      }, seconds * 1000);
    });
    schedule(() => {
      const target = pickBagUnderClaw(layout, clawX.current * 100, variant);
      if (!target) return;
      setWinnerBagId(target.id);
      const bagBounds = bagElements.current[target.id]?.getBoundingClientRect();
      const stageBounds = stageRef.current?.getBoundingClientRect();
      const gripBounds = clawGripRef.current?.getBoundingClientRect();
      if (bagBounds && stageBounds && gripBounds) {
        // Centre the claw over the chosen bag, then lower it until the grip point sits on the bag centre.
        const bagCentreX = (bagBounds.left + bagBounds.width / 2 - stageBounds.left) / Math.max(1, stageBounds.width);
        const bagCentreY = bagBounds.top + bagBounds.height / 2;
        const gripY = gripBounds.top + gripBounds.height / 2;
        setClawX(Math.max(0.08, Math.min(0.92, bagCentreX)));
        setClawY(Math.max(22, Math.round(bagCentreY - gripY)));
      }
      setPhase("dropping");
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
      "--phone-width": String(bag.phone.width),
      "--phone-tilt": bag.phone.tilt + "deg",
      "--pad-x": bag.pad.x + "%",
      "--pad-y": bag.pad.y + "%",
      "--pad-width": String(bag.pad.width),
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
      "--phone-carry-width": String(bag.phone.width),
      "--pad-carry-width": String(bag.pad.width),
      "--phone-carry-tilt": bag.phone.tilt + "deg",
      "--pad-carry-tilt": bag.pad.tilt + "deg",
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

  const titleHeader = (
    <header className={styles.titleArea}>
      <Image
        className={styles.headerBranch}
        src={assets.ui.branch}
        width={195}
        height={79}
        sizes="170px"
        alt=""
        aria-hidden="true"
        priority
      />
      <div className={styles.titleCopy}>
        <p className={styles.campaignName}>
          {copy.campaignEyebrow} {drawSettings.campaignYear} <span aria-hidden="true">·</span> {drawSettings.campaignName}
        </p>
        <h1>{copy.pageTitle}</h1>
      </div>
    </header>
  );

  return (
    <main
      className={cx(styles.page, cnySerif.variable)}
      aria-label={copy.pageLabel}
      onPointerDownCapture={handlePagePointerDown}
    >
      <section className={styles.machineScreen}>
        {titleHeader}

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
                  className={cx(styles.pileBag, hiddenByClaw && styles.bagTaken)}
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
              <div className={styles.clawClip}>
                <div className={styles.clawSway}>
                  <div
                    className={styles.clawSuspension}
                    style={cssVars({ "--claw-y": clawY + "px" })}
                  >
                    <span
                      className={styles.clawCable}
                      style={{ backgroundImage: `url(${assets.claw.cable})` }}
                      aria-hidden="true"
                    />
                    <div className={styles.clawAssembly} ref={clawAssemblyRef}>
                      <Image
                        className={cx(styles.clawPart, styles.clawArmLeft)}
                        src={assets.claw.armLeft}
                        width={186}
                        height={316}
                        sizes="60px"
                        alt=""
                        aria-hidden="true"
                        priority
                      />
                      <Image
                        className={cx(styles.clawPart, styles.clawArmRight)}
                        src={assets.claw.armRight}
                        width={190}
                        height={320}
                        sizes="60px"
                        alt=""
                        aria-hidden="true"
                        priority
                      />
                      <Image
                        className={cx(styles.clawPart, styles.clawProng)}
                        src={assets.claw.prong}
                        width={70}
                        height={161}
                        sizes="30px"
                        alt=""
                        aria-hidden="true"
                        priority
                      />
                      <Image
                        className={cx(styles.clawPart, styles.clawHead)}
                        src={assets.claw.head}
                        width={190}
                        height={241}
                        sizes="90px"
                        alt=""
                        aria-hidden="true"
                        priority
                      />
                      <span className={styles.clawGrip} ref={clawGripRef} aria-hidden="true" />
                      {bagLifted && currentBag ? (
                        <span className={styles.carryBag} style={carryBagStyle(currentBag)}>
                          <Image
                            src={getBagPictureSource(currentBag.color)}
                            fill
                            sizes="(max-width: 600px) 36vw, 30vw"
                            alt=""
                            aria-hidden="true"
                            priority
                          />
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>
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
                <span className={styles.stageFrame} />
                <Image className={styles.decorBlossomLeft} src={assets.decorations.blossom} width={440} height={170} sizes="60vw" alt="" loading="lazy" />
                <Image className={styles.decorBlossomRight} src={assets.decorations.blossom} width={440} height={170} sizes="60vw" alt="" loading="lazy" />
                <Image className={styles.decorLanternLeft} src={assets.decorations.lanternLeft} width={80} height={155} sizes="80px" alt="" loading="lazy" />
                <Image className={styles.decorLanternRight} src={assets.decorations.lanternRight} width={64} height={146} sizes="64px" alt="" loading="lazy" />
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <span key={index} className={cx(styles.stageSparkle, styles["stageSparkle" + index])}><span className={styles.sparkleShape} /></span>
                ))}
              </div>
              {phase === "opening" ? (
                <>
                  <span className={styles.suspenseRays} aria-hidden="true" />
                  <span className={styles.revealBurst} aria-hidden="true" />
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
                    src={assets.openBag.src ?? assets.ui.stageBag}
                    fill
                    sizes="(max-width: 600px) 48vw, 30vw"
                    alt=""
                    aria-hidden="true"
                    priority
                    unoptimized
                  />
                  {phase === "landed" ? (
                    <span className={styles.openBadge} aria-hidden="true">
                      <span className={styles.openBadgeZh}>{copy.openBadgeZh}</span>
                      <span className={styles.openBadgeEn}>{copy.openBadgeEn}</span>
                    </span>
                  ) : null}
                </button>
              ) : null}
              {phase === "landed" ? (
                <p className={cx(styles.tapBagHint, styles.tapBagHintLanded)}>{copy.tapBagHint}</p>
              ) : (
                <p className={styles.tapBagHint} aria-live="polite">{copy.openingHint}</p>
              )}
              {phase === "opening" ? (
                <>
                  {copy.blessings.map((blessing, index) => {
                    const [blessingX, blessingY, blessingSize, blessingFront] = getBlessingPosition(index);
                    return (
                      <span
                        key={blessing}
                        className={cx(
                          styles.blessing,
                          styles["blessing" + blessingSize],
                          blessingFront && styles.blessingFront,
                        )}
                        style={cssVars({
                          "--blessing-x": blessingX + "%",
                          "--blessing-y": blessingY + "%",
                          "--blessing-delay": index * 0.26 + "s",
                        })}
                        aria-hidden="true"
                      >
                        {blessing}
                      </span>
                    );
                  })}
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
          <div className={styles.hintRow}>
            <Image className={styles.hintCloud} src={assets.ui.cloud} width={122} height={58} sizes="46px" alt="" aria-hidden="true" />
            <p className={cx(styles.hintPill, isDrawing && styles.hintActive)} aria-live="polite">
              {copy.hints[phase]}
            </p>
            <Image className={cx(styles.hintCloud, styles.cloudMirror)} src={assets.ui.cloud} width={122} height={58} sizes="46px" alt="" aria-hidden="true" />
          </div>

          <div className={styles.festiveBanner} aria-hidden="true">
            <span className={cx(styles.bannerLantern, styles.bannerLanternLeft)}>
              <Image src={assets.ui.lanternFu} width={148} height={302} sizes="40px" alt="" />
              <span className={styles.bannerFu}>福</span>
            </span>
            <Image className={styles.bannerCloud} src={assets.ui.cloud} width={122} height={58} sizes="44px" alt="" />
            <span className={styles.bannerText}>
              <span className={styles.bannerMain}>{drawSettings.campaignName}</span>
              <span className={styles.bannerSub}>{copy.bannerSub}</span>
            </span>
            <Image className={cx(styles.bannerCloud, styles.cloudMirror)} src={assets.ui.cloud} width={122} height={58} sizes="44px" alt="" />
            <span className={cx(styles.bannerLantern, styles.bannerLanternRight)}>
              <Image src={assets.ui.lanternFu} width={148} height={302} sizes="40px" alt="" />
              <span className={styles.bannerFu}>福</span>
            </span>
          </div>

          <div className={styles.drawWrap}>
            <Image className={cx(styles.drawBlossom, styles.drawBlossomLeftBig)} src={assets.ui.blossomLarge} width={128} height={115} sizes="38px" alt="" aria-hidden="true" />
            <Image className={cx(styles.drawBlossom, styles.drawBlossomLeftSmall)} src={assets.ui.blossomSmall} width={78} height={77} sizes="24px" alt="" aria-hidden="true" />
            <Image className={cx(styles.drawBlossom, styles.drawBlossomRightBig)} src={assets.ui.blossomLarge} width={128} height={115} sizes="38px" alt="" aria-hidden="true" />
            <Image className={cx(styles.drawBlossom, styles.drawBlossomRightSmall)} src={assets.ui.blossomSmall} width={78} height={77} sizes="24px" alt="" aria-hidden="true" />
            <button
              className={cx(styles.drawButton, locale === "zh" && styles.drawButtonCjk, phase !== "ready" && styles.drawButtonDisabled)}
              type="button"
              onClick={handleDrawNow}
              disabled={phase !== "ready"}
            >
              <span className={styles.drawLabel}>
                {phase === "requesting" ? copy.preparing : phase === "sweeping" ? copy.drawing : copy.drawButton}
              </span>
            </button>
          </div>
          {copy.demoNotice ? <p className={styles.demoNotice}>{copy.demoNotice}</p> : null}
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
              <span className={styles.btnIcon} aria-hidden="true">
                <FanIcon />
                <Image className={styles.btnIconBlossom} src={assets.ui.blossomSmall} width={78} height={77} sizes="18px" alt="" />
              </span>
              <span className={styles.btnLabel}>{copy.actions.whatCouldBeInside}</span>
            </button>
            <button className={styles.secondaryButton} type="button" onClick={handleReplay} disabled={drawStartedState}>
              <span className={styles.btnIcon} aria-hidden="true">
                <GiftIcon />
                <Image className={styles.btnIconBlossom} src={assets.ui.blossomSmall} width={78} height={77} sizes="18px" alt="" />
              </span>
              <span className={styles.btnLabel}>{copy.actions.replay}</span>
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
        <div className={styles.resultBackdrop}>
          <div className={styles.resultScreen}>
            <div aria-hidden="true">{titleHeader}</div>
            <div className={styles.resultScroll}>
              <section className={styles.resultStack} role="dialog" aria-modal="true" aria-labelledby="result-heading">
                <div className={styles.resultMascot} aria-hidden="true">
                  <span className={cx(styles.resultGreeting, styles.resultGreetingLeft)}>{copy.resultGreetingLeft}</span>
                  <span className={cx(styles.resultGreeting, styles.resultGreetingRight)}>{copy.resultGreetingRight}</span>
                  <Image className={styles.resultGoat} src={assets.ui.goat} width={720} height={778} sizes="(max-width: 600px) 80vw, 420px" alt="" priority unoptimized />
                </div>
                <div className={styles.resultCard}>
                  <p className={styles.resultEyebrow}><span>{copy.result.eyebrow}</span></p>
                  <h2 id="result-heading">{displayResult.name}</h2>
                  {copy.result.sampleMarker ? (
                  <div className={styles.resultTypeRow}>
                    <Image className={styles.resultCloud} src={assets.ui.cloud} width={122} height={58} sizes="46px" alt="" aria-hidden="true" />
                    <span className={styles.resultType}>{resultCategory.name} · {copy.result.sampleMarker}</span>
                    <Image className={cx(styles.resultCloud, styles.cloudMirror)} src={assets.ui.cloud} width={122} height={58} sizes="46px" alt="" aria-hidden="true" />
                  </div>
                  ) : null}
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
                  <div className={styles.showRow}>
                    <Image className={styles.resultCloud} src={assets.ui.cloud} width={122} height={58} sizes="46px" alt="" aria-hidden="true" />
                    <p className={styles.showScreen}>{copy.result.showScreen}</p>
                    <Image className={cx(styles.resultCloud, styles.cloudMirror)} src={assets.ui.cloud} width={122} height={58} sizes="46px" alt="" aria-hidden="true" />
                  </div>
                  {copy.result.caveat ? <p className={styles.resultCaveat}>{copy.result.caveat}</p> : null}
                </div>
                <div className={styles.doneWrap}>
                  <span className={cx(styles.doneFan, styles.doneFanLeft)} aria-hidden="true"><FanIcon /></span>
                  <span className={cx(styles.doneFan, styles.doneFanRight)} aria-hidden="true"><FanIcon /></span>
                  <Image className={cx(styles.drawBlossom, styles.drawBlossomLeftBig)} src={assets.ui.blossomLarge} width={128} height={115} sizes="38px" alt="" aria-hidden="true" />
                  <Image className={cx(styles.drawBlossom, styles.drawBlossomRightBig)} src={assets.ui.blossomLarge} width={128} height={115} sizes="38px" alt="" aria-hidden="true" />
                  <button className={styles.doneButton} type="button" onClick={handleDone}>{copy.result.done}</button>
                </div>
              </section>
            </div>
          </div>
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
