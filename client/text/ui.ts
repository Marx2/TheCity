// Texts of the HUD (client/ui3d.ts for the 3D client, client/ui.ts for the legacy 2D client).
import { tx } from "../../shared/i18n.ts";
import type { BuildingKind } from "../../shared/protocol.ts";

const en = {
  // ---- passwords / alerts
  speedPrompt: "Change speed: password",
  speedWrong: "Wrong password – the speed stays unchanged.",
  godWrong: "Wrong password – God mode stays locked.",
  godInvalid: "God mode: password invalid, please enter it again.",
  godPrompt: "God mode: password",
  // ---- speed buttons
  pauseTitle: "Pause (Space)",
  speedTitle: (label: string, space: boolean) => `Speed ${label}${space ? " (Space)" : ""}`,
  // ---- god mode groups
  godGroups: {
    nature: "Nature & Village", fate: "Fate", figures: "Special Figures", angelDemon: "Angel & Demon",
    being: "The Being", guilds: "Guilds", development: "Development", treasury: "Treasury & Liege Lord",
  },
  // ---- top bar
  quote: (s: string) => `“${s}”`,
  quietNight: "Quiet night – time runs faster until morning",
  dateLine: (season: string, day: number, year: number) => `${season} · Day ${day} · Year ${year}`,
  clockTitle: (season: string, day: number, year: number, hm: string) => `Year ${year}, day ${day} of 360 · ${season} · ${hm}`,
  chip: {
    population: "Population", mood: "Mood", knowledge: "Knowledge", stores: "Stores", coins: "Coins", diversity: "Diversity",
  },
  chipPopulation: (pop: number, births: number, deaths: number) => `Population: ${pop} · Births ${births} · Deaths ${deaths}`,
  chipMood: (word: string, v: string) => `Village mood: ${word} (${v})`,
  chipKnowledge: (laws: number, hyp: number, sup: number) =>
    `Knowledge: ${laws} proven natural laws · ${hyp} hypotheses in circulation · ${sup} superstitions (false beliefs shared by at least two)`,
  chipStores: (n: string) => `Stores: ${n} units of food in the whole village`,
  chipCoins: (n: string) => `Coins: ${n} held by all villagers`,
  chipDiversity: (pct: number) => `Diversity of opinion: ${pct}% (falls when everyone thinks alike)`,
  mood: (m: number): string => (m > 0.4 ? "cheerful" : m > 0.1 ? "content" : m > -0.15 ? "mixed" : m > -0.45 ? "downcast" : "despairing"),
  // ---- agent panel
  sub: (job: string, age: number, inside: boolean, building?: string) =>
    `${job} · ${age} years${inside ? ` · in ${building ?? "a building"}` : ""}`,
  carrying: (what: string) => `carrying ${what}`,
  feels: (e: string) => `feels <b>${e}</b>`,
  shows: (e: string) => `shows <b>${e}</b>`,
  pretend: "pretending",
  pretendDash: "– pretending",
  need: {
    intensity: "Intensity", mood: "Mood", hunger: "Hunger", energy: "Energy", loneliness: "Loneliness",
    thirst: "Thirst for knowledge", thirstTip: "Curiosity about new things (satisfied by exploring)",
    boredom: "Boredom", boredomTip: "Monotony – variety in leisure time helps",
    conscience: "Conscience", conscienceTip: "moral unease",
  },
  temp: {
    curiosity: "Curiosity", anxiety: "Anxiety", sociability: "Sociability", stubbornness: "Stubbornness",
    conscience: "Conscience", conscienceTip: "Strength of conscience",
  },
  beliefs: { Glaube: "Faith", Teilen: "Sharing", Fremde: "Strangers", Neues: "Novelty", Obrigkeit: "Authority" } as Record<string, string>,
  noMemories: "no memories",
  nobody: "nobody",
  noHypotheses: "no hypotheses",
  godViewFalse: "God's view: this is not true in this world",
  godViewTrue: "God's view: a real natural law of this world",
  ariaFalse: "false", ariaTrue: "true",
  /** hypothesis status: wire values stay German, display words are localized */
  status: { "vermutet": "suspected", "überzeugt": "convinced", "zweifelt": "doubting", "verworfen": "rejected" } as Record<string, string>,
  tries: (ok: number, tests: number) => `${ok}/${tests} attempts worked`,
  neverTried: "never tried",
  // ---- chronicle
  chronDate: (kind: string, year: number, day: number) => `${kind} · Year ${year}, day ${day}`,
  chronDate2d: (year: number, day: number) => `Y${year} D${day}`,
  storm: /storm|thunder|downpour|squall|hail/i,
  storm2d: /storm|thunder|rain/i,
  // ---- dashboard
  series: {
    population: "Population", avgMood: "Mood", avgFaith: "Troubled conscience", food: "Stores", wealth: "Coins",
    diversity: "Diversity of opinion", knowledge: "Knowledge (proven natural laws)", hypotheses: "Hypotheses in circulation",
    superstitions: "Superstition", truthSpread: "Spread: true knowledge", superstitionSpread: "Spread: superstition",
    deaths: "Deaths (total)",
  },
  kpi: { births: "Births", deaths: "Deaths", skeptics: "Skeptics", keepers: "Keepers" },
  dashFoot: (births: number, deaths: number, n: number) => `Births: ${births} · Deaths: ${deaths} · History: ${n} data points (one per second since the page was opened)`,
  // ---- buildings
  kind: {
    house: "House", church: "Church", tavern: "Inn", market: "Market", farm: "Farm", mill: "Mill",
    bakery: "Bakery", smithy: "Smithy", woodcutter: "Woodcutter's hut", well: "Well", school: "School", graveyard: "Graveyard",
    mine: "Ore mine", kiln: "Charcoal kiln", smelter: "Smelting furnace", // [Transport]
    baustelle: "Building site", // [Housing]
    brickworks: "Brickworks", limekiln: "Lime kiln", glassworks: "Glassworks", // [Economy]
    altar: "Altar of the Being", // [Being]
    kollegium: "Tower of the Collegium", // [Guilds]
    schulhaus: "New Schoolhouse", kornhaus: "Great Granary", gerberei: "Tannery", wassermuehle: "Watermill", badehaus: "Bathhouse",
    steinbruecke: "Stone Bridge", buecherei: "Library", spital: "Infirmary", rathaus: "Town Hall", // [Development]
  } as Record<BuildingKind, string>,
  back: (name: string) => `← back: ${name}`,
  mn: { hunger: "Hunger", tired: "Tiredness", loneliness: "Loneliness", boredom: "Boredom", conscience: "Troubled conscience" },
  shownFelt: (shown: string, felt: string | null) => `shows ${shown}${felt ? `, feels ${felt}` : ""}`,
  moodTitle: (v: string) => `Mood ${v}`,
  bSub: (kind: string, residents: number, inside: number) => `${kind} · ${residents} resident${residents === 1 ? "" : "s"} · ${inside} inside`,
  inside: "inside",
  outside: "outside",
  moodLine: (word: string) => `Mood: <b>${word}</b>`,
  nobodyInside: "Nobody is inside right now.",
  nothingHeard: "Nothing heard yet.",
  residents: "Residents",
  residentsAway: "Residents (away)",
  // ---- 2D legacy client
  legacy: {
    speedPause: "Pause",
    speedTitle: (l: string) => `Speed ${l}`,
    chip: { population: "Population", mood: "Mood", stores: "Stores", coins: "Coins", diversity: "Diversity", knowledge: "Knowledge" },
    feels: "feels", shows: "shows",
    date: (year: number, day: number, season: string, hm: string) => `Year ${year}, day ${day} · ${season} · ${hm}`,
    bored: "Boredom",
    series: { knowledge: "Discovered natural laws" },
    dashFoot: (births: number, deaths: number, n: number) => `Births: ${births} · Deaths: ${deaths} · History: ${n} data points`,
  },
};

const de: typeof en = {
  speedPrompt: "Tempo ändern: Passwort",
  speedWrong: "Falsches Passwort – das Tempo bleibt unverändert.",
  godWrong: "Falsches Passwort – der Gott-Modus bleibt verschlossen.",
  godInvalid: "Gott-Modus: Passwort ungültig, bitte neu eingeben.",
  godPrompt: "Gott-Modus: Passwort",
  pauseTitle: "Pause (Leertaste)",
  speedTitle: (label, space) => `Geschwindigkeit ${label}${space ? " (Leertaste)" : ""}`,
  godGroups: {
    nature: "Natur & Dorf", fate: "Schicksal", figures: "Besondere Figuren", angelDemon: "Engel & Dämon",
    being: "Das Wesen", guilds: "Gilden", development: "Entwicklung", treasury: "Kasse & Lehnsherr",
  },
  quote: (s) => `„${s}“`,
  quietNight: "Ruhige Nacht – die Zeit läuft schneller bis zum Morgen",
  dateLine: (season, day, year) => `${season} · Tag ${day} · Jahr ${year}`,
  clockTitle: (season, day, year, hm) => `Jahr ${year}, Tag ${day} von 360 · ${season} · ${hm} Uhr`,
  chip: {
    population: "Einwohner", mood: "Stimmung", knowledge: "Wissen", stores: "Vorräte", coins: "Münzen", diversity: "Vielfalt",
  },
  chipPopulation: (pop, births, deaths) => `Einwohner: ${pop} · Geburten ${births} · Todesfälle ${deaths}`,
  chipMood: (word, v) => `Stimmung im Dorf: ${word} (${v})`,
  chipKnowledge: (laws, hyp, sup) =>
    `Wissen: ${laws} bewiesene Naturgesetze · ${hyp} Vermutungen im Umlauf · ${sup} Aberglauben (falsche Überzeugungen, die mindestens zwei teilen)`,
  chipStores: (n) => `Vorräte: ${n} Nahrungseinheiten im ganzen Dorf`,
  chipCoins: (n) => `Münzen: ${n} im Besitz aller Bewohner`,
  chipDiversity: (pct) => `Vielfalt der Meinungen: ${pct} % (sinkt, wenn alle gleich denken)`,
  mood: (m) => (m > 0.4 ? "heiter" : m > 0.1 ? "zufrieden" : m > -0.15 ? "gemischt" : m > -0.45 ? "gedrückt" : "verzweifelt"),
  sub: (job, age, inside, building) =>
    `${job} · ${age} Jahre${inside ? ` · in ${building ?? "einem Gebäude"}` : ""}`,
  carrying: (what) => `trägt ${what}`,
  feels: (e) => `fühlt <b>${e}</b>`,
  shows: (e) => `zeigt <b>${e}</b>`,
  pretend: "verstellt sich",
  pretendDash: "– verstellt sich",
  need: {
    intensity: "Intensität", mood: "Stimmung", hunger: "Hunger", energy: "Energie", loneliness: "Einsamkeit",
    thirst: "Wissensdurst", thirstTip: "Neugier auf Neues (wird durch Erkunden gestillt)",
    boredom: "Langeweile", boredomTip: "Eintönigkeit – Abwechslung in der Freizeit hilft",
    conscience: "Gewissen", conscienceTip: "moralische Unruhe",
  },
  temp: {
    curiosity: "Neugier", anxiety: "Ängstlichkeit", sociability: "Geselligkeit", stubbornness: "Sturheit",
    conscience: "Gewissen", conscienceTip: "Stärke des Gewissens",
  },
  beliefs: { Glaube: "Glaube", Teilen: "Teilen", Fremde: "Fremde", Neues: "Neues", Obrigkeit: "Obrigkeit" } as Record<string, string>,
  noMemories: "keine Erinnerungen",
  nobody: "niemand",
  noHypotheses: "keine Vermutungen",
  godViewFalse: "Gott-Sicht: das stimmt in dieser Welt nicht",
  godViewTrue: "Gott-Sicht: ein echtes Naturgesetz dieser Welt",
  ariaFalse: "falsch", ariaTrue: "wahr",
  status: { "vermutet": "vermutet", "überzeugt": "überzeugt", "zweifelt": "zweifelt", "verworfen": "verworfen" },
  tries: (ok, tests) => `${ok}/${tests} Versuche geklappt`,
  neverTried: "nie ausprobiert",
  chronDate: (kind, year, day) => `${kind} · Jahr ${year}, Tag ${day}`,
  chronDate2d: (year, day) => `J${year} T${day}`,
  storm: /unwetter|sturm|gewitter|platzregen/i,
  storm2d: /unwetter|sturm|gewitter|regen/i,
  series: {
    population: "Einwohner", avgMood: "Stimmung", avgFaith: "Gewissensunruhe", food: "Vorräte", wealth: "Münzen",
    diversity: "Vielfalt der Meinungen", knowledge: "Wissen (bewiesene Naturgesetze)", hypotheses: "Vermutungen im Umlauf",
    superstitions: "Aberglaube", truthSpread: "Verbreitung: wahres Wissen", superstitionSpread: "Verbreitung: Aberglaube",
    deaths: "Todesfälle (gesamt)",
  },
  kpi: { births: "Geburten", deaths: "Todesfälle", skeptics: "Skeptiker", keepers: "Hüter" },
  dashFoot: (births, deaths, n) => `Geburten: ${births} · Todesfälle: ${deaths} · Verlauf: ${n} Messpunkte (einer je Sekunde, seit die Seite offen ist)`,
  kind: {
    house: "Wohnhaus", church: "Kirche", tavern: "Gasthaus", market: "Markt", farm: "Bauernhof", mill: "Mühle",
    bakery: "Bäckerei", smithy: "Schmiede", woodcutter: "Holzfällerhütte", well: "Brunnen", school: "Schule", graveyard: "Friedhof",
    mine: "Erzgrube", kiln: "Köhlerei", smelter: "Schmelzofen",
    baustelle: "Baustelle",
    brickworks: "Ziegelei", limekiln: "Kalkbrennerei", glassworks: "Glashütte",
    altar: "Altar des Wesens",
    kollegium: "Turm des Kollegiums",
    schulhaus: "Neues Schulhaus", kornhaus: "Großer Kornspeicher", gerberei: "Gerberei", wassermuehle: "Wassermühle", badehaus: "Badehaus",
    steinbruecke: "Steinbrücke", buecherei: "Bücherei", spital: "Spital", rathaus: "Rathaus",
  },
  back: (name) => `← zurück: ${name}`,
  mn: { hunger: "Hunger", tired: "Müdigkeit", loneliness: "Einsamkeit", boredom: "Langeweile", conscience: "Gewissensunruhe" },
  shownFelt: (shown, felt) => `zeigt ${shown}${felt ? `, fühlt ${felt}` : ""}`,
  moodTitle: (v) => `Stimmung ${v}`,
  bSub: (kind, residents, inside) => `${kind} · ${residents} Bewohner · ${inside} drinnen`,
  inside: "drinnen",
  outside: "draußen",
  moodLine: (word) => `Stimmung: <b>${word}</b>`,
  nobodyInside: "Gerade ist niemand drinnen.",
  nothingHeard: "Noch nichts gehört.",
  residents: "Bewohner",
  residentsAway: "Bewohner (unterwegs)",
  legacy: {
    speedPause: "Pause",
    speedTitle: (l) => `Geschwindigkeit ${l}`,
    chip: { population: "Einwohner", mood: "Stimmung", stores: "Vorräte", coins: "Münzen", diversity: "Vielfalt", knowledge: "Wissen" },
    feels: "fühlt", shows: "zeigt",
    date: (year, day, season, hm) => `Jahr ${year}, Tag ${day} · ${season} · ${hm}`,
    bored: "Langeweile",
    series: { knowledge: "Entdeckte Naturgesetze" },
    dashFoot: (births, deaths, n) => `Geburten: ${births} · Todesfälle: ${deaths} · Verlauf: ${n} Messpunkte`,
  },
};

export const T = tx({ en, de });
