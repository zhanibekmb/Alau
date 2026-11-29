"use client";

import type { Accent } from "./state";
import { wordAudioPath } from "./word-audio";

// Word pronunciation. A recorded Kokoro file when the word has one (word-audio.ts), otherwise
// the browser's own speech synthesis. The voice follows the accent chosen in the profile.

export function canSpeak(): boolean {
  return typeof window !== "undefined" && ("Audio" in window || "speechSynthesis" in window);
}

let playing: HTMLAudioElement | null = null;

export function speak(text: string, accent: Accent) {
  if (typeof window === "undefined") return;
  playing?.pause();
  window.speechSynthesis?.cancel();
  if (!("Audio" in window)) return speakWithBrowser(text, accent);
  const audio = new Audio(wordAudioPath(text, accent));
  playing = audio;
  // A word without a file (a book added after the last `npm run audio`) rejects here.
  audio.play().catch((error: unknown) => {
    if (playing === audio && !(error instanceof DOMException && error.name === "AbortError")) speakWithBrowser(text, accent);
  });
}

/** Voices that sound like a person rather than a robot, best first, by name. */
const GOOD_VOICE = [/natural/i, /neural/i, /premium|enhanced/i, /google/i, /samantha|daniel|serena|aria|jenny|sonia|libby/i];

function speakWithBrowser(text: string, accent: Accent) {
  if (!("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = accent === "gb" ? "en-GB" : "en-US";
  utterance.rate = 0.9;
  const voices = window.speechSynthesis.getVoices();
  const sameLang = voices.filter((v) => v.lang.replace("_", "-") === utterance.lang);
  const english = sameLang.length > 0 ? sameLang : voices.filter((v) => v.lang.startsWith("en"));
  const voice = GOOD_VOICE.map((re) => english.find((v) => re.test(v.name))).find(Boolean) ?? english[0];
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}
