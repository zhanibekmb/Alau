"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { signUpHref } from "@/lib/guest-nudge";
import { useAppState } from "@/lib/store";
import { dayKey, streakOf, thisWeek, type Streak } from "@/lib/streak";
import { showToast } from "@/lib/toast";
import { useNow } from "@/lib/use-now";
import { Flame } from "./brand";
import { CheckIcon } from "./icons";

// The reading streak ("күн қатарынан"). It is meant to be seen: a badge in the phone header and
// a card in the desktop sidebar on every page, a big card on the chapter and book end screens,
// and a toast in the reader the moment today's reading extends it.

export function useStreak(): Streak | null {
  const { readingDays } = useAppState();
  const now = useNow();
  return now ? streakOf(readingDays, now) : null;
}

export const streakHint = ({ current, readToday }: Streak) =>
  readToday ? "Бүгін оқылды" : current > 0 ? "Бүгін оқып, серияны сақтаңыз" : "Бір бет оқып, серия бастаңыз";

/** A streak that ends tonight unless the reader reads today. */
const atRisk = (streak: Streak) => streak.current > 0 && !streak.readToday;

/**
 * The streak mark is the Alau flame itself: in its amber colours once today is read, and as a
 * quiet grey outline while the streak waits for today. The brand and the habit share one sign.
 */
export function StreakFlame({ lit, className = "" }: { lit: boolean; className?: string }) {
  return lit ? <Flame variant="color" className={className} /> : <Flame className={`text-[#c7c7cc] ${className}`} />;
}

/** Flame + "5 күн". Phone: outlined pill (Figma Mobile); desktop: filled coral pill (Figma Desktop). */
export function StreakChip({ className = "" }: { className?: string }) {
  const streak = useStreak();
  if (!streak) return null;
  return (
    <li
      className={`flex h-10 items-center gap-2 rounded-full border border-line px-3.5 md:border-0 md:bg-[#ff8080] md:text-white ${className}`}
      title={streakHint(streak)}
    >
      {/* On the desktop coral pill the colour flame would blur into the coral: a white one there. */}
      <StreakFlame lit={streak.readToday} className="size-5 shrink-0 md:hidden" />
      <Flame className={`hidden size-5 shrink-0 md:block ${streak.readToday ? "text-white" : "text-white/60"}`} />
      {streak.current} күн
    </li>
  );
}

/** The phone header badge: always on screen, leads to the profile. */
export function StreakBadge({ className = "" }: { className?: string }) {
  const streak = useStreak();
  const current = streak?.current ?? 0;
  const lit = streak?.readToday ?? false;
  return (
    <Link
      href="/profile"
      aria-label={`Серия: ${current} күн. ${streak ? streakHint(streak) : ""}`}
      className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-white pl-2.5 pr-3.5 text-base font-semibold tabular-nums ${
        lit ? "text-ink" : "text-muted"
      } ${className}`}
    >
      <StreakFlame lit={lit} className="size-5" />
      {current}
    </Link>
  );
}

/** Seven circles, Monday to Sunday: a flame on every day read this week. */
export function StreakWeek({ className = "", size = "sm" }: { className?: string; size?: "sm" | "lg" }) {
  const { readingDays } = useAppState();
  const now = useNow();
  if (!now) return null;
  const week = thisWeek(readingDays, now);
  const dot = size === "lg" ? "size-9" : "size-6";
  return (
    <ol className={`flex justify-between gap-1 ${className}`} aria-label="Осы апта">
      {week.map((day) => {
        const read = (readingDays[day.key] ?? 0) > 0;
        return (
          <li key={day.key} className="flex flex-col items-center gap-1" title={day.name}>
            <span className={`text-[11px] ${day.today ? "font-bold" : "font-medium opacity-60"}`}>{day.label}</span>
            {/* Colors from currentColor, so the row reads on the reader's dark themes too. */}
            <span
              className={`flex ${dot} items-center justify-center rounded-full ${
                read
                  ? "bg-accent text-on-accent"
                  : day.today
                    ? "border-[1.5px] border-dashed border-accent"
                    : day.future
                      ? "bg-current/[0.05]"
                      : "bg-current/10"
              }`}
            >
              {read && <CheckIcon className={size === "lg" ? "size-[18px]" : "size-3.5"} strokeWidth={2.5} />}
              <span className="sr-only">{read ? "оқылды" : "оқылмады"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The desktop sidebar card; folded sidebar: just the flame and the number. */
export function SidebarStreak() {
  const streak = useStreak();
  if (!streak) return null;
  const lit = streak.readToday;
  return (
    <Link
      href="/profile"
      className="block rounded-2xl border border-line bg-white p-3.5 transition-colors hover:border-[#d6d6db] collapsed:border-0 collapsed:bg-transparent collapsed:p-0"
      aria-label={`Серия: ${streak.current} күн. ${streakHint(streak)}`}
    >
      <div className="flex items-center gap-2.5 collapsed:flex-col collapsed:gap-0.5">
        <StreakFlame lit={lit} className="size-7 shrink-0" />
        <div className="collapsed:hidden">
          <p className="text-lg font-bold leading-none tabular-nums">
            {streak.current} <span className="text-sm font-semibold">күн</span>
          </p>
          <p className={`mt-1 text-xs ${atRisk(streak) ? "font-medium text-amber-700" : "text-muted"}`}>{streakHint(streak)}</p>
        </div>
        <span className="hidden text-sm font-bold tabular-nums collapsed:block">{streak.current}</span>
      </div>
      <StreakWeek className="mt-3 collapsed:hidden" />
    </Link>
  );
}

/** The big card on the chapter and book end screens. */
export function StreakHero({ delay = 0 }: { delay?: number }) {
  const streak = useStreak();
  if (!streak || streak.current === 0) return null;
  return (
    <div
      className="mt-6 w-full max-w-sm animate-card-in rounded-2xl border border-[var(--r-line)] bg-[var(--r-panel)] p-5 [animation-fill-mode:both]"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center justify-center gap-3">
        <StreakFlame lit={streak.readToday} className="streak-flare size-11" />
        <div className="text-left">
          <p className="text-4xl font-bold leading-none tabular-nums tracking-tight">{streak.current}</p>
          <p className="mt-1 text-sm font-medium text-[var(--r-muted)]">күн қатарынан</p>
        </div>
      </div>
      <StreakWeek size="lg" className="mt-5" />
      {streak.best > streak.current ? (
        <p className="mt-4 text-sm text-[var(--r-muted)]">Ең ұзақ серияңыз: {streak.best} күн</p>
      ) : streak.current > 1 ? (
        <p className="mt-4 text-sm text-[var(--r-muted)]">Бұл — сіздің ең ұзақ серияңыз</p>
      ) : null}
    </div>
  );
}

const EXTENDED_KEY = "alau-streak-extended";

/**
 * In the reader: the first reading minute of the day extends the streak, and the reader hears
 * about it once that day. A guest also gets the sign-up button, since the streak lives only here.
 */
export function useStreakExtendedToast(guest: boolean) {
  const streak = useStreak();
  const wasRead = useRef<boolean | null>(null);
  useEffect(() => {
    if (!streak) return;
    const before = wasRead.current;
    wasRead.current = streak.readToday;
    if (before !== false || !streak.readToday) return; // Only the change from "not yet" to "read".
    const today = dayKey(new Date());
    try {
      if (window.localStorage.getItem(EXTENDED_KEY) === today) return;
      window.localStorage.setItem(EXTENDED_KEY, today);
    } catch {
      return;
    }
    const text =
      streak.current === 1 ? "Серия басталды: 1 күн! Ертең де оқыңыз" : `Серия: ${streak.current} күн! Солай жалғастырыңыз`;
    showToast(
      text,
      "streak",
      6000,
      guest ? { label: "Сақтау", href: signUpHref(window.location.pathname + window.location.search) } : undefined,
    );
  }, [streak, guest]);
}
