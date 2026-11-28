// Books loaded by `npm run import-book`. The command rewrites this file: do not edit it by hand.
import type { ImportedWork } from "../../lib/types";

const WORKS = [] as unknown as ImportedWork[];

export const IMPORTED_BOOKS = WORKS.flatMap((work) => work.books);
export const IMPORTED_LEXICON: Record<string, string> = Object.assign({}, ...WORKS.map((work) => work.lexicon));
