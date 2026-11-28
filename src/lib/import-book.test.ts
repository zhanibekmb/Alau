import { describe, expect, it } from "vitest";
import { IRREGULAR_FORMS, LEXICON } from "../content/lexicon";
import { BookFileError, parseLevelFile, toSourceBooks, type ImportOptions } from "./import-book";
import { buildEdition } from "./publish";

const HEADER = `КНИГА: The Secret of Lake Bakaly
АВТОР: Ites Shynbatyr
УРОВЕНЬ: A1
ЖАНР: Хикая
ОПИСАНИЕ KK: Екі дос көлден алтын білезік табады.
ОПИСАНИЕ EN: Two friends find a gold bracelet in a lake.
КЛЮЧЕВЫЕ СЛОВА: lake, frog
`;

const FILE = `﻿${HEADER}
=== ГЛАВА 1: The Village and Two Friends

--- ТЕКСТ
People {work a lot} in the village. || Ауылда адамдар көп жұмыс істейді.
They go to work {In the Morning}. || Олар таңертең жұмысқа барады.

"Hello! Come in," said Meirambek. || — Сәлеметсіз бе! Кіріңіз, — деді Мейрамбек.
He {got on|Get On} his bicycle. || Ол велосипедіне мінді.

--- ОРИГИНАЛ
Ауылда адамдар көп жұмыс істейді.
Олар таңертең жұмысқа барады.

Мейрамбек велосипедіне мінді.

=== СЛОВАРЬ
work a lot = көп жұмыс істеу
in the morning = таңертең
get on = (көлікке) міну
Meirambek = Мейрамбек (есім)
`;

const OPTIONS: ImportOptions = {
  allows: { translation: true, adaptation: true, aiProcessing: false, paidAccess: true },
  validUntil: null,
  sentencesBy: "human",
  coverImage: "/covers/the-secret-of-lake-bakaly.jpg",
};

const issuesOf = (text: string) => {
  try {
    parseLevelFile(text, LEXICON);
  } catch (error) {
    if (error instanceof BookFileError) return error.issues;
    throw error;
  }
  throw new Error("expected problems");
};

describe("import-book", () => {
  it("reads the template into chapters, sentence translations and expressions", () => {
    const file = parseLevelFile(FILE, LEXICON);
    expect(file).toMatchObject({ title: "The Secret of Lake Bakaly", level: "A1", keyWords: ["lake", "frog"] });
    expect(file.chapters).toEqual([
      {
        title: "The Village and Two Friends",
        paragraphs: [
          "People {work a lot|work a lot} in the village. They go to work {In the Morning|in the morning}.",
          '"Hello! Come in," said Meirambek. He {got on|get on} his bicycle.',
        ],
        original: ["Ауылда адамдар көп жұмыс істейді. Олар таңертең жұмысқа барады.", "Мейрамбек велосипедіне мінді."],
      },
    ]);
    expect(file.sentences['"Hello! Come in," said Meirambek.']).toBe("— Сәлеметсіз бе! Кіріңіз, — деді Мейрамбек.");
    expect(file.sentences["He got on his bicycle."]).toBe("Ол велосипедіне мінді.");
    expect(file.lexicon).toMatchObject({ "get on": "(көлікке) міну||phr", meirambek: "Мейрамбек (есім)||name" });
  });

  it("lists every problem with its line number", () => {
    const issues = issuesOf(`${HEADER}
=== ГЛАВА 2: Wrong Number
--- ТЕКСТ
People work in the village. They play. || Адамдар жұмыс істейді. Олар ойнайды.
"Hello! || — Сәлем!
Come in," said Aibar. || Кіріңіз, — деді Айбар.
He ran home. Ол үйге жүгірді.
She {swam fast} home. || Ол yйге тез жүзді.
`);
    const at = (line: number) => issues.filter((i) => i.line === line).map((i) => i.message);
    expect(at(9)[0]).toMatch(/ожидалась глава 1/);
    expect(at(11)[0]).toMatch(/2 предложения/);
    expect(at(12)[0]).toMatch(/одно предложение/);
    expect(at(13)[0]).toMatch(/одно предложение/);
    expect(at(14)[0]).toMatch(/нет «\|\|»/);
    expect(at(15)).toEqual(
      expect.arrayContaining([expect.stringMatching(/латинские буквы/), expect.stringMatching(/«swam fast» нет/)]),
    );
  });

  it("asks for the header and at least one chapter", () => {
    const messages = issuesOf("КНИГА: Test\nУРОВЕНЬ: C2\n").map((i) => i.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/АВТОР/),
        expect.stringMatching(/уровень «C2»/),
        expect.stringMatching(/нет ни одной главы/),
      ]),
    );
  });

  it("makes a book that builds, with a translator's sentences and no AI permission", () => {
    const file = parseLevelFile(FILE, LEXICON);
    const [book] = toSourceBooks([file], OPTIONS);
    expect(book).toMatchObject({ slug: "the-secret-of-lake-bakaly-a1", work: "the-secret-of-lake-bakaly", sentencesBy: "human" });
    const edition = buildEdition(book, { lexicon: { ...LEXICON, ...file.lexicon }, irregular: IRREGULAR_FORMS });
    expect(edition.chapters[0].sentencesBy).toBe("human");
    expect(Object.values(edition.chapters[0].sentences!)).toHaveLength(4);
    expect(edition.staleSentences).toEqual([]);
  });

  it("refuses two files of one level or of different books", () => {
    const file = parseLevelFile(FILE, LEXICON);
    expect(() => toSourceBooks([file, file], OPTIONS)).toThrow(/A1 сдан дважды/);
    expect(() => toSourceBooks([file, { ...file, level: "A2", title: "Other" }], OPTIONS)).toThrow(/КНИГА «Other»/);
  });
});
