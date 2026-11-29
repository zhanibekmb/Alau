import { describe, expect, it } from "vitest";
import { SOURCE_BOOKS } from "../content/books";
import { IRREGULAR_FORMS, LEXICON } from "../content/lexicon";
import { afterChapter, buildChapterQuiz, buildQuestion, QUIZ_SIZE, shouldRecordQuizAnswer, TOP_UP_SKIP_POS } from "./chapter-quiz";
import { buildEdition } from "./publish";
import { answer, LEARNED_BOX } from "./review";
import type { Review, SavedWord } from "./state";
import { sentenceText } from "./text";
import type { ChapterFile } from "./types";

const dictionary = { lexicon: LEXICON, irregular: IRREGULAR_FORMS };
const edition = (slug: string) => {
  const source = SOURCE_BOOKS.find((b) => b.slug === slug)!;
  return buildEdition({ ...source, paywall: undefined }, dictionary);
};
const foal = edition("the-little-foal");
const foal1 = foal.chapters[0];
const bakaly = edition("secret-of-lake-bakaly-a1");
const bakaly1 = bakaly.chapters[0];

/** A saved word as the reader stores it, taken from the first sentence of the chapter that has `id`. */
function saved(file: ChapterFile, id: string, savedAt: number): SavedWord {
  for (const page of file.pages)
    for (const paragraph of page.paragraphs)
      for (const sentence of paragraph)
        if (sentence.tokens.some((t) => t.g === id)) {
          const g = file.glosses[id];
          return { ...g, slug: file.slug, bookTitle: "", page: page.number, sentence: sentenceText(sentence), savedAt };
        }
  throw new Error(`${id} not in chapter`);
}

const fullText = (q: { before: string; answer: string; after: string }) => `${q.before}${q.answer}${q.after}`;

describe("chapter quiz: which words", () => {
  it("makes a full quiz from the chapter alone when the reader saved nothing", () => {
    const quiz = buildChapterQuiz(foal1, foal.info, foal.info.chapters[0], {}, {});
    expect(quiz).toHaveLength(QUIZ_SIZE);
    expect(quiz.every((q) => !q.saved)).toBe(true);
  });

  it("asks the reader's own words first, newest first, then tops up", () => {
    const words = { foal: saved(foal1, "foal", 1), steppe: saved(foal1, "steppe", 2) };
    const quiz = buildChapterQuiz(foal1, foal.info, foal.info.chapters[0], words, {});
    expect(quiz.slice(0, 2).map((q) => q.id)).toEqual(["steppe", "foal"]);
    expect(quiz.slice(2).every((q) => !q.saved)).toBe(true);
    expect(quiz).toHaveLength(QUIZ_SIZE);
  });

  it("ignores saved words from other chapters and other books", () => {
    const other = { ...saved(foal1, "foal", 1), page: foal.info.chapters[1].firstPage };
    const quiz = buildChapterQuiz(foal1, foal.info, foal.info.chapters[0], { foal: other }, {});
    expect(quiz.find((q) => q.id === "foal")?.saved ?? false).toBe(false);
  });

  it("never tops up with names, function words or words already learned (D4)", () => {
    for (const { file, info } of [
      { file: foal1, info: foal.info },
      { file: bakaly1, info: bakaly.info },
    ]) {
      const first = buildChapterQuiz(file, info, info.chapters[0], {}, {});
      expect(first.some((q) => TOP_UP_SKIP_POS.has(q.gloss.pos))).toBe(false);
      const learned: Record<string, Review> = Object.fromEntries(
        first.map((q) => [q.id, { box: LEARNED_BOX, due: 0, reviewedAt: 0 }]),
      );
      const next = buildChapterQuiz(file, info, info.chapters[0], {}, learned);
      expect(next.some((q) => learned[q.id])).toBe(false);
    }
  });

  it("keeps a saved name: the reader chose it", () => {
    const name = Object.values(foal1.glosses).find((g) => g.pos === "name");
    if (!name) return;
    const quiz = buildChapterQuiz(foal1, foal.info, foal.info.chapters[0], { [name.id]: saved(foal1, name.id, 1) }, {});
    expect(quiz[0]?.id).toBe(name.id);
  });

  it("uses each sentence once and never asks a word an earlier sentence showed", () => {
    for (const { file, info } of [
      { file: foal1, info: foal.info },
      { file: bakaly1, info: bakaly.info },
    ]) {
      const quiz = buildChapterQuiz(file, info, info.chapters[0], {}, {});
      expect(new Set(quiz.map((q) => q.source)).size).toBe(quiz.length);
      quiz.forEach((q, i) => {
        for (const earlier of quiz.slice(0, i)) expect(earlier.source.tokens.some((t) => t.g === q.id)).toBe(false);
      });
    }
  });
});

describe("chapter quiz: one question", () => {
  it("puts the gap where the word stands and gives the sentence's Kazakh translation", () => {
    const q = buildQuestion(foal1, foal1.glosses.foal, null)!;
    expect(fullText(q)).toBe(q.sentence);
    expect(q.hint).toBe(foal1.sentences![q.source.tg!]);
  });

  it("asks in the reader's own sentence when the word appears there once", () => {
    const word = saved(foal1, "steppe", 1);
    const q = buildQuestion(foal1, foal1.glosses.steppe, { sentence: word.sentence, page: word.page })!;
    expect(q.sentence).toBe(word.sentence);
  });

  it("falls back to another sentence when the saved one is gone (edited book)", () => {
    const q = buildQuestion(foal1, foal1.glosses.steppe, { sentence: "A sentence that is no longer there.", page: 1 });
    expect(q).not.toBeNull();
  });

  it("never picks a sentence that shows the answer twice", () => {
    const twice = Object.keys(foal1.glosses).find((id) =>
      foal1.pages.some((p) => p.paragraphs.some((par) => par.some((s) => s.tokens.filter((t) => t.g === id).length > 1))),
    );
    if (!twice) return;
    const q = buildQuestion(foal1, foal1.glosses[twice], null);
    if (q) expect(q.source.tokens.filter((t) => t.g === twice)).toHaveLength(1);
  });

  it("blanks a whole phrase", () => {
    const phrase = Object.values(foal1.glosses).find((g) => g.pos === "phr" && g.lemma.includes(" "))!;
    const q = buildQuestion(foal1, phrase, null)!;
    expect(q.answer.toLowerCase().split(" ").length).toBeGreaterThan(1);
    expect(fullText(q).toLowerCase()).toBe(q.sentence.toLowerCase());
  });

  it("writes every option in one case, capitalized when the gap opens the sentence", () => {
    for (const q of [...buildChapterQuiz(foal1, foal.info, foal.info.chapters[0], {}, {}), ...buildChapterQuiz(bakaly1, bakaly.info, bakaly.info.chapters[0], {}, {})]) {
      const opening = q.before.trim() === "" || /^[\s"“'‘(«—–-]*$/.test(q.before);
      for (const o of q.options) {
        if (opening) expect(o.charAt(0)).toBe(o.charAt(0).toUpperCase());
        else expect(o).toBe(o.toLowerCase());
      }
    }
  });

  it("gives 4 different options: the answer once, none from the same sentence", () => {
    for (const q of buildChapterQuiz(bakaly1, bakaly.info, bakaly.info.chapters[0], {}, {})) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
      expect(q.options.filter((o) => o === q.answer)).toHaveLength(1);
      const sentenceWords = q.sentence.toLowerCase();
      for (const o of q.options) if (o !== q.answer) expect(sentenceWords.includes(` ${o.toLowerCase()} `)).toBe(false);
    }
  });

  it("keeps the same option order on every build", () => {
    const a = buildQuestion(foal1, foal1.glosses.foal, null)!;
    const b = buildQuestion(foal1, foal1.glosses.foal, null)!;
    expect(a.options).toEqual(b.options);
  });
});

describe("chapter quiz: the dictionary schedule (D1)", () => {
  const now = 1_000_000_000_000;
  const day = 24 * 60 * 60 * 1000;

  it("always records a miss", () => {
    expect(shouldRecordQuizAnswer(undefined, false, now)).toBe(true);
    expect(shouldRecordQuizAnswer({ box: 3, due: now + 5 * day, reviewedAt: now }, false, now)).toBe(true);
  });

  it("records a right answer only when the word is due", () => {
    const reviewedThisMorning = answer(undefined, true, now - 3600_000);
    expect(shouldRecordQuizAnswer(reviewedThisMorning, true, now)).toBe(false);
    expect(shouldRecordQuizAnswer(undefined, true, now)).toBe(true);
    expect(shouldRecordQuizAnswer({ box: 1, due: now - 1, reviewedAt: now - day }, true, now)).toBe(true);
  });
});

describe("after a chapter (D2, D3, D5)", () => {
  const base = { finished: 1, lastPage: false, ready: true, guest: false, signUpUntil: 2, due: true, hasQuiz: true };

  it.each([
    ["guest on a free chapter", { guest: true }, { quiz: true, signUp: true, then: "next" }],
    ["guest, no quiz words: sign-up as before", { guest: true, hasQuiz: false }, { quiz: false, signUp: true, then: "next" }],
    ["signed-in reader", {}, { quiz: true, signUp: false, then: "next" }],
    ["last free chapter before the paywall", { guest: true, finished: 3 }, { quiz: true, signUp: false, then: "next" }],
    ["last chapter of the book", { finished: 4, lastPage: true }, { quiz: true, signUp: false, then: "finish" }],
  ])("%s", (_, change, expected) => {
    expect(afterChapter({ ...base, ...change })).toEqual(expected);
  });

  it.each([
    ["a turn inside a chapter", { finished: null }],
    ["the screen was already shown", { due: false }],
    ["state or session not known yet", { ready: false }],
    ["signed in and no quiz words", { hasQuiz: false }],
  ])("just turns the page: %s", (_, change) => {
    expect(afterChapter({ ...base, ...change })).toBeNull();
  });
});
