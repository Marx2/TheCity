// Fills the static texts of the HTML pages in the language of the world (see client/text/html.ts).
// Markup: data-i18n="key" (textContent), data-i18n-html (innerHTML), data-i18n-title, data-i18n-placeholder, data-i18n-aria-label.
import { LANG } from "../shared/i18n.ts";
import { HTML } from "./text/html.ts";

const ATTRS: [string, string | null][] = [
  ["data-i18n", null], ["data-i18n-html", "html"], ["data-i18n-title", "title"],
  ["data-i18n-placeholder", "placeholder"], ["data-i18n-aria-label", "aria-label"],
];

export function applyStaticText(root: ParentNode = document) {
  document.documentElement.lang = LANG;
  for (const [attr, target] of ATTRS) {
    for (const el of root.querySelectorAll<HTMLElement>(`[${attr}]`)) {
      const key = el.getAttribute(attr)!;
      const text = HTML[key];
      if (text === undefined) { console.warn(`[i18n] missing static text "${key}"`); continue; }
      if (target === null) el.textContent = text;
      else if (target === "html") el.innerHTML = text;
      else el.setAttribute(target, text);
    }
  }
}
