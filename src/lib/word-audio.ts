import type { Accent } from "./state";

// Recorded word pronunciations (Kokoro-82M, made by `npm run audio`). One small MP3 per lemma
// and accent in public/audio/<accent>/. The site plays the file and falls back to the browser's
// own voice when a word has none yet.

/** Kokoro voices per accent, chosen by ear from the best-rated American and British ones. */
export const AUDIO_VOICES: Record<Accent, string> = { us: "af_bella", gb: "bf_emma" };

/** "look for" → "look-for". Spellings of one word ("fouetté", "fouette") share a file. */
export function audioSlug(lemma: string): string {
  return lemma
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const wordAudioPath = (lemma: string, accent: Accent) => `/audio/${accent}/${audioSlug(lemma)}.mp3`;

/** Every lemma the books can show, from lexicon keys ("snow:v" → "snow"). */
export function lexiconLemmas(lexicon: Record<string, string>): string[] {
  return [...new Set(Object.keys(lexicon).map((key) => key.split(":")[0]))].sort();
}
