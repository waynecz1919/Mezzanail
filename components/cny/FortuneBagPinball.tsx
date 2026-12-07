"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/providers";
import clawSettings from "@/config/cny-lucky-fortune-bag-claw.json";
import { fortuneBagClawAssetMap as assets } from "@/config/cny-lucky-fortune-bag-claw-assets";
import pinballSettings from "@/config/cny-lucky-pinball.json";
import {
  BALL_RADIUS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  PEGS,
  SLOT_COUNT,
  SLOT_TOP,
  SLOT_WIDTH,
  pickRandomSlot,
  planPinballRun,
} from "@/lib/cny-pinball.mjs";
import type { PinballRun } from "@/lib/cny-pinball.mjs";
import { cnySerif } from "./cny-fonts";
import styles from "./FortuneBagPinball.module.css";

type Phase = "ready" | "requesting" | "rolling" | "landed" | "result";
type SampleResult = (typeof clawSettings.sampleResults)[number];

const soundPreferenceKey = "cny-lucky-draw-sound-enabled";
const bagColors = ["red", "gold", "pink", "teal", "orange", "jade", "wine"] as const;
const FRAME_RATE = 60;
const LAND_PAUSE_MS = 1100;

function cx(...names: Array<string | false | null | undefined>) {
  return names.filter(Boolean).join(" ");
}

function readSoundPreference(): boolean {
  try {
    return window.localStorage.getItem(soundPreferenceKey) !== "false";
  } catch {
    return true;
  }
}

export default function FortuneBagPinball() {
  const { locale } = useLanguage();
  const copy = pinballSettings.copy[locale];
  const claw = clawSettings.copy[locale];

  const [phase, setPhase] = useState<Phase>("ready");
  const [result, setResult] = useState<SampleResult | null>(null);
  const [drawError, setDrawError] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const phaseRef = useRef<Phase>("ready");
  const runRef = useRef<PinballRun | null>(null);
  const startRef = useRef(0);
  const soundRef = useRef(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bagImagesRef = useRef<HTMLImageElement[]>([]);
  const lastTickRef = useRef(0);
  const tickedFrameRef = useRef(-1);
  const landedAtRef = useRef(0);
  const audioRef = useRef<Record<string, HTMLAudioElement>>({});

  const setPhaseBoth = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    const saved = readSoundPreference();
    soundRef.current = saved;
    setSoundOn(saved);
  }, []);

  const play = useCallback((name: "start" | "tick" | "reveal", volume = 0.5) => {
    if (!soundRef.current) return;
    const files = {
      start: "/cny/lucky-draw/claw/draw-start.mp3",
      tick: "/cny/lucky-draw/claw/joystick-tick.mp3",
      reveal: "/cny/lucky-draw/claw/bag-reveal.mp3",
    } as const;
    try {
      let audio = audioRef.current[name];
      if (!audio) {
        audio = new Audio(files[name]);
        audioRef.current[name] = audio;
      }
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.currentTime = 0;
      void audio.play().catch(() => undefined);
    } catch {
      // Sound is a nicety only.
    }
  }, []);

  useEffect(() => {
    bagImagesRef.current = bagColors.map((color) => {
      const image = new window.Image();
      image.src = assets.closedBags[color].src;
      return image;
    });
  }, []);

  // One animation loop draws the board; React state only drives the text and buttons.
  useEffect(() => {
    let raf = 0;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    }

    function drawPeg(c: CanvasRenderingContext2D, x: number, y: number, r: number, bumper: boolean, glow: number) {
      if (glow > 0) {
        c.beginPath();
        c.arc(x, y, r + 8 + glow * 8, 0, Math.PI * 2);
        c.fillStyle = `rgba(255, 226, 130, ${0.28 * glow})`;
        c.fill();
      }
      const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      if (bumper) {
        g.addColorStop(0, "#ff6a5a");
        g.addColorStop(0.55, "#d3121a");
        g.addColorStop(1, "#7a0508");
      } else {
        g.addColorStop(0, "#fff7cf");
        g.addColorStop(0.5, "#f0c75a");
        g.addColorStop(1, "#a96815");
      }
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = g;
      c.fill();
      if (bumper) {
        c.lineWidth = 3;
        c.strokeStyle = "#f6d77c";
        c.stroke();
        c.fillStyle = "#ffe9a0";
        c.font = `900 ${Math.round(r * 1.05)}px "Noto Serif SC", "Songti SC", serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("福", x, y + 1);
      }
    }

    function drawBall(c: CanvasRenderingContext2D, x: number, y: number, alpha: number) {
      c.save();
      c.globalAlpha = alpha;
      c.beginPath();
      c.arc(x + 2, y + 4, BALL_RADIUS, 0, Math.PI * 2);
      c.fillStyle = "rgba(60, 0, 0, 0.35)";
      c.fill();
      const g = c.createRadialGradient(x - 4, y - 5, 2, x, y, BALL_RADIUS);
      g.addColorStop(0, "#fffbe0");
      g.addColorStop(0.45, "#ffd864");
      g.addColorStop(1, "#c98a1b");
      c.beginPath();
      c.arc(x, y, BALL_RADIUS, 0, Math.PI * 2);
      c.fillStyle = g;
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = "#8a4f0b";
      c.stroke();
      c.beginPath();
      c.arc(x, y, BALL_RADIUS * 0.58, 0, Math.PI * 2);
      c.strokeStyle = "rgba(138, 79, 11, 0.7)";
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();
    }

    function frame(now: number) {
      raf = window.requestAnimationFrame(frame);
      if (!canvas || !ctx) return;
      resize();
      const scale = canvas.width / BOARD_WIDTH;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

      const run = runRef.current;
      const current = phaseRef.current;
      let frameIndex = -1;
      if (run && (current === "rolling" || current === "landed" || current === "result")) {
        frameIndex = current === "rolling"
          ? Math.min(run.frames.length - 1, Math.floor(((now - startRef.current) / 1000) * FRAME_RATE))
          : run.frames.length - 1;
        if (current === "rolling") {
          for (const hit of run.hits) {
            if (hit.frame > tickedFrameRef.current && hit.frame <= frameIndex && now - lastTickRef.current > 70) {
              lastTickRef.current = now;
              play("tick", 0.15 + hit.strength * 0.4);
            }
          }
          tickedFrameRef.current = frameIndex;
          if (frameIndex >= run.frames.length - 1 && landedAtRef.current === 0) {
            landedAtRef.current = now;
            setPhaseBoth("landed");
          }
        }
      }

      // Slot dividers and fortune bags.
      const landedSlot = run && (current === "landed" || current === "result") ? run.slot : -1;
      ctx.lineCap = "round";
      for (let i = 0; i < SLOT_COUNT; i += 1) {
        const cx0 = i * SLOT_WIDTH + SLOT_WIDTH / 2;
        if (i === landedSlot) {
          const pulse = 0.5 + 0.5 * Math.sin(now / 160);
          ctx.fillStyle = `rgba(255, 226, 130, ${0.2 + 0.18 * pulse})`;
          ctx.fillRect(i * SLOT_WIDTH + 4, SLOT_TOP + 8, SLOT_WIDTH - 8, BOARD_HEIGHT - SLOT_TOP - 8);
        }
        const img = bagImagesRef.current[i];
        if (img && img.complete && img.naturalWidth > 0) {
          const w = SLOT_WIDTH * (i === landedSlot ? 0.86 : 0.74);
          const h = (w * img.naturalHeight) / img.naturalWidth;
          ctx.drawImage(img, cx0 - w / 2, BOARD_HEIGHT - h - 6, w, h);
        }
      }
      ctx.strokeStyle = "#e8b947";
      ctx.lineWidth = 5;
      for (let i = 1; i < SLOT_COUNT; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * SLOT_WIDTH, SLOT_TOP + 6);
        ctx.lineTo(i * SLOT_WIDTH, BOARD_HEIGHT);
        ctx.stroke();
      }

      // Pegs, lit briefly when the ball touches them.
      const glow = new Map<number, number>();
      if (run && frameIndex >= 0) {
        for (const hit of run.hits) {
          if (hit.peg < 0) continue;
          const age = frameIndex - hit.frame;
          if (age >= 0 && age < 14) glow.set(hit.peg, Math.max(glow.get(hit.peg) ?? 0, 1 - age / 14));
        }
      }
      PEGS.forEach((peg, index) => drawPeg(ctx, peg.x, peg.y, peg.r, peg.bumper, glow.get(index) ?? 0));

      // Ball with a short trail.
      if (run && frameIndex >= 0 && current !== "result") {
        for (let k = 9; k >= 1; k -= 1) {
          const past = run.frames[Math.max(0, frameIndex - k * 2)];
          ctx.beginPath();
          ctx.arc(past.x, past.y, BALL_RADIUS * (1 - k * 0.07), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 216, 100, ${0.05 + (10 - k) * 0.012})`;
          ctx.fill();
        }
        const pos = run.frames[frameIndex];
        drawBall(ctx, pos.x, pos.y, 1);
      } else if (current === "ready" || current === "requesting") {
        const bob = Math.sin(now / 420) * 3;
        drawBall(ctx, BOARD_WIDTH / 2, 44 + bob, 1);
      }

      if (current === "landed" && landedAtRef.current > 0 && now - landedAtRef.current > LAND_PAUSE_MS) {
        landedAtRef.current = -1;
        play("reveal", 0.6);
        setPhaseBoth("result");
      }
    }

    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, [play, setPhaseBoth]);

  async function handleDrawNow() {
    if (phaseRef.current !== "ready") return;
    setDrawError(false);
    setPhaseBoth("requesting");
    try {
      const response = await fetch("/api/cny/lucky-draw/draw", { method: "POST", cache: "no-store" });
      if (!response.ok) throw new Error("draw failed");
      const body = (await response.json()) as { result: SampleResult };
      setResult(body.result);
      const run = planPinballRun(pickRandomSlot(), Math.floor(Math.random() * 1_000_000));
      runRef.current = run;
      tickedFrameRef.current = -1;
      landedAtRef.current = 0;
      startRef.current = performance.now();
      play("start", 0.5);
      setPhaseBoth("rolling");
    } catch {
      setDrawError(true);
      setPhaseBoth("ready");
    }
  }

  function handleDone() {
    runRef.current = null;
    landedAtRef.current = 0;
    setResult(null);
    setPhaseBoth("ready");
  }

  function handleSoundToggle() {
    const next = !soundRef.current;
    soundRef.current = next;
    setSoundOn(next);
    try {
      window.localStorage.setItem(soundPreferenceKey, String(next));
    } catch {
      // Remembering the choice is optional.
    }
  }

  const localizedResults: ReadonlyArray<{ id: string; name: string; referenceCode: string; validity: string }> = claw.sampleResults;
  const displayResult = result ? localizedResults.find((item) => item.id === result.id) ?? localizedResults[0] : null;
  const hint = phase === "ready"
    ? copy.hints.ready
    : phase === "requesting"
      ? copy.hints.requesting
      : phase === "rolling"
        ? copy.hints.rolling
        : copy.hints.landed;
  const busy = phase !== "ready";

  return (
    <main className={cx(styles.page, cnySerif.variable)} aria-label={copy.pageLabel}>
      <section className={styles.screen}>
        <header className={styles.titleArea}>
          <Image className={styles.branch} src={assets.ui.branch} width={195} height={79} sizes="140px" alt="" aria-hidden="true" priority unoptimized />
          <p className={styles.campaign}>
            {claw.campaignEyebrow} {clawSettings.campaignYear} <span aria-hidden="true">·</span> {clawSettings.campaignName}
          </p>
          <h1>{copy.pageTitle}</h1>
        </header>

        <div className={styles.board} role="group" aria-label={copy.boardLabel}>
          <Image className={cx(styles.lantern, styles.lanternLeft)} src={assets.decorations.lanternLeft} width={80} height={155} sizes="56px" alt="" aria-hidden="true" unoptimized />
          <Image className={cx(styles.lantern, styles.lanternRight)} src={assets.decorations.lanternRight} width={64} height={146} sizes="48px" alt="" aria-hidden="true" unoptimized />
          <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
        </div>

        <footer className={styles.console}>
          <p className={styles.hint} aria-live="polite">{hint}</p>
          <button
            className={cx(styles.drawButton, locale === "zh" && styles.drawButtonCjk, busy && styles.drawButtonDisabled)}
            type="button"
            onClick={handleDrawNow}
            disabled={busy}
          >
            <span className={styles.drawLabel}>
              {phase === "requesting" ? claw.preparing : phase === "rolling" || phase === "landed" ? claw.drawing : claw.drawButton}
            </span>
          </button>
          {drawError ? <p className={styles.error} role="alert">{claw.drawError}</p> : null}
          <button className={styles.soundButton} type="button" aria-pressed={soundOn} onClick={handleSoundToggle}>
            {claw.actions.sound}: {soundOn ? claw.actions.soundOn : claw.actions.soundOff}
          </button>
        </footer>
      </section>

      {phase === "result" && displayResult ? (
        <div className={styles.resultBackdrop} role="dialog" aria-modal="true" aria-labelledby="pinball-result-heading">
          <div className={styles.resultStack}>
            <div className={styles.mascot} aria-hidden="true">
              <span className={cx(styles.greeting, styles.greetingLeft)}>{claw.resultGreetingLeft}</span>
              <span className={cx(styles.greeting, styles.greetingRight)}>{claw.resultGreetingRight}</span>
              <Image className={styles.goat} src={assets.ui.goat} width={720} height={778} sizes="(max-width: 600px) 60vw, 280px" alt="" priority unoptimized />
            </div>
            <div className={styles.resultColumn}>
              <div className={styles.resultCard}>
                <p className={styles.resultEyebrow}>{claw.result.eyebrow}</p>
                <h2 id="pinball-result-heading">{displayResult.name}</h2>
                <dl className={styles.resultDetails}>
                  <div>
                    <dt>{claw.result.referenceCode}</dt>
                    <dd>{displayResult.referenceCode}</dd>
                  </div>
                  <div>
                    <dt>{claw.result.validity}</dt>
                    <dd>{displayResult.validity}</dd>
                  </div>
                </dl>
                <p className={styles.showScreen}>{claw.result.showScreen}</p>
              </div>
              <button className={styles.doneButton} type="button" onClick={handleDone}>
                {claw.result.done}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
