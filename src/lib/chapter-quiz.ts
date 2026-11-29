import { isDue, LEARNED_BOX } from "./review";
import type { Review, SavedWord } from "./state";
import { sentenceText } from "./text";
import type { BookInfo, ChapterFile, ChapterOutline, Gloss, Sentence } from "./types";

// The blitz quiz after a chapter (design: docs/designs/chapter-quiz.md, eng review D1–D5).
//
//   words the reader saved in this chapter (newest first)
//     + top-up from the chapter: key words, then phrases, then rare and long words
//       (never names or function words, never words already learned)
//   → up to 5 questions: the book's own sentence with a gap, its Kazakh translation as the hint,
//     and 4 options from the same chapter, so that by meaning exactly one fits.

export const QUIZ_SIZE = 5;
/** Parts of speech the top-up never asks about (D4): names and function words. */
export const TOP_UP_SKIP_POS = new Set(["name", "det", "pron", "prep", "conj", "num"]);
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 4;

export type QuizQuestion = {
  /** The gloss id, also the dictionary word id. */
  id: string;
  gloss: Gloss;
  /** The reader saved this word themselves. */
  saved: boolean;
  before: string;
  after: string;
  /** The gap's text as written in the options. */
  answer: string;
  options: string[];
  /** Kazakh translation of the sentence, or of the word when the book has no sentence translations. */
  hint: string;
  /** The full English sentence and its page, for saving the word to the dictionary. */
  sentence: string;
  page: number;
  /** The book's sentence object, so a quiz uses each sentence once. */
  source: Sentence;
};

type Occurrence = { page: number; sentence: Sentence; start: number; end: number; gloss: string };

/** FNV-1a: a stable order for options, so a re-render never reshuffles them. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const surfaceOf = (o: Occurrence) =>
  o.sentence.tokens
    .slice(o.start, o.end + 1)
    .map((t) => t.t)
    .join("");

/** The chapter's words, indexed once per quiz: by gloss, and how often each gloss is in each sentence. */
type ChapterIndex = { all: Occurrence[]; byGloss: Map<string, Occurrence[]>; perSentence: Map<Sentence, Map<string, number>> };

function indexChapter(file: ChapterFile): ChapterIndex {
  const all = occurrences(file);
  const byGloss = new Map<string, Occurrence[]>();
  const perSentence = new Map<Sentence, Map<string, number>>();
  for (const o of all) {
    const list = byGloss.get(o.gloss);
    if (list) list.push(o);
    else byGloss.set(o.gloss, [o]);
    const counts = perSentence.get(o.sentence) ?? new Map<string, number>();
    counts.set(o.gloss, (counts.get(o.gloss) ?? 0) + 1);
    perSentence.set(o.sentence, counts);
  }
  return { all, byGloss, perSentence };
}

/** Every word and phrase of the chapter where it stands: a phrase covers its tokens and the spaces between. */
function occurrences(file: ChapterFile): Occurrence[] {
  const found: Occurrence[] = [];
  for (const page of file.pages) {
    for (const paragraph of page.paragraphs) {
      for (const sentence of paragraph) {
        const phrases = new Map<number, Occurrence>();
        sentence.tokens.forEach((token, i) => {
          if (!token.g) return;
          if (token.ph === undefined) {
            found.push({ page: page.number, sentence, start: i, end: i, gloss: token.g });
            return;
          }
          const open = phrases.get(token.ph);
          if (open) open.end = i;
          else {
            const o = { page: page.number, sentence, start: i, end: i, gloss: token.g };
            phrases.set(token.ph, o);
            found.push(o);
          }
        });
      }
    }
  }
  return found;
}

/** Letters the blank may follow at the start of a sentence: quotes, dashes, brackets. */
const OPENING = /^[\s"“”'‘’(«—–-]*$/;

function formOf(text: string, gloss: Gloss, opening: boolean): string {
  const lower = gloss.pos === "name" ? text : text.toLowerCase();
  return opening ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
}

type Option = { text: string; gloss: Gloss };

/**
 * Up to 3 wrong options: other words of this chapter, the same part of speech first, never a word
 * of this very sentence, never the same spelling as the answer (homographs such as "saw").
 */
function distractors(target: Occurrence, gloss: Gloss, index: ChapterIndex, glosses: ChapterFile["glosses"]): Option[] {
  const inSentence = new Set(target.sentence.tokens.map((t) => t.g).filter(Boolean));
  const seen = new Set([surfaceOf(target).toLowerCase()]);
  const samePos: Option[] = [];
  const otherPos: Option[] = [];
  for (const o of index.all) {
    const other = glosses[o.gloss];
    if (!other || o.gloss === gloss.id || inSentence.has(o.gloss)) continue;
    if (other.lemma.toLowerCase() === gloss.lemma.toLowerCase()) continue;
    const text = surfaceOf(o);
    if (seen.has(text.toLowerCase())) continue;
    if (other.pos === gloss.pos) samePos.push({ text, gloss: other });
    else if (!TOP_UP_SKIP_POS.has(other.pos) || TOP_UP_SKIP_POS.has(gloss.pos)) otherPos.push({ text, gloss: other });
    else continue;
    seen.add(text.toLowerCase());
  }
  const byHash = (list: Option[]) => list.sort((a, b) => hash(gloss.id + a.text) - hash(gloss.id + b.text));
  return [...byHash(samePos), ...byHash(otherPos)].slice(0, MAX_OPTIONS - 1);
}

/**
 * One question for a gloss, in a sentence where it appears once (so the sentence does not show the
 * answer elsewhere). The reader's own sentence comes first; null when no sentence works.
 */
export function buildQuestion(
  file: ChapterFile,
  gloss: Gloss,
  saved: { sentence: string; page: number } | null,
  index: ChapterIndex = indexChapter(file),
  /** Sentences earlier questions already use: one sentence per quiz. */
  avoid: ReadonlySet<Sentence> = new Set(),
): QuizQuestion | null {
  const usable = (index.byGloss.get(gloss.id) ?? []).filter(
    (o) => !avoid.has(o.sentence) && index.perSentence.get(o.sentence)?.get(gloss.id) === 1,
  );
  if (usable.length === 0) return null;
  const own = saved
    ? (usable.find((o) => o.page === saved.page && sentenceText(o.sentence) === saved.sentence) ??
      usable.find((o) => sentenceText(o.sentence) === saved.sentence))
    : undefined;
  const target = own ?? usable[0];

  const tokens = target.sentence.tokens;
  const before = tokens.slice(0, target.start).map((t) => t.t).join("").trimStart();
  const after = tokens.slice(target.end + 1).map((t) => t.t).join("").trimEnd();
  const opening = OPENING.test(before);
  const answer = formOf(surfaceOf(target), gloss, opening);
  const others = distractors(target, gloss, index, file.glosses).map((d) => formOf(d.text, d.gloss, opening));
  const options = [...new Set([answer, ...others])];
  if (options.length < MIN_OPTIONS) return null;
  options.sort((a, b) => hash(gloss.id + "|" + a) - hash(gloss.id + "|" + b));

  const translated = target.sentence.tg !== undefined ? file.sentences?.[target.sentence.tg] : undefined;
  return {
    id: gloss.id,
    gloss,
    saved: saved !== null,
    before,
    after,
    answer,
    options,
    hint: translated ?? gloss.kk,
    sentence: sentenceText(target.sentence),
    page: target.page,
    source: target.sentence,
  };
}

/** Top-up phrases per quiz, and their longest length in words: long chunks are guessed by grammar alone. */
const MAX_TOP_UP_PHRASES = 2;
const MAX_PHRASE_WORDS = 3;

/** The words of one chapter's quiz, in order: the reader's own first, then the top-up (D4). */
export function buildChapterQuiz(
  file: ChapterFile,
  book: Pick<BookInfo, "slug" | "keyWords">,
  chapter: Pick<ChapterOutline, "firstPage" | "lastPage">,
  words: Record<string, SavedWord>,
  reviews: Record<string, Review>,
  size = QUIZ_SIZE,
): QuizQuestion[] {
  const index = indexChapter(file);
  const questions: QuizQuestion[] = [];
  const used = new Set<string>();
  // Each sentence once, and never ask a word an earlier question's sentence already showed.
  const sentences = new Set<Sentence>();
  const shown = new Set<string>();
  const take = (gloss: Gloss, saved: { sentence: string; page: number } | null): boolean => {
    if (shown.has(gloss.id)) return false;
    const q = buildQuestion(file, gloss, saved, index, sentences);
    if (!q) return false;
    questions.push(q);
    sentences.add(q.source);
    for (const t of q.source.tokens) if (t.g) shown.add(t.g);
    return true;
  };

  const own = Object.values(words)
    .filter((w) => w.slug === book.slug && w.page >= chapter.firstPage && w.page <= chapter.lastPage && file.glosses[w.id])
    .sort((a, b) => b.savedAt - a.savedAt);
  for (const word of own) {
    if (questions.length >= size) break;
    used.add(word.id);
    take(file.glosses[word.id], { sentence: word.sentence, page: word.page });
  }

  const keyWords = new Set(book.keyWords.map((k) => k.en.toLowerCase()));
  const count = new Map<string, number>();
  for (const [id, list] of index.byGloss) count.set(id, list.length);
  const candidates = [...count.keys()]
    .map((id) => file.glosses[id])
    .filter(
      (g): g is Gloss =>
        g !== undefined &&
        !used.has(g.id) &&
        !words[g.id] &&
        !TOP_UP_SKIP_POS.has(g.pos) &&
        (reviews[g.id]?.box ?? 0) < LEARNED_BOX,
    );
  const rank = (g: Gloss) => [
    keyWords.has(g.lemma.toLowerCase()) ? 0 : 1,
    g.pos === "phr" || g.lemma.includes(" ") ? 0 : 1,
    (count.get(g.id) ?? 0) <= 2 && g.lemma.length >= 5 ? 0 : 1,
    -g.lemma.length,
  ];
  candidates.sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return a.lemma.localeCompare(b.lemma);
  });
  let phrases = 0;
  for (const gloss of candidates) {
    if (questions.length >= size) break;
    const isPhrase = gloss.pos === "phr" || gloss.lemma.includes(" ");
    if (isPhrase && (phrases >= MAX_TOP_UP_PHRASES || gloss.lemma.split(/\s+/).length > MAX_PHRASE_WORDS)) continue;
    if (take(gloss, null) && isPhrase) phrases++;
  }
  return questions;
}

/**
 * Whether a first answer about a saved word goes to the Leitner schedule (D1): a miss always
 * resets it; a right answer moves it on only when the word is due, so a word reviewed this morning
 * does not jump an interval tonight.
 */
export function shouldRecordQuizAnswer(review: Review | undefined, correct: boolean, now: number): boolean {
  return !correct || isDue(review, now);
}

export type AfterChapter = { quiz: boolean; signUp: boolean; then: "next" | "finish" };

/**
 * What a forward turn from a chapter's last page shows (D2, D3, D5). Null: just turn the page
 * (or open the finish screen on the book's last page), as before the quiz existed.
 */
export function afterChapter(input: {
  /** The chapter just finished; null when the turn did not leave a chapter's last page. */
  finished: number | null;
  /** The turn leaves the book's last page. */
  lastPage: boolean;
  /** Local state and session are known. */
  ready: boolean;
  guest: boolean;
  /** Guests see the sign-up block after chapters up to this one (before the gift chapter's paywall). */
  signUpUntil: number;
  /** This chapter's end screen was not shown yet (chapterEndDue). */
  due: boolean;
  hasQuiz: boolean;
}): AfterChapter | null {
  const { finished, lastPage, ready, guest, signUpUntil, due, hasQuiz } = input;
  if (finished === null || !ready || !due) return null;
  const signUp = guest && finished <= signUpUntil;
  if (!hasQuiz && !signUp) return null;
  return { quiz: hasQuiz, signUp, then: lastPage ? "finish" : "next" };
}
