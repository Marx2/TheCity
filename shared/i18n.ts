// Language selection, shared by server and client.
//
// A world has exactly one language. It is chosen when the world is created (THECITY_LANG / --lang,
// default English), stored in the save file and never changes afterwards. Everything the world
// writes into its own state (names, chronicle, memories, newspaper, ...) is therefore in that language.
//
// Server: server/config.ts resolves the language and exports it as process.env.THECITY_LANG
//         before any text module is evaluated.
// Client: the server injects `window.__THECITY_LANG__` into the served HTML.
//
// Text lives in `text/<module>.ts` files next to the code that uses it:
//   const en = { ... };
//   const de: typeof en = { ... };      // the compiler enforces that every language has every key
//   export const T = tx({ en, de });    // picks the table of the world's language
// Adding a language = add it to LANGS; every `tx({ ... })` call then fails to compile until it has a table.

import { DEFAULT_LANG, LANGS, isLang, type Lang } from "./lang.ts";
export { DEFAULT_LANG, LANGS, isLang, type Lang };

function detect(): Lang {
  const g = globalThis as { __THECITY_LANG__?: unknown; process?: { env?: Record<string, string | undefined> } };
  const v = g.__THECITY_LANG__ ?? g.process?.env?.THECITY_LANG;
  return isLang(v) ? v : DEFAULT_LANG;
}

/** the language of this world (fixed for the lifetime of the process) */
export const LANG: Lang = detect();

/** pick the table for the world's language */
export const tx = <T>(tables: Record<Lang, T>): T => tables[LANG];

/** BCP 47 locale for number/date formatting */
export const LOCALE: Record<Lang, string> = { en: "en-GB", de: "de-DE", pl: "pl-PL" };
