"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Mascot } from "../brand";

// The reward moment at the end of a chapter or a book: confetti bursts out once, the mascot
// jumps in over slowly turning rays, and the numbers count up one after another.
// With "reduce motion" switched on, everything simply appears in its final state.

/** The brand's own colors only: amber in three depths, ink and a soft cream. */
const COLORS = ["#F59E0B", "#FBBF24", "#D97706", "#201F4B", "#F4E3C1"];
const CONFETTI_MS = 3200;

/** The same "random" layout on every render, so React's render stays pure. */
function noise(i: number, salt: number) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Confetti({ pieces = 70 }: { pieces?: number }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDone(true), CONFETTI_MS);
    return () => clearTimeout(timer);
  }, []);
  if (done) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden" aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const style = {
          left: `${50 + (noise(i, 1) - 0.5) * 16}%`,
          background: COLORS[i % COLORS.length],
          width: `${6 + noise(i, 2) * 6}px`,
          height: `${i % 3 === 0 ? 6 + noise(i, 2) * 6 : 12 + noise(i, 3) * 8}px`,
          borderRadius: i % 3 === 0 ? "9999px" : "2px",
          "--x": `${side * (40 + noise(i, 4) * 420)}px`,
          "--up": `${-(120 + noise(i, 5) * 260)}px`,
          "--r": `${side * (360 + noise(i, 6) * 720)}deg`,
          animationDelay: `${noise(i, 7) * 220}ms`,
          animationDuration: `${2200 + noise(i, 8) * 900}ms`,
        } as CSSProperties;
        return <span key={i} className="confetti-piece" style={style} />;
      })}
    </div>
  );
}

/** The mascot rising in once, with no decoration behind it. */
export function CelebrationHero({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <div className="celebration-jump mb-4">
      <Mascot pose="level-up" className={size === "lg" ? "size-32" : "size-28"} />
    </div>
  );
}

/** Counts from 0 up to `value` once, after `delay` ms. */
export function CountUp({ value, delay = 0 }: { value: number; delay?: number }) {
  const [still] = useState(prefersReducedMotion);
  const [shown, setShown] = useState(0);
  const animate = !still && value > 0;
  useEffect(() => {
    if (!animate) return;
    let frame = 0;
    const duration = Math.min(1200, 500 + value * 40);
    const timer = setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min((now - start) / duration, 1);
        setShown(Math.round(value * (1 - (1 - t) ** 3)));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [animate, value, delay]);
  return <>{animate ? shown : value}</>;
}

export type CelebrationStat = { value: number; label: string; icon?: ReactNode };

/** Stat cards that pop in one after another, each counting up. */
export function CelebrationStats({ stats, startDelay = 450 }: { stats: CelebrationStat[]; startDelay?: number }) {
  if (stats.length === 0) return null;
  return (
    <dl className="mt-6 flex flex-wrap justify-center gap-3">
      {stats.map(({ value, label, icon }, i) => {
        const delay = startDelay + i * 160;
        return (
          <div
            key={label}
            className="min-w-24 animate-card-in rounded-2xl border border-[var(--r-line)] bg-[var(--r-panel)] px-4 py-3 [animation-fill-mode:both]"
            style={{ animationDelay: `${delay}ms` }}
          >
            <dt className="sr-only">{label}</dt>
            <dd className="flex items-center justify-center gap-1.5 text-2xl font-bold tabular-nums">
              {icon}
              <CountUp value={value} delay={delay} />
            </dd>
            <dd className="text-sm text-[var(--r-muted)]">{label}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** A short buzz on phones that support it, once per celebration. */
export function useCelebrationBuzz() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    try {
      navigator.vibrate?.([18, 60, 28]);
    } catch {
      // Not allowed here: the screen still celebrates.
    }
  }, []);
}
