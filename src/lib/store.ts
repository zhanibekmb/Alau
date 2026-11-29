"use client";

import { useSyncExternalStore } from "react";
import {
  INITIAL_STATE,
  addWord,
  mergeProgress,
  parseStoredState,
  type AppState,
  type Progress,
  type Review,
  type SavedWord,
  type Settings,
} from "./state";
import { shouldRecordQuizAnswer } from "./chapter-quiz";
import { answer } from "./review";
import { MAX_DAY_SECONDS, dayKey } from "./streak";
import { applyServerData, type ReaderData, type SyncOp } from "./sync";

const KEY = "alau:v1";
let state: AppState = INITIAL_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function readStorage(): AppState {
  try {
    return parseStoredState(window.localStorage.getItem(KEY));
  } catch {
    return state; // Storage is blocked: keep working in memory for this visit.
  }
}

function ensureLoaded() {
  if (!loaded) {
    state = readStorage();
    loaded = true;
  }
}

function notify() {
  listeners.forEach((listener) => listener());
}

/** Always merges into what is stored now, so two tabs do not erase each other's data. */
function update(change: (current: AppState) => AppState) {
  ensureLoaded();
  const current = readStorage();
  const next = change(current);
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage is blocked or full. The change still lives in memory until the page closes.
  }
  notify();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function onStorage(event: StorageEvent) {
  if (event.key === KEY || event.key === null) {
    state = readStorage();
    notify();
  }
}

function getSnapshot() {
  ensureLoaded();
  return state;
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getSnapshot, () => INITIAL_STATE);
}

const noSubscribe = () => () => {};
/** False during server rendering and hydration, when stored data cannot be known yet. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/** Set while a reader is signed in: every change to progress or words is also queued for the server. */
let syncSink: ((op: SyncOp) => void) | null = null;
export function setSyncSink(sink: ((op: SyncOp) => void) | null) {
  syncSink = sink;
}

/** A page was read: saves progress and marks today for the streak. */
export const recordProgress = (slug: string, progress: Progress) => {
  const day = dayKey(new Date());
  let newDay = false;
  update((s) => {
    newDay = !s.readingDays[day];
    return {
      ...s,
      progress: { ...s.progress, [slug]: mergeProgress(s.progress[slug], progress) },
      readingDays: newDay ? { ...s.readingDays, [day]: 1 } : s.readingDays,
    };
  });
  syncSink?.({ type: "progress", slug, progress });
  if (newDay) syncSink?.({ type: "day", day, seconds: 1 });
};

/** Active reading time from the reader (a few seconds at a time). */
export const addReadingTime = (seconds: number) => {
  const day = dayKey(new Date());
  let total = 0;
  update((s) => {
    total = Math.min(MAX_DAY_SECONDS, (s.readingDays[day] ?? 0) + seconds);
    return { ...s, readingDays: { ...s.readingDays, [day]: total } };
  });
  syncSink?.({ type: "day", day, seconds: total });
};

/** One answer in a word review session. */
export const recordReview = (id: string, knew: boolean) => {
  let review: Review | undefined;
  update((s) => {
    review = answer(s.reviews[id], knew, Date.now());
    return { ...s, reviews: { ...s.reviews, [id]: review } };
  });
  if (review) syncSink?.({ type: "review", id, review });
};

/** A first answer in the after-chapter quiz: a miss always counts, a right answer only when due (D1). */
export const recordQuizAnswer = (id: string, correct: boolean) => {
  ensureLoaded();
  if (shouldRecordQuizAnswer(state.reviews[id], correct, Date.now())) recordReview(id, correct);
};

export const saveWord = (word: SavedWord) => {
  update((s) => ({ ...s, words: addWord(s.words, word) }));
  syncSink?.({ type: "word", word });
};

export const removeWord = (id: string) => {
  update((s) => {
    const words = { ...s.words };
    const reviews = { ...s.reviews };
    delete words[id];
    delete reviews[id];
    return { ...s, words, reviews };
  });
  syncSink?.({ type: "unword", id });
};

/** The local copy and this browser's queue as they are right now (for the sync). */
export function readReaderData(): ReaderData {
  const { progress, words, readingDays, reviews } = readStorage();
  return { progress, words, readingDays, reviews };
}

export const mergeFromServer = (server: ReaderData, pending: SyncOp[]) =>
  update((s) => applyServerData(s, server, pending));

/** After sign-out the account's reading data leaves this browser; settings and saved books stay. */
export const clearReaderData = () => update((s) => ({ ...s, progress: {}, words: {}, readingDays: {}, reviews: {} }));

export const toggleSavedBook = (slug: string) =>
  update((s) => {
    const savedBooks = { ...s.savedBooks };
    if (savedBooks[slug]) delete savedBooks[slug];
    else savedBooks[slug] = Date.now();
    return { ...s, savedBooks };
  });

export const updateSettings = (change: Partial<Settings>) =>
  update((s) => ({ ...s, settings: { ...s.settings, ...change } }));

export const clearAllData = () => update(() => INITIAL_STATE);
