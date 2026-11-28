// Reads a translator's level file (the template in the "Alau: как сдавать новую книгу" doc)
// into a SourceBook. Each text line is `English sentence || Kazakh translation`, so the
// chapter text and the sentence translations come from the same lines and cannot drift.
// Problems are collected with their line numbers instead of stopping at the first one, so
// the translator gets one complete list back. Messages are in Russian, for the translator.
import { groupKey, sentenceGroups, splitSentences } from "./publish";
import { LEVELS, type Level, type License, type PaywallConfig, type SentencesBy, type SourceBook } from "./types";

export type Issue = { line: number; message: string };

export class BookFileError extends Error {
  constructor(
    public readonly file: string,
    public readonly issues: Issue[],
  ) {
    super(`${file}:\n${issues.map((i) => `  ${i.line ? `строка ${i.line}: ` : ""}${i.message}`).join("\n")}`);
  }
}

export type LevelFile = {
  title: string;
  author: string;
  level: Level;
  genre: string;
  description: { kk: string; en: string };
  keyWords: string[];
  chapters: { title: string; paragraphs: string[]; original?: string[] }[];
  sentences: Record<string, string>;
  /** The file's СЛОВАРЬ in lexicon form: key -> "Kazakh|IPA|part of speech". */
  lexicon: Record<string, string>;
};

const HEADER = {
  КНИГА: "title",
  АВТОР: "author",
  УРОВЕНЬ: "level",
  ЖАНР: "genre",
  "ОПИСАНИЕ KK": "kk",
  "ОПИСАНИЕ EN": "en",
  "КЛЮЧЕВЫЕ СЛОВА": "keyWords",
} as const;

const CHAPTER = /^===\s*ГЛАВА\s+(\d+)\s*:\s*(.*)$/;
const TEXT = /^---\s*ТЕКСТ\s*$/;
const ORIGINAL = /^---\s*ОРИГИНАЛ\s*$/;
const DICTIONARY = /^===\s*СЛОВАРЬ\s*$/;
/** `{surface}` or `{surface|base form}`. */
const BRACES = /\{([^{}|]+)(?:\|([^{}]+))?\}/g;

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();
/** The text a reader sees: braces removed, as SourceBook.sentences keys are. */
const visible = (en: string) => collapse(en.replace(BRACES, "$1"));

/** The sentence groups the site will cut `en` into (see sentenceGroups in publish.ts). */
function groupsOf(en: string): string[] {
  const sentences = splitSentences(visible(en)).map((raw, i) => ({ id: String(i), tokens: [{ t: raw }] }));
  return sentenceGroups(sentences).map(groupKey).filter(Boolean);
}

type Line = { n: number; en: string; kk: string };

export function parseLevelFile(text: string, knownLexicon: Record<string, string> = {}): LevelFile {
  const issues: Issue[] = [];
  const header: Partial<Record<(typeof HEADER)[keyof typeof HEADER], string>> = {};
  const chapters: { title: string; lines: Line[][]; original: string[][] }[] = [];
  const lexicon: Record<string, string> = {};
  const expressions: { key: string; line: number }[] = [];
  let state: "header" | "chapter" | "text" | "original" | "dictionary" = "header";

  const rows = text.replace(/^﻿/, "").split(/\r?\n/);
  rows.forEach((raw, i) => {
    const n = i + 1;
    const row = raw.trim();
    const chapter = chapters.at(-1);

    const heading = row.match(CHAPTER);
    if (heading) {
      if (Number(heading[1]) !== chapters.length + 1) {
        issues.push({ line: n, message: `глава ${heading[1]}, а ожидалась глава ${chapters.length + 1}` });
      }
      if (!heading[2].trim()) issues.push({ line: n, message: "у главы нет названия" });
      chapters.push({ title: collapse(heading[2]), lines: [[]], original: [[]] });
      state = "chapter";
      return;
    }
    if (TEXT.test(row) || ORIGINAL.test(row)) {
      if (!chapter) issues.push({ line: n, message: `«${row}» стоит до первой строки «=== ГЛАВА 1: …»` });
      state = TEXT.test(row) ? "text" : "original";
      return;
    }
    if (DICTIONARY.test(row)) {
      state = "dictionary";
      return;
    }

    if (!row) {
      if (chapter && state === "text" && chapter.lines.at(-1)!.length) chapter.lines.push([]);
      if (chapter && state === "original" && chapter.original.at(-1)!.length) chapter.original.push([]);
      return;
    }

    switch (state) {
      case "header": {
        const field = row.match(/^([^:]+):\s*(.*)$/);
        const name = field?.[1].trim().toUpperCase() as keyof typeof HEADER | undefined;
        if (!field || !name || !(name in HEADER)) {
          issues.push({ line: n, message: `непонятная строка в шапке: «${row}»` });
        } else {
          header[HEADER[name]] = field[2].trim();
        }
        return;
      }
      case "chapter":
        issues.push({ line: n, message: "текст главы должен идти после строки «--- ТЕКСТ»" });
        return;
      case "original":
        chapter!.original.at(-1)!.push(row);
        return;
      case "dictionary": {
        const entry = row.match(/^(.+?)\s*=\s*(.+)$/);
        if (!entry) {
          issues.push({ line: n, message: "строка словаря пишется как «выражение = перевод»" });
          return;
        }
        const [, en, kk] = entry;
        const key = collapse(en).toLowerCase();
        const pos = /\s/.test(key) ? "phr" : /^[A-Z]/.test(en.trim()) ? "name" : "";
        lexicon[key] = `${kk.trim()}||${pos}`;
        return;
      }
      case "text": {
        const parts = row.split("||");
        if (parts.length !== 2) {
          issues.push({
            line: n,
            message: parts.length < 2 ? "нет «||» между английским и переводом" : "«||» встречается больше одного раза",
          });
          return;
        }
        const en = collapse(parts[0]);
        const kk = collapse(parts[1]);
        if (!en) issues.push({ line: n, message: "нет английского предложения слева от «||»" });
        if (!kk) issues.push({ line: n, message: "нет перевода справа от «||»" });
        if (/[A-Za-z]/.test(kk)) issues.push({ line: n, message: `в переводе латинские буквы: «${kk.match(/[A-Za-z]+/)![0]}»` });
        if (/[{}]/.test(kk)) issues.push({ line: n, message: "фигурные скобки ставятся только в английской части" });
        for (const m of en.matchAll(BRACES)) expressions.push({ key: collapse(m[2] ?? m[1]).toLowerCase(), line: n });
        if (/[{}]/.test(en.replace(BRACES, ""))) issues.push({ line: n, message: "незакрытая фигурная скобка" });
        chapter!.lines.at(-1)!.push({ n, en, kk });
        return;
      }
    }
  });

  for (const [name, field] of Object.entries(HEADER)) {
    if (!header[field]) issues.push({ line: 0, message: `в шапке нет строки «${name}: …»` });
  }
  if (header.level && !(LEVELS as readonly string[]).includes(header.level)) {
    issues.push({ line: 0, message: `уровень «${header.level}», а бывает только ${LEVELS.join(", ")}` });
  }
  if (chapters.length === 0) issues.push({ line: 0, message: "нет ни одной главы «=== ГЛАВА 1: …»" });
  for (const { key, line } of expressions) {
    if (!Object.hasOwn(lexicon, key) && !Object.hasOwn(knownLexicon, key)) {
      issues.push({ line, message: `выражения «${key}» нет в «=== СЛОВАРЬ»` });
    }
  }

  const sentences: Record<string, string> = {};
  const builtChapters = chapters.map((chapter, c) => {
    const paragraphs = chapter.lines.filter((p) => p.length);
    if (paragraphs.length === 0) issues.push({ line: 0, message: `в главе ${c + 1} нет текста` });
    for (const lines of paragraphs) {
      checkGroups(lines, issues);
      for (const { n, en, kk } of lines) {
        const key = visible(en);
        if (Object.hasOwn(sentences, key) && sentences[key] !== kk) {
          issues.push({ line: n, message: "это предложение уже было выше с другим переводом: переведите одинаково" });
        }
        sentences[key] = kk;
      }
    }
    const original = chapter.original.filter((p) => p.length).map((p) => p.join(" "));
    return {
      title: chapter.title,
      // `{x}` becomes `{x|x}`, the site's markup for an expression keyed by its own words.
      paragraphs: paragraphs.map((lines) =>
        lines
          .map(({ en }) => en.replace(BRACES, (_, surface: string, base?: string) => `{${surface}|${collapse(base ?? surface).toLowerCase()}}`))
          .join(" "),
      ),
      ...(original.length ? { original } : {}),
    };
  });

  if (issues.length) throw new BookFileError(header.level ? `${header.level}.txt` : "файл", issues);
  return {
    title: header.title!,
    author: header.author!,
    level: header.level as Level,
    genre: header.genre!,
    description: { kk: header.kk!, en: header.en! },
    keyWords: header.keyWords!.split(",").map((w) => collapse(w).toLowerCase()).filter(Boolean),
    chapters: builtChapters,
    sentences,
    lexicon,
  };
}

/**
 * Each line must be exactly one of the site's sentence groups. A line holding two sentences,
 * or one quote split over two lines, would leave a sentence without its own translation.
 */
function checkGroups(lines: Line[], issues: Issue[]): void {
  const expected = new Set(groupsOf(lines.map((l) => l.en).join(" ")));
  for (const line of lines) {
    if (expected.has(visible(line.en))) continue;
    const alone = groupsOf(line.en);
    issues.push({
      line: line.n,
      message:
        alone.length > 1
          ? `в строке ${alone.length} предложения, а нужно одно на строку: ${alone.map((g) => `«${g}»`).join(" / ")}`
          : "эта строка и соседняя — одно предложение: реплика вместе со словами автора пишется одной строкой",
    });
  }
}

export type ImportOptions = {
  allows: License["allows"];
  validUntil: string | null;
  paywall?: PaywallConfig;
  sentencesBy: SentencesBy;
  /** Path of the cover in /public, e.g. "/covers/the-secret-of-lake-bakaly.jpg". */
  coverImage: string;
};

/** "The Secret of Lake Bakaly" -> "the-secret-of-lake-bakaly". */
export const slugify = (title: string) =>
  title
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** The levels of one work as SourceBooks, lowest level first. */
export function toSourceBooks(levels: LevelFile[], options: ImportOptions): SourceBook[] {
  const [first] = levels;
  const work = slugify(first.title);
  const issues: Issue[] = [];
  for (const level of levels) {
    if (level.title !== first.title) issues.push({ line: 0, message: `${level.level}: КНИГА «${level.title}», а в ${first.level} — «${first.title}»` });
    if (level.author !== first.author) issues.push({ line: 0, message: `${level.level}: АВТОР «${level.author}», а в ${first.level} — «${first.author}»` });
  }
  const seen = levels.map((l) => l.level);
  for (const level of new Set(seen)) {
    if (seen.filter((l) => l === level).length > 1) issues.push({ line: 0, message: `уровень ${level} сдан дважды` });
  }
  if (!work) issues.push({ line: 0, message: "в названии книги нет латинских букв, из него не получается адрес страницы" });
  if (issues.length) throw new BookFileError("папка", issues);

  return [...levels]
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
    .map((level) => ({
      slug: `${work}-${level.level.toLowerCase()}`,
      work,
      ...(options.paywall ? { paywall: options.paywall } : {}),
      title: level.title,
      author: level.author,
      level: level.level,
      genre: level.genre,
      version: 1,
      cover: { sky: "#9CC9E8", sun: "#F4C542", hills: ["#7DB46C", "#3F7A4A"], image: options.coverImage },
      description: level.description,
      keyWords: level.keyWords,
      license: { holder: level.author, status: "active", validUntil: options.validUntil, allows: options.allows },
      chapters: level.chapters,
      sentences: level.sentences,
      sentencesBy: options.sentencesBy,
    }));
}
