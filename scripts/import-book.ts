// Loads a translator's book folder into the site (format: the "Alau: как сдавать новую книгу" doc).
//
//   npm run import-book -- "<папка>" --allows=translation,adaptation,ai,paid [--free=6 --price=490] [--by=human|ai] [--until=2027-12-31]
//
// --allows  what the author's permission (permission.pdf in the folder) allows; read it first.
// --free / --price  the paywall: free chapters and the price of all levels. Without them the book is free.
// --by      who translated the sentences: "human" (default) or "ai".
// --until   the last day of the permission, if it has one.
//
// Writes src/content/imported/<work>.json, copies the cover to public/covers/ and rewrites
// src/content/imported/index.ts. Running it again for the same book replaces that book.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { SOURCE_BOOKS } from "../src/content/books";
import { IMPORTED_BOOKS } from "../src/content/imported";
import { IRREGULAR_FORMS, LEXICON } from "../src/content/lexicon";
import { BookFileError, parseLevelFile, slugify, toSourceBooks, type LevelFile } from "../src/lib/import-book";
import { MissingGlossError, buildEdition } from "../src/lib/publish";
import { LEVELS, type ImportedWork, type License } from "../src/lib/types";

const IMPORTED_DIR = join("src", "content", "imported");

function fail(message: string): never {
  console.error(`\nНе загружено.\n${message}\n`);
  process.exit(1);
}

const args = process.argv.slice(2);
const folder = args.find((a) => !a.startsWith("--"));
const option = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
if (!folder) fail('Укажите папку: npm run import-book -- "<папка>" --allows=translation,adaptation,ai,paid');

const ALLOWS: Record<string, keyof License["allows"]> = {
  translation: "translation",
  adaptation: "adaptation",
  ai: "aiProcessing",
  paid: "paidAccess",
};
const allowsArg = option("allows");
if (allowsArg === undefined) {
  fail("Укажите --allows: что разрешил автор в permission.pdf, например --allows=translation,adaptation,paid");
}
const allows: License["allows"] = { translation: false, adaptation: false, aiProcessing: false, paidAccess: false };
for (const word of allowsArg.split(",").filter(Boolean)) {
  if (!ALLOWS[word]) fail(`--allows: непонятное слово «${word}». Бывают: ${Object.keys(ALLOWS).join(", ")}`);
  allows[ALLOWS[word]] = true;
}

const by = option("by") ?? "human";
if (by !== "human" && by !== "ai") fail("--by бывает human или ai");

const until = option("until") ?? null;
if (until !== null && !/^\d{4}-\d{2}-\d{2}$/.test(until)) fail("--until пишется как 2027-12-31");

const [free, price] = [option("free"), option("price")];
if ((free === undefined) !== (price === undefined)) fail("--free и --price указываются вместе");
const paywall = free !== undefined ? { freeChapters: Number(free), priceTenge: Number(price) } : undefined;

const files = readdirSync(folder);
const find = (pattern: RegExp) => files.find((f) => pattern.test(f));
const cover = find(/^cover\.(jpe?g|png|webp)$/i);
if (!cover) fail("В папке нет обложки cover.jpg (или .png, .webp).");
if (!find(/^permission\./i)) fail("В папке нет разрешения автора permission.pdf.");

const levels: LevelFile[] = [];
const problems: string[] = [];
for (const level of LEVELS) {
  const name = find(new RegExp(`^${level}\\.txt$`, "i"));
  if (!name) continue;
  try {
    levels.push(parseLevelFile(readFileSync(join(folder, name), "utf8"), LEXICON));
  } catch (error) {
    if (!(error instanceof BookFileError)) throw error;
    problems.push(`${name}:\n${error.issues.map((i) => `  ${i.line ? `строка ${i.line}: ` : ""}${i.message}`).join("\n")}`);
  }
}
if (problems.length) fail(`Ошибки в файлах (отправьте переводчику):\n\n${problems.join("\n\n")}`);
if (levels.length === 0) fail(`В папке нет файлов уровней: ${LEVELS.map((l) => `${l}.txt`).join(", ")}.`);

const work = slugify(levels[0].title);
const coverName = `${work}${extname(cover).toLowerCase()}`;
let books;
try {
  books = toSourceBooks(levels, { allows, validUntil: until, paywall, sentencesBy: by, coverImage: `/covers/${coverName}` });
} catch (error) {
  if (!(error instanceof BookFileError)) throw error;
  fail(error.message);
}

const handWritten = SOURCE_BOOKS.filter((b) => !IMPORTED_BOOKS.includes(b));
const clash = handWritten.find(
  (b) => b.work === work || b.title.toLowerCase() === books[0].title.toLowerCase() || books.some((n) => n.slug === b.slug),
);
if (clash) fail(`Книга «${clash.title}» (${clash.slug}) уже есть на сайте не через загрузчик. Её правят в src/content/.`);

// The expressions of this book replace those of its earlier import.
const lexicon: Record<string, string> = Object.assign({}, ...levels.map((l) => l.lexicon));
const missing = new Set<string>();
for (const book of books) {
  try {
    buildEdition(book, { lexicon: { ...LEXICON, ...lexicon }, irregular: IRREGULAR_FORMS });
  } catch (error) {
    if (!(error instanceof MissingGlossError)) fail(`${book.slug}: ${(error as Error).message}`);
    error.words.forEach((w) => missing.add(w));
  }
}

mkdirSync(IMPORTED_DIR, { recursive: true });
const data: ImportedWork = { books, lexicon };
writeFileSync(join(IMPORTED_DIR, `${work}.json`), `${JSON.stringify(data, null, 2)}\n`);
copyFileSync(join(folder, cover), join("public", "covers", coverName));

const works = readdirSync(IMPORTED_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();
writeFileSync(
  join(IMPORTED_DIR, "index.ts"),
  [
    "// Books loaded by `npm run import-book`. The command rewrites this file: do not edit it by hand.",
    'import type { ImportedWork } from "../../lib/types";',
    ...works.map((f, i) => `import work${i} from "./${f}";`),
    "",
    `const WORKS = [${works.map((_, i) => `work${i}`).join(", ")}] as unknown as ImportedWork[];`,
    "",
    "export const IMPORTED_BOOKS = WORKS.flatMap((work) => work.books);",
    "export const IMPORTED_LEXICON: Record<string, string> = Object.assign({}, ...WORKS.map((work) => work.lexicon));",
    "",
  ].join("\n"),
);

console.log(`\nЗагружено: «${books[0].title}», ${books.map((b) => b.level).join(", ")}.`);
for (const book of books) console.log(`  /read/${book.slug}`);
if (missing.size) {
  console.log(
    `\nОсталось: у ${missing.size} слов нет перевода в словаре. Добавьте их в src/content/lexicon.ts, иначе сборка упадёт:\n  ${[...missing].join(", ")}\n`,
  );
} else {
  console.log("\nВсе слова есть в словаре. Запустите npm test.\n");
}
