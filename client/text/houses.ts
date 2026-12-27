import { tx } from "../../shared/i18n.ts";

const en = {
  tier: ["modest (thatched roof)", "plain", "stately", "wealthy"],
  deco: { trauer: "mourning crepe", kranz: "wedding wreath", taufe: "christening wreath", girlande: "festive garlands" } as Record<string, string>,
  sign: {
    schmied: "Horseshoe (smith)", baecker: "Pretzel (baker)", wirt: "Tavern sign", heiler: "Herb bundle (healing)", weber: "Spindle (weaver)",
    jaeger: "Antlers (hunter)", mueller: "Mill wheel (miller)", haendler: "Scales (merchant)", holz: "Crossed axes (woodcutter)", gelehrt: "Book (scholar)",
  } as Record<string, string>,
  cond: ["very good", "decent", "somewhat run down", "poor", "dilapidated"],
  head: "House history",
  family: "Family",
  built: "Built",
  builtIn: (y: number) => `in year ${y}`,
  beforeChronicle: "before the chronicle began",
  kind: "Type",
  plain: "plain",
  twoStorey: ", two storeys",
  sign_: "Sign",
  decoLabel: "Decoration",
  work: "In progress",
  condition: "Condition",
  stamp: (y: number, d: number) => `Y${y} D${d}`,
  noChanges: "No changes yet.",
};
const de: typeof en = {
  tier: ["bescheiden (Strohdach)", "einfach", "stattlich", "wohlhabend"],
  deco: { trauer: "Trauerflor", kranz: "Hochzeitskranz", taufe: "Taufkranz", girlande: "Festgirlanden" },
  sign: {
    schmied: "Hufeisen (Schmied)", baecker: "Brezel (Bäcker)", wirt: "Wirtshausschild", heiler: "Kräuterbund (Heilkunde)", weber: "Spindel (Weber)",
    jaeger: "Hirschgeweih (Jäger)", mueller: "Mühlrad (Müller)", haendler: "Waage (Händler)", holz: "Gekreuzte Äxte (Holzfäller)", gelehrt: "Buch (Gelehrte)",
  },
  cond: ["sehr gut", "ordentlich", "etwas heruntergekommen", "schlecht", "baufällig"],
  head: "Hausgeschichte",
  family: "Familie",
  built: "Erbaut",
  builtIn: (y) => `im Jahr ${y}`,
  beforeChronicle: "vor Beginn der Chronik",
  kind: "Art",
  plain: "einfach",
  twoStorey: ", zweistöckig",
  sign_: "Zeichen",
  decoLabel: "Schmuck",
  work: "In Arbeit",
  condition: "Zustand",
  stamp: (y, d) => `J${y} T${d}`,
  noChanges: "Noch keine Veränderungen.",
};
export const T = tx({ en, de });
