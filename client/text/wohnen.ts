import { tx } from "../../shared/i18n.ts";

const en = {
  stufe: { 1: "Hut", 2: "Timber-frame house", 3: "Burgher house", 4: "Town house" } as Record<number, string>,
  art: { neubau: "New build", ausbau: "Extension", renovierung: "Renovation" } as Record<string, string>,
  tierLine: (n: number, name: string) => `Tier ${n} · ${name}`,
  capTitle: "Residents / places",
  capLine: (res: number, cap: number, over: boolean) => `${res}/${cap} places${over ? " – overcrowded" : ""}`,
  missing: (list: string) => `Missing: ${list}`,
  missingFor: (name: string, list: string) => `To become a ${name.toLowerCase()} it still needs: ${list}`,
  ready: (name: string) => `Ready to be upgraded to a ${name.toLowerCase()}`,
  councilPays: " <span class=\"dim\">(council pays)</span>",
  siteFoot: (family: number, builders: number) => `${family ? `${family} ${family === 1 ? "person moves" : "people move"} in · ` : ""}${builders} builder${builders === 1 ? "" : "s"} at work`,
  housing: "Housing:",
  leisure: "Leisure:",
  rightNow: (now: string) => `right now <i>${now}</i>`,
  recently: (list: string) => `recently: ${list}`,
  favourite: (what: string) => `favourite: ${what}`,
};
const de: typeof en = {
  stufe: { 1: "Hütte", 2: "Fachwerkhaus", 3: "Bürgerhaus", 4: "Stadthaus" },
  art: { neubau: "Neubau", ausbau: "Ausbau", renovierung: "Instandsetzung" },
  tierLine: (n, name) => `Stufe ${n} · ${name}`,
  capTitle: "Bewohner / Plätze",
  capLine: (res, cap, over) => `${res}/${cap} Plätze${over ? " – überfüllt" : ""}`,
  missing: (list) => `Es fehlt: ${list}`,
  missingFor: (name, list) => `Für ${name} fehlt: ${list}`,
  ready: (name) => `Bereit für den Ausbau zum ${name}`,
  councilPays: " <span class=\"dim\">(Dorfrat zahlt)</span>",
  siteFoot: (family, builders) => `${family ? `${family} ${family === 1 ? "Person zieht" : "Personen ziehen"} ein · ` : ""}${builders} am Bauen`,
  housing: "Wohnen:",
  leisure: "Freizeit:",
  rightNow: (now) => `gerade <i>${now}</i>`,
  recently: (list) => `zuletzt: ${list}`,
  favourite: (what) => `am liebsten: ${what}`,
};
export const T = tx({ en, de });
