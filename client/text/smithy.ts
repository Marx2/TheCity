import { tx } from "../../shared/i18n.ts";

const en = {
  phase: { schichten: "wood is being stacked", brennt: "smouldering", kuehlt: "cooling" } as Record<string, string>,
  goods: { holzkohle: "Charcoal", erz: "Ore", eisen: "Iron", werkzeug: "Tools", naegel: "Nails", spiesse: "Spears" },
  head: "Smithy &amp; goods",
  headNote: "(charcoal burners, ore mine, forge)",
  stack: "Charcoal stack",
  stackLine: (phaseText: string, days: number | undefined, wood: number | undefined, fire: boolean) => `${phaseText}${days !== undefined ? ` (${days} d. to go)` : ""}${wood !== undefined ? ` · ${wood} wood` : ""}${fire ? " · burnt through!" : ""}`,
  noStack: "none",
  mine: "Ore mine",
  closed: "closed",
  workers: "Workers",
  workersLine: (c: number, m: number, s: number) => `${c} charcoal burner${c === 1 ? "" : "s"} · ${m} miner${m === 1 ? "" : "s"} · ${s} smith${s === 1 ? "" : "s"}`,
  tools: "Tools",
  toolsLine: (pct: number, worn: number, orders: number, hardened: boolean) => `${pct} % on average${worn ? ` · ${worn} worn out` : ""}${orders ? ` · ${orders} on order` : ""}${hardened ? " · hardened (oak bark)" : ""}`,
  toolTitle: "Condition of tools: affects work output",
};
const de: typeof en = {
  phase: { schichten: "Holz wird aufgeschichtet", brennt: "schwelt", kuehlt: "kühlt aus" },
  goods: { holzkohle: "Holzkohle", erz: "Erz", eisen: "Eisen", werkzeug: "Werkzeug", naegel: "Nägel", spiesse: "Spieße" },
  head: "Schmiede &amp; Waren",
  headNote: "(Köhler, Erzgrube, Esse)",
  stack: "Kohlenmeiler",
  stackLine: (phaseText, days, wood, fire) => `${phaseText}${days !== undefined ? ` (noch ${days} T.)` : ""}${wood !== undefined ? ` · ${wood} Holz` : ""}${fire ? " · durchgebrannt!" : ""}`,
  noStack: "keiner",
  mine: "Erzgrube",
  closed: "geschlossen",
  workers: "Arbeiter",
  workersLine: (c, m, s) => `${c} Köhler · ${m} Bergleute · ${s} Schmiede`,
  tools: "Werkzeug",
  toolsLine: (pct, worn, orders, hardened) => `${pct} % im Schnitt${worn ? ` · ${worn} verschlissen` : ""}${orders ? ` · ${orders} bestellt` : ""}${hardened ? " · gehärtet (Eichenrinde)" : ""}`,
  toolTitle: "Werkzeugzustand: beeinflusst die Arbeitsleistung",
};
export const T = tx({ en, de });
