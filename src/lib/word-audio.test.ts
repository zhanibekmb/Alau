import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEXICON } from "../content/lexicon";
import { ACCENTS } from "./state";
import { audioSlug, lexiconLemmas, wordAudioPath } from "./word-audio";

describe("word audio files", () => {
  it("turns a lemma into a safe file name", () => {
    expect(audioSlug("look for")).toBe("look-for");
    expect(audioSlug("Mr. O'Brien")).toBe("mr-o-brien");
    expect(audioSlug("café")).toBe("cafe");
    expect(wordAudioPath("give up", "gb")).toBe("/audio/gb/give-up.mp3");
  });

  const lemmas = lexiconLemmas(LEXICON);

  // Spellings of one word ("fouetté", "fouette") share a file; that is what they sound like too.
  it("gives every word a file name", () => {
    expect(lemmas.filter((lemma) => !audioSlug(lemma))).toEqual([]);
  });

  it.each(ACCENTS)("has a recording of every word in the %s accent (run `npm run audio`)", (accent) => {
    const missing = lemmas.filter((lemma) => !existsSync(join("public", wordAudioPath(lemma, accent))));
    expect(missing).toEqual([]);
  });
});
