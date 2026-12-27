import { tx } from "../../shared/i18n.ts";

const en = {
  btnTitle: "Find a person or building ( / )",
  btnLabel: "Search",
  placeholder: "Name, job or house …",
  hint: "↑ ↓ select · Enter jump · Esc close",
  /** a villager who moved away (not died): matched against the `cause` the server sent */
  leftCause: /moved|banish|left|gone|away/i,
  subAgent: (job: string, age: number) => `${job}, ${age} yrs`,
  subLeft: (cause: string, year: number) => `${cause}, year ${year}`,
  subDead: (year: number, age: number, cause: string) => `died year ${year}, aged ${age}${cause ? " – " + cause : ""}`,
  building: "Building",
  typeName: (n: number) => `${n} villagers – type a name`,
  nobody: "Nobody found.",
};
const de: typeof en = {
  btnTitle: "Person oder Gebäude suchen ( / )",
  btnLabel: "Suchen",
  placeholder: "Name, Beruf oder Haus …",
  hint: "↑ ↓ wählen · Enter springen · Esc schließen",
  leftCause: /zogen|ausgewandert|verlassen|fort$/i,
  subAgent: (job, age) => `${job}, ${age} J.`,
  subLeft: (cause, year) => `${cause}, Jahr ${year}`,
  subDead: (year, age, cause) => `gest. Jahr ${year}, ${age} J.${cause ? " – " + cause : ""}`,
  building: "Gebäude",
  typeName: (n) => `${n} Bewohner – tippe einen Namen`,
  nobody: "Niemand gefunden.",
};
export const T = tx({ en, de });
