// Names of the founding buildings and of houses, per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  well: "Village Well",
  market: "Market Stall",
  church: "St. Wendel's Church",
  graveyard: "Graveyard",
  tavern: "The Jug Inn",
  school: "Village School",
  mill: "Brookside Mill",
  woodcutter: "Woodcutter's Hut",
  bakery: (sur: string) => `${sur}'s Bakery`,
  smithy: (sur: string) => `${sur}'s Smithy`,
  farm: (sur: string) => `${sur} Farm`,
  house: (sur: string) => `${sur} House`,
  newHouse: (sur: string) => `New ${sur} House`,
  /** family name of a house building (also for newly built houses) */
  familyOf: (name: string) => name.replace(/^New /, "").replace(/ House$/, ""),
};

const de: typeof en = {
  well: "Dorfbrunnen",
  market: "Marktstand",
  church: "Kirche St. Wendel",
  graveyard: "Friedhof",
  tavern: "Gasthaus Zum Krug",
  school: "Dorfschule",
  mill: "Mühle am Bach",
  woodcutter: "Holzfällerhütte",
  bakery: (sur) => `Bäckerei ${sur}`,
  smithy: (sur) => `Schmiede ${sur}`,
  farm: (sur) => `Hof ${sur}`,
  house: (sur) => `Haus ${sur}`,
  newHouse: (sur) => `Neues Haus ${sur}`,
  familyOf: (name) => name.replace(/^(Neues )?Haus /, ""),
};

const pl: typeof en = {
  well: "Studnia wiejska",
  market: "Stoisko targowe",
  church: "Kościół św. Wendelina",
  graveyard: "Cmentarz",
  tavern: "Karczma Pod Dzbanem",
  school: "Szkoła wiejska",
  mill: "Młyn nad potokiem",
  woodcutter: "Chata drwala",
  bakery: (sur) => `Piekarnia ${sur}`,
  smithy: (sur) => `Kuźnia ${sur}`,
  farm: (sur) => `Gospodarstwo ${sur}`,
  house: (sur) => `Dom ${sur}`,
  newHouse: (sur) => `Nowy dom ${sur}`,
  familyOf: (name) => name.replace(/^(Nowy )?[Dd]om /, ""),
};

export const T = tx({ en, de, pl });
