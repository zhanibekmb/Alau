"use client";

import { useEffect, useRef, useState } from "react";
import type { QuizQuestion } from "@/lib/chapter-quiz";
import { speak } from "@/lib/speak";
import { recordQuizAnswer, saveWord, useAppState } from "@/lib/store";
import type { BookInfo } from "@/lib/types";
import { ArrowRightIcon, CheckIcon, CloseIcon } from "../icons";

// The blitz quiz after a chapter (src/lib/chapter-quiz.ts builds the questions).
//
//   question ─ tap an option ─┬─ right → green, the word sounds, next question
//                             └─ wrong → red + the right one green, the word sounds,
//                                        «Келесі», and the question comes back once at the end
//   last question → result: score, the words, «Сөздікке қосу» for missed words not saved yet
//
// Keys: 1–4 choose, Enter goes on after a miss. «Өткізу» leaves at any time.

const NEXT_AFTER_RIGHT_MS = 800;

export function ChapterQuiz({
  questions,
  book,
  doneLabel,
  onDone,
}: {
  questions: QuizQuestion[];
  book: Pick<BookInfo, "slug" | "title">;
  doneLabel: string;
  onDone: () => void;
}) {
  const { settings } = useAppState();
  const [queue, setQueue] = useState(() => questions.map((_, i) => i));
  const [position, setPosition] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  /** First attempt per word: what the score and the dictionary schedule count. */
  const [first, setFirst] = useState<Record<string, boolean>>({});
  const [again, setAgain] = useState<Set<number>>(() => new Set());
  const [finished, setFinished] = useState(false);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const index = queue[position];
  const question = questions[index];

  const next = () => {
    clearTimeout(timer.current);
    setPicked(null);
    if (position + 1 < queue.length) setPosition(position + 1);
    else setFinished(true);
  };

  const pick = (option: string) => {
    if (picked !== null || !question) return;
    setPicked(option);
    const correct = option === question.answer;
    speak(question.gloss.lemma, settings.accent);
    if (!(question.id in first)) {
      setFirst((f) => ({ ...f, [question.id]: correct }));
      if (question.saved) recordQuizAnswer(question.id, correct);
    }
    if (correct) timer.current = setTimeout(next, NEXT_AFTER_RIGHT_MS);
    else if (!again.has(index)) {
      setAgain((a) => new Set(a).add(index));
      setQueue((q) => [...q, index]);
    }
  };

  useEffect(() => {
    if (finished) return;
    const onKey = (event: KeyboardEvent) => {
      const n = Number(event.key);
      if (n >= 1 && n <= (question?.options.length ?? 0)) pick(question!.options[n - 1]);
      else if (event.key === "Enter" && picked !== null && picked !== question?.answer) next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (finished) {
    const right = questions.filter((q) => first[q.id]).length;
    // Top-up words the reader missed: never in the dictionary when the quiz was built.
    const missed = questions.filter((q) => first[q.id] === false && !q.saved);
    const addMissed = () => {
      for (const q of missed) {
        saveWord({ ...q.gloss, slug: book.slug, bookTitle: book.title, page: q.page, sentence: q.sentence, savedAt: Date.now() });
      }
      setAdded(true);
    };
    return (
      <section className="mx-auto flex w-full max-w-md flex-col items-center py-8 text-center md:py-12" aria-labelledby="quiz-result">
        <p className="text-sm font-medium text-[var(--r-muted)]">Тарауды бекіту</p>
        <h2 id="quiz-result" className="mt-1 text-4xl font-bold tabular-nums tracking-tight">
          {right} / {questions.length}
        </h2>
        <p className="mt-1 text-[var(--r-muted)]">
          {right === questions.length
            ? "Барлығы дұрыс!"
            : missed.length > 0 && !added
              ? "Қателескен сөздерді сөздікке қосып, кейін қайталаңыз."
              : "Қателескен сөздер сөздікте жақында қайталанады."}
        </p>

        <ul className="mt-6 w-full divide-y divide-[var(--r-line)] rounded-2xl border border-[var(--r-line)] bg-[var(--r-panel)] text-left">
          {questions.map((q) => (
            <li key={q.id} className="flex items-center gap-3 px-4 py-3">
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
                  first[q.id] ? "bg-emerald-500/15 text-emerald-600" : "bg-rose-500/15 text-rose-600"
                }`}
              >
                {first[q.id] ? <CheckIcon className="size-4" strokeWidth={2.5} /> : <CloseIcon className="size-4" strokeWidth={2.5} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold" lang="en">{q.gloss.lemma}</span>
                <span className="block text-sm text-[var(--r-muted)]" lang="kk">{q.gloss.kk}</span>
              </span>
            </li>
          ))}
        </ul>

        {missed.length > 0 && (
          <button
            type="button"
            onClick={addMissed}
            disabled={added}
            className="mt-4 w-full rounded-2xl border border-[var(--r-line)] px-4 py-3 font-medium transition-colors enabled:hover:border-accent disabled:text-[var(--r-muted)]"
          >
            {added ? "Сөздікке қосылды" : `Қателескен сөздерді сөздікке қосу (${missed.length})`}
          </button>
        )}
        <button
          type="button"
          onClick={onDone}
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent font-semibold text-on-accent shadow-md shadow-accent/30"
        >
          {doneLabel}
          <ArrowRightIcon className="size-5" />
        </button>
      </section>
    );
  }

  if (!question) return null;
  const answered = picked !== null;
  const right = picked === question.answer;

  return (
    <section className="mx-auto flex w-full max-w-xl flex-col py-6 md:py-10" aria-labelledby="quiz-title">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="quiz-title" className="font-semibold">Тарауды бекіту</h2>
          <p className="text-sm text-[var(--r-muted)]">Сөйлемді толықтырыңыз</p>
        </div>
        <button type="button" onClick={onDone} className="rounded-lg px-2 py-1 text-sm font-medium text-[var(--r-muted)] hover:underline">
          Өткізу
        </button>
      </div>

      <div className="mt-4 flex gap-1.5" aria-hidden="true">
        {queue.map((_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < position || (i === position && answered) ? "bg-accent" : "bg-[var(--r-line)]"}`} />
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {position + 1} / {queue.length}
        {answered ? (right ? ". Дұрыс" : `. Дұрысы: ${question.answer}`) : ""}
      </p>

      <div key={position} className="mt-6 animate-card-in rounded-3xl border border-[var(--r-line)] bg-[var(--r-panel)] p-5 md:p-6">
        <p className="text-sm leading-relaxed text-[var(--r-muted)]" lang="kk">
          {question.hint}
        </p>
        <p className="mt-3 text-xl leading-relaxed md:text-2xl" lang="en">
          {question.before}
          <span
            className={`mx-0.5 inline-block min-w-[4ch] border-b-2 px-1 text-center font-semibold ${
              answered ? (right ? "border-emerald-500 text-emerald-600" : "border-accent text-accent") : "border-[var(--r-muted)] text-transparent"
            }`}
          >
            {answered ? question.answer : question.answer.replace(/./g, " ")}
          </span>
          {question.after}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {question.options.map((option, i) => {
          const isAnswer = option === question.answer;
          const state = !answered
            ? "border-[var(--r-line)] bg-[var(--r-panel)] hover:border-accent"
            : isAnswer
              ? "border-emerald-500 bg-emerald-500/10"
              : option === picked
                ? "border-rose-500 bg-rose-500/10"
                : "border-[var(--r-line)] bg-[var(--r-panel)] opacity-50";
          // Text keeps the theme colour (readable on night/forest/sepia); the mark carries the state.
          const mark = answered && (isAnswer || option === picked);
          return (
            <button
              key={option}
              type="button"
              onClick={() => pick(option)}
              disabled={answered}
              className={`flex min-h-14 items-center gap-2 rounded-2xl border-2 px-3.5 py-3 text-left font-medium transition-colors ${state}`}
              lang="en"
            >
              <span className="hidden size-6 shrink-0 items-center justify-center rounded-md bg-[var(--r-line)] text-xs text-[var(--r-muted)] md:flex">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 break-words">{option}</span>
              {mark &&
                (isAnswer ? (
                  <CheckIcon className="size-5 shrink-0 text-emerald-500" strokeWidth={2.5} />
                ) : (
                  <CloseIcon className="size-5 shrink-0 text-rose-500" strokeWidth={2.5} />
                ))}
            </button>
          );
        })}
      </div>

      {answered && !right && (
        <button
          type="button"
          onClick={next}
          className="mt-4 flex h-12 items-center justify-center gap-2 rounded-2xl bg-accent font-semibold text-on-accent shadow-md shadow-accent/30"
        >
          Келесі
          <ArrowRightIcon className="size-5" />
        </button>
      )}
    </section>
  );
}
