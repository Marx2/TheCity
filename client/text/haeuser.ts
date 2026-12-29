// [Houses] texts of the dashboard tab "Houses" (client/haeuser.ts): houses with inhabitants, status and summary.
import { tx } from "../../shared/i18n.ts";
import type { HaeuserAge, HaeuserRole, HaeuserStatus } from "../../shared/protocol.ts";

const en = {
  head: "Houses and inhabitants",
  houses: "Houses",
  people: "People",
  rolesHead: "Roles",
  women: "Women",
  men: "Men",
  ages: { child: "Children", youth: "Youth", adult: "Adults", elder: "Elderly" } as Record<HaeuserAge, string>,
  agesTip: { child: "Children, 0–14 years", youth: "Youth, 15–17 years", adult: "Adults, 18–59 years", elder: "Elderly, 60 years and older" } as Record<HaeuserAge, string>,
  roles: {
    wife: "wife", husband: "husband", son: "son", daughter: "daughter", mother: "mother", father: "father",
    grandma: "grandma", grandpa: "grandpa", child: "child", resident: "resident",
  } as Record<HaeuserRole, string>,
  status: { ok: "Occupied", building: "Building", mourning: "Mourning", decaying: "Decaying", empty: "Empty" } as Record<HaeuserStatus, string>,
  statusTip: {
    ok: "Lived in and in good repair",
    building: "A house is being built, extended or renovated",
    mourning: "Black crepe hangs on the door: someone in the house has died",
    decaying: "Falling into disrepair, the family cannot afford the repairs",
    empty: "Nobody lives here",
  } as Record<HaeuserStatus, string>,
  groupHead: (label: string, n: number) => `${label} (${n})`,
  nobody: "Nobody lives here",
  personTip: (name: string, age: number, role: string, job: string) => `${name}, ${age} years, ${role}, ${job}`,
  sexTip: { f: "female", m: "male" },
  built: (y: number) => `built in ${y}`,
  condTip: (pct: number) => `Condition ${pct} %`,
  noHouses: "No houses yet.",
};

const de: typeof en = {
  head: "Häuser und Bewohner",
  houses: "Häuser",
  people: "Menschen",
  rolesHead: "Rollen",
  women: "Frauen",
  men: "Männer",
  ages: { child: "Kinder", youth: "Jugend", adult: "Erwachsene", elder: "Alte" },
  agesTip: { child: "Kinder, 0–14 Jahre", youth: "Jugend, 15–17 Jahre", adult: "Erwachsene, 18–59 Jahre", elder: "Alte, 60 Jahre und älter" },
  roles: {
    wife: "Ehefrau", husband: "Ehemann", son: "Sohn", daughter: "Tochter", mother: "Mutter", father: "Vater",
    grandma: "Oma", grandpa: "Opa", child: "Kind", resident: "Bewohner",
  },
  status: { ok: "Bewohnt", building: "Im Bau", mourning: "Trauer", decaying: "Verfall", empty: "Leer" },
  statusTip: {
    ok: "Bewohnt und in gutem Zustand",
    building: "Ein Haus wird gebaut, erweitert oder renoviert",
    mourning: "Trauerflor an der Tür: jemand im Haus ist gestorben",
    decaying: "Verfällt, die Familie kann die Reparaturen nicht bezahlen",
    empty: "Hier wohnt niemand",
  },
  groupHead: (label, n) => `${label} (${n})`,
  nobody: "Hier wohnt niemand",
  personTip: (name, age, role, job) => `${name}, ${age} Jahre, ${role}, ${job}`,
  sexTip: { f: "weiblich", m: "männlich" },
  built: (y) => `erbaut im Jahr ${y}`,
  condTip: (pct) => `Zustand ${pct} %`,
  noHouses: "Noch keine Häuser.",
};

const pl: typeof en = {
  head: "Domy i mieszkańcy",
  houses: "Domy",
  people: "Osoby",
  rolesHead: "Role",
  women: "Kobiety",
  men: "Mężczyźni",
  ages: { child: "Dzieci", youth: "Młodzież", adult: "Dorośli", elder: "Seniorzy" },
  agesTip: { child: "Dzieci, 0–14 lat", youth: "Młodzież, 15–17 lat", adult: "Dorośli, 18–59 lat", elder: "Seniorzy, 60 lat i więcej" },
  roles: {
    wife: "żona", husband: "mąż", son: "syn", daughter: "córka", mother: "matka", father: "ojciec",
    grandma: "babcia", grandpa: "dziadek", child: "dziecko", resident: "mieszkaniec",
  },
  status: { ok: "Zamieszkany", building: "W budowie", mourning: "Żałoba", decaying: "Ruina", empty: "Pusty" },
  statusTip: {
    ok: "Zamieszkany i w dobrym stanie",
    building: "Dom jest budowany, rozbudowywany lub remontowany",
    mourning: "Kirowa krepa na drzwiach: ktoś z domu zmarł",
    decaying: "Popada w ruinę, rodzina nie stać na naprawy",
    empty: "Nikt tu nie mieszka",
  },
  groupHead: (label, n) => `${label} (${n})`,
  nobody: "Nikt tu nie mieszka",
  personTip: (name, age, role, job) => `${name}, ${age} lat, ${role}, ${job}`,
  sexTip: { f: "kobieta", m: "mężczyzna" },
  built: (y) => `wzniesiony w roku ${y}`,
  condTip: (pct) => `Stan ${pct} %`,
  noHouses: "Jeszcze brak domów.",
};

export const T = tx({ en, de, pl });
