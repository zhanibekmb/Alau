"use client";

import Link from "next/link";
import { signUpHref } from "@/lib/guest-nudge";
import { useAppState } from "@/lib/store";
import { minutesToday } from "@/lib/streak";
import type { BookInfo } from "@/lib/types";
import { GoogleSignUp } from "../google-sign-up";
import { ArrowRightIcon } from "../icons";
import { StreakHero } from "../streak";
import { CelebrationHero, CelebrationStats, Confetti, useCelebrationBuzz } from "./celebration";

// "Тарау аяқталды!": shown to a guest who has just turned the last page of a free chapter
// (design "Регистрация как награда, а не стена", step 2). Signing up keeps what they have just
// earned; "Келесі тарау" goes on without it, so saying no costs nothing.

const SHOWN_KEY = (slug: string) => `alau-chapter-end:${slug}`;

/** True when this chapter's screen was not shown yet (the highest chapter shown is stored per book). */
export function chapterEndDue(slug: string, chapter: number): boolean {
  try {
    const shown = Number(window.localStorage.getItem(SHOWN_KEY(slug)) ?? 0);
    return !(Number.isFinite(shown) && chapter <= shown);
  } catch {
    return true; // Storage blocked: showing it again is better than never.
  }
}

export function markChapterEndShown(slug: string, chapter: number): void {
  try {
    window.localStorage.setItem(SHOWN_KEY(slug), String(chapter));
  } catch {
    // Nothing to remember it in.
  }
}

export function ChapterEnd({
  book,
  chapter,
  googleEnabled,
  onNext,
}: {
  book: BookInfo;
  chapter: number;
  googleEnabled: boolean;
  onNext: () => void;
}) {
  const { words, readingDays } = useAppState();
  useCelebrationBuzz();
  const nextChapter = book.chapters.find((c) => c.n === chapter + 1);
  const returnTo = `/read/${book.slug}?page=${nextChapter?.firstPage ?? 1}`;

  const savedHere = Object.values(words).filter((w) => w.slug === book.slug).length;
  const minutes = minutesToday(readingDays, new Date());
  const stats = [
    { value: savedHere, label: "сөз сақталды" },
    { value: minutes, label: "минут бүгін" },
  ].filter((s) => s.value > 0);

  return (
    <section className="flex flex-col items-center py-8 text-center md:py-12" aria-labelledby="chapter-end-title">
      <Confetti pieces={50} />
      <CelebrationHero />
      <h2 id="chapter-end-title" className="animate-card-in text-3xl font-bold [animation-delay:250ms] [animation-fill-mode:both]">
        {chapter}-тарау аяқталды!
      </h2>

      <CelebrationStats stats={stats} />
      <StreakHero delay={450 + stats.length * 160} />

      <p className="mt-5 max-w-sm text-[var(--r-muted)]">
        Бұл нәтиже әзірге тек осы браузерде. Сақтап қойсаңыз, телефонда да, компьютерде де жалғастырасыз.
      </p>

      <div className="mt-6 flex w-full max-w-sm flex-col gap-3">
        <GoogleSignUp
          next={returnTo}
          source="chapter_end"
          label={googleEnabled ? "Google арқылы сақтау" : "Тегін тіркеліп, сақтау"}
          googleEnabled={googleEnabled}
          className="bg-accent text-on-accent shadow-md shadow-accent/30"
        />
        {googleEnabled && (
          <Link href={signUpHref(returnTo, "chapter_end")} className="text-sm font-medium text-amber-700 underline underline-offset-2">
            Email арқылы
          </Link>
        )}
        <button
          type="button"
          onClick={onNext}
          className="mt-2 flex h-12 items-center justify-center gap-2 rounded-2xl border border-[var(--r-line)] font-medium"
        >
          {nextChapter ? "Келесі тарау" : "Жалғастыру"}
          <ArrowRightIcon className="size-5" />
        </button>
      </div>
    </section>
  );
}
