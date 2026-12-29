import { tx } from "../../shared/i18n.ts";

// Text of the villager description that goes to the decision model and the dialogue LLM (ai/persona.ts).

const talary = (n: number) => `${n} ${n === 1 ? "talar" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "talary" : "talarów"}`;

const en = {
  // level words for values 0..1 (very low … very high)
  levels: ["very low", "low", "medium", "high", "very high"] as string[],
  strongly: (s: string) => `strongly ${s}`,
  undecided: "undecided",
  // belief key (German wire id) → name shown in prompts
  beliefName: { Glaube: "Faith", Teilen: "Sharing", Fremde: "Strangers", Neues: "Novelty", Obrigkeit: "Authority", Sitte: "Morals" } as Record<string, string>,
  // belief key → [negative pole, positive pole]; must read after "strongly " and "leaning towards "
  beliefPoles: {
    Glaube: ["doubts God and the Church", "devout"],
    Teilen: ["thinks everyone should look after themselves", "thinks we must share"],
    Fremde: ["distrusts strangers", "open to strangers"],
    Neues: ["clings to the old ways", "curious about new things"],
    Obrigkeit: ["defiant towards authority", "respects authority"],
    Sitte: ["relaxed about love and custom", "strict about morals and propriety"],
  } as Record<string, [string, string]>,
  // relationship labels, from closest to most hostile (after "Relationship with X (…):" and in "X (…)")
  relations: ["closely bound", "friends", "likes", "acquainted", "does not get on with", "at enmity"] as [string, string, string, string, string, string],
  // stance on a belief topic (used in dialogue prompts)
  stanceLean: (pole: string) => `undecided, leaning towards: ${pole}`,
  stanceFirm: (pole: string) => `firmly: ${pole}`,

  head: (name: string, age: number, sex: "f" | "m", job: string, spouse: string | undefined) =>
    `${name}, ${age} years old, ${sex === "f" ? "woman" : "man"}, ${job}${spouse !== undefined ? `, married to ${spouse}` : ""}.`,
  temperament: (cur: string, anx: string, soc: string, stub: string) =>
    `Temperament: curiosity ${cur}, anxiety ${anx}, sociability ${soc}, stubbornness ${stub}.`,
  conscience: (lvl: string, dulled: string | undefined) => `Conscience: ${lvl}${dulled !== undefined ? `, ${dulled}` : ""}.`,
  numb: "callous",
  beliefs: (list: string) => `Beliefs: ${list}.`,
  beliefItem: (name: string, pole: string, num: string) => `${name}: ${pole}${num}`,
  feeling: (emotion: string, strength: string | undefined, shown: string | undefined, mood: string) =>
    `Feeling: ${emotion}${strength !== undefined ? ` (strength ${strength})` : ""}${shown !== undefined ? `, but shows ${shown}` : ""}. Mood ${mood}.`,
  moods: { good: "good", bad: "bad", mid: "middling" },
  // five need words in the order hunger, exhaustion, loneliness, boredom, uneasy conscience
  needWords: ["hungry", "exhausted", "lonely", "bored", "troubled conscience"] as string[],
  needsCompact: (needs: string[], coins: number) => `${needs.length ? "Right now " + needs.join(", ") + ". " : ""}Money: ${coins} coins.`,
  needsFull: (hunger: string, exhaustion: string, lonely: string, bored: string, conscience: string, coins: number) =>
    `Needs: hunger ${hunger}, exhaustion ${exhaustion}, loneliness ${lonely}, boredom ${bored}, uneasy conscience ${conscience}. Money: ${coins} coins.`,
  mourns: (name: string) => `Is mourning ${name}.`,
  relation: (name: string, age: number, job: string, label: string, v: string | undefined) =>
    `Relationship with ${name} (${age}, ${job}): ${label}${v !== undefined ? ` (${v})` : ""}.`,
  recent: "Recently experienced: ",
  time: (year: number, day: number, season: string, hh: string, mm: string, sunday: boolean, place: string) =>
    `Time: year ${year}, day ${day}, ${season}, ${hh}:${mm}${sunday ? ", Sunday" : ""}. Place: ${place}.`,
};

const de: typeof en = {
  levels: ["sehr gering", "gering", "mittel", "hoch", "sehr hoch"],
  strongly: (s) => `stark ${s}`,
  undecided: "unentschieden",
  beliefName: { Glaube: "Glaube", Teilen: "Teilen", Fremde: "Fremde", Neues: "Neues", Obrigkeit: "Obrigkeit", Sitte: "Sitte" },
  beliefPoles: {
    Glaube: ["zweifelt an Gott und Kirche", "gläubig"],
    Teilen: ["jeder sorgt für sich", "man muss teilen"],
    Fremde: ["misstraut Fremden", "offen für Fremde"],
    Neues: ["hält am Alten fest", "neugierig auf Neues"],
    Obrigkeit: ["aufmüpfig gegen Obrigkeit", "achtet die Obrigkeit"],
    Sitte: ["locker in Liebesdingen und Sitte", "streng in Sitte und Anstand"],
  },
  relations: ["eng verbunden", "befreundet", "mag", "kennt", "kann nicht gut mit", "verfeindet mit"],
  stanceLean: (pole) => `unentschieden, neigt zu ${pole}`,
  stanceFirm: (pole) => `entschieden: ${pole}`,

  head: (name, age, sex, job, spouse) =>
    `${name}, ${age} Jahre, ${sex === "f" ? "Frau" : "Mann"}, ${job}${spouse !== undefined ? `, verheiratet mit ${spouse}` : ""}.`,
  temperament: (cur, anx, soc, stub) =>
    `Temperament: Neugier ${cur}, Ängstlichkeit ${anx}, Geselligkeit ${soc}, Sturheit ${stub}.`,
  conscience: (lvl, dulled) => `Gewissen: ${lvl}${dulled !== undefined ? `, ${dulled}` : ""}.`,
  numb: "abgestumpft",
  beliefs: (list) => `Überzeugungen: ${list}.`,
  beliefItem: (name, pole, num) => `${name} ${pole}${num}`,
  feeling: (emotion, strength, shown, mood) =>
    `Gefühl: ${emotion}${strength !== undefined ? ` (Stärke ${strength})` : ""}${shown !== undefined ? `, zeigt sich aber ${shown}` : ""}. Stimmung ${mood}.`,
  moods: { good: "gut", bad: "schlecht", mid: "mittel" },
  needWords: ["hungrig", "erschöpft", "einsam", "gelangweilt", "Gewissensunruhe"],
  needsCompact: (needs, coins) => `${needs.length ? "Gerade " + needs.join(", ") + ". " : ""}Geld: ${coins} Taler.`,
  needsFull: (hunger, exhaustion, lonely, bored, conscience, coins) =>
    `Bedürfnisse: Hunger ${hunger}, Erschöpfung ${exhaustion}, Einsamkeit ${lonely}, Langeweile ${bored}, Gewissensunruhe ${conscience}. Geld: ${coins} Taler.`,
  mourns: (name) => `Trauert um ${name}.`,
  relation: (name, age, job, label, v) =>
    `Beziehung zu ${name} (${age}, ${job}): ${label}${v !== undefined ? ` (${v})` : ""}.`,
  recent: "Zuletzt erlebt: ",
  time: (year, day, season, hh, mm, sunday, place) =>
    `Zeit: Jahr ${year}, Tag ${day}, ${season}, ${hh}:${mm} Uhr${sunday ? ", Sonntag" : ""}. Ort: ${place}.`,
};

const pl: typeof en = {
  levels: ["bardzo niski", "niski", "średni", "wysoki", "bardzo wysoki"],
  strongly: (s) => `silnie ${s}`,
  undecided: "niezdecydowany",
  beliefName: { Glaube: "Wiara", Teilen: "Dzielenie się", Fremde: "Obcy", Neues: "Nowinki", Obrigkeit: "Władza", Sitte: "Obyczaje" },
  beliefPoles: {
    Glaube: ["wątpi w Boga i Kościół", "pobożny"],
    Teilen: ["każdy dba tylko o siebie", "trzeba się dzielić"],
    Fremde: ["nie ufa obcym", "otwarty na obcych"],
    Neues: ["trzyma się starego", "ciekawy nowości"],
    Obrigkeit: ["buntuje się przeciw władzy", "szanuje władzę"],
    Sitte: ["swobodny w sprawach miłości i obyczaju", "surowy w sprawach obyczaju i przyzwoitości"],
  },
  relations: ["ścisła więź", "przyjaźń", "sympatia", "znajomość", "chłód", "wrogość"],
  stanceLean: (pole) => `niezdecydowany, skłania się ku: ${pole}`,
  stanceFirm: (pole) => `zdecydowanie: ${pole}`,

  head: (name, age, sex, job, spouse) =>
    `${name}, ${age} lat, ${sex === "f" ? "kobieta" : "mężczyzna"}, ${job}${spouse !== undefined ? `, w małżeństwie z ${spouse}` : ""}.`,
  temperament: (cur, anx, soc, stub) =>
    `Temperament: ciekawość – ${cur} poziom, lęk – ${anx} poziom, towarzyskość – ${soc} poziom, upór – ${stub} poziom.`,
  conscience: (lvl, dulled) => `Sumienie: ${lvl} poziom${dulled !== undefined ? `, ${dulled}` : ""}.`,
  numb: "stępione",
  beliefs: (list) => `Przekonania: ${list}.`,
  beliefItem: (name, pole, num) => `${name}: ${pole}${num}`,
  feeling: (emotion, strength, shown, mood) =>
    `Uczucie: ${emotion}${strength !== undefined ? ` (siła ${strength})` : ""}${shown !== undefined ? `, ale pokazuje ${shown}` : ""}. Nastrój ${mood}.`,
  moods: { good: "dobry", bad: "zły", mid: "średni" },
  needWords: ["głodny", "wyczerpany", "samotny", "znudzony", "niespokojne sumienie"],
  needsCompact: (needs, coins) => `${needs.length ? "Teraz: " + needs.join(", ") + ". " : ""}Pieniądze: ${talary(coins)}.`,
  needsFull: (hunger, exhaustion, lonely, bored, conscience, coins) =>
    `Potrzeby: głód ${hunger}, wyczerpanie ${exhaustion}, samotność ${lonely}, znudzenie ${bored}, niespokojne sumienie ${conscience}. Pieniądze: ${talary(coins)}.`,
  mourns: (name) => `Opłakuje ${name}.`,
  relation: (name, age, job, label, v) =>
    `Relacja z ${name} (${age}, ${job}): ${label}${v !== undefined ? ` (${v})` : ""}.`,
  recent: "Ostatnio przeżyte: ",
  time: (year, day, season, hh, mm, sunday, place) =>
    `Czas: rok ${year}, dzień ${day}, ${season}, ${hh}:${mm}${sunday ? ", niedziela" : ""}. Miejsce: ${place}.`,
};

export const T = tx({ en, de, pl });
