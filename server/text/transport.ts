// Work-site building names and cart labels, per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  kilnName: "Charcoal Kiln at the Forest Edge",
  mineName: "Ore Mine",
  smelterName: "The Smithy's Smelting Furnace",
  oreCart: "Ore from the pit to the smelting furnace",
  charcoalCart: "Charcoal from the stack to the smithy",
  ironCart: "Iron from town",
  toolsSoldCart: "Smithy wares for the traders",
  nailsCart: (house: string) => `Nails for ${house}`,
  logsCart: "Logs from the forest to the woodcutter's hut",
  grainCart: "Sheaves from the field to the mill",
  newToolCart: (name: string) => `New tools for ${name}`,
  flourCart: "Flour sacks from the mill to the bakery",
  timberCart: (house: string) => `Timber for ${house}`,
  marketToolsCart: "Tools to the market",
};

const de: typeof en = {
  kilnName: "Köhlerei am Waldrand",
  mineName: "Erzgrube",
  smelterName: "Schmelzofen der Schmiede",
  oreCart: "Erz von der Grube zum Schmelzofen",
  charcoalCart: "Holzkohle vom Meiler zur Schmiede",
  ironCart: "Eisen aus der Stadt",
  toolsSoldCart: "Waren der Schmiede für die Händler",
  nailsCart: (house) => `Nägel für ${house}`,
  logsCart: "Stämme aus dem Wald zur Holzfällerhütte",
  grainCart: "Garben vom Feld zur Mühle",
  newToolCart: (name) => `neues Werkzeug für ${name}`,
  flourCart: "Mehlsäcke von der Mühle zur Bäckerei",
  timberCart: (house) => `Bauholz für ${house}`,
  marketToolsCart: "Werkzeug zum Markt",
};

const pl: typeof en = {
  kilnName: "Węglarnia na skraju lasu",
  mineName: "Kopalnia rudy",
  smelterName: "Piec hutniczy kuźni",
  oreCart: "Ruda z wyrobiska do pieca hutniczego",
  charcoalCart: "Węgiel drzewny z kopca do kuźni",
  ironCart: "Żelazo z miasta",
  toolsSoldCart: "Wyroby kuźni dla kupców",
  nailsCart: (house) => `Gwoździe dla ${house}`,
  logsCart: "Pnie z lasu do chaty drwala",
  grainCart: "Snopy z pola do młyna",
  newToolCart: (name) => `Nowe narzędzia dla ${name}`,
  flourCart: "Worki mąki z młyna do piekarni",
  timberCart: (house) => `Drewno budulcowe dla ${house}`,
  marketToolsCart: "Narzędzia na targ",
};

export const T = tx({ en, de, pl });
