// Language definitions without any detection logic, so server/config.ts can import them
// before it decides on the world language (see shared/i18n.ts for the detected `LANG`).

export const LANGS = ["en", "de", "pl"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "en";

export const isLang = (x: unknown): x is Lang => typeof x === "string" && (LANGS as readonly string[]).includes(x);
