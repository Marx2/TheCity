import { tx } from "../../shared/i18n.ts";

const en = {
  explored: "Explored",
  exploredLine: (pct: number) => `${pct} % of the surroundings`,
  fields: "Fields",
  fieldsLine: (fields: number, newFields: number, farmers: number) => `${fields}${newFields ? ` (${newFields} newly cleared)` : ""} · ${farmers} farmer${farmers === 1 ? "" : "s"}`,
  yield: "Yield per farmer",
  yieldLine: (pct: number, factor: number) => `${pct} %${factor < 0.92 ? " – too little land for so many hands" : factor > 1.08 ? " – plenty of land per hand" : ""}`,
  stores: "Stores",
  storesLine: (days: number) => `last for about ${days} day${days === 1 ? "" : "s"}`,
  rations: "Rations",
  rationWords: ["normal", "scant portions", "emergency rations"],
  clearing: "Clearing",
  clearingLine: (name: string, done: number, total: number) => `${name}: ${done} of ${total} fields`,
  grain: "Grain purchase",
  head: "Land &amp; food",
  headNote: "(exploration, fields, stores)",
  places: "Discovered places",
};
const de: typeof en = {
  explored: "Erkundet",
  exploredLine: (pct) => `${pct} % des Umlands`,
  fields: "Felder",
  fieldsLine: (fields, newFields, farmers) => `${fields}${newFields ? ` (davon ${newFields} neu gerodet)` : ""} · ${farmers} Bauern`,
  yield: "Ertrag je Bauer",
  yieldLine: (pct, factor) => `${pct} %${factor < 0.92 ? " – zu wenig Land für so viele Hände" : factor > 1.08 ? " – viel Land je Hand" : ""}`,
  stores: "Vorräte",
  storesLine: (days) => `reichen für etwa ${days} Tage`,
  rations: "Rationen",
  rationWords: ["normal", "knappe Portionen", "Notrationen"],
  clearing: "Rodung",
  clearingLine: (name, done, total) => `${name}: ${done} von ${total} Feldern`,
  grain: "Kornkauf",
  head: "Land &amp; Nahrung",
  headNote: "(Erkundung, Felder, Vorräte)",
  places: "Entdeckte Orte",
};
export const T = tx({ en, de });
