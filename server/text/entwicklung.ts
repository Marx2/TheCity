// Text of server/entwicklung.ts (eras, major projects, apprentices, travelling visitors and trade, town charter), per language.
import { tx } from "../../shared/i18n.ts";

type Kind = "haendler" | "gelehrter" | "geselle";
const an = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");
const heEn = (f: boolean): string => (f ? "she" : "he");
const heDe = (f: boolean): string => (f ? "sie" : "er");
const mayorEn = { m: "Mayor", f: "Mayor" };
const mayorDe = { m: "Bürgermeister", f: "Bürgermeisterin" };
const lcEn = (the: string) => the.replace(/^The /, "the ");
const datDe = (the: string) => the.replace(/^(Der|Die|Das) /, (m) => (m === "Der " ? "dem " : m === "Die " ? "der " : "dem "));
const lcDe = (the: string) => the.replace(/^(Der|Die|Das) /, (m) => m.toLowerCase());

const en = {
  /** goods of the village store as they are named in sentences */
  goods: {
    korn: "grain", gemuese: "vegetables", brot: "bread", mehl: "flour", tuch: "cloth", wolle: "wool", werkzeug: "tools", naegel: "nails", spiesse: "spears",
    glas: "glass", ziegel: "bricks", kalk: "lime", leder: "leather", fleisch: "meat", bretter: "boards", holzkohle: "charcoal", holz: "wood", kaese: "cheese", eisen: "iron", stein: "stone",
  } as Record<string, string>,
  /** singular of countable goods (for "1 spear") */
  goodsOne: { spiesse: "spear", naegel: "nail", ziegel: "brick", bretter: "board", werkzeug: "tool" } as Record<string, string>,
  origins: ["from the south", "from the salt road", "from the city on the river", "over the eastern pass", "from the wine country", "from the coast", "from the hill country", "from the bishop's seat"],
  hofNames: ["New Farm", "Meadow Farm", "Linden Farm", "Sunny Farm", "Birch Farm", "Brook Farm", "Oak Farm", "Clearing Farm"],
  luxuries: ["a piece of Flemish cloth", "pepper and cloves", "a copper kettle", "coloured ribbons", "a steel knife", "glass beads", "a pouch of salt"],
  tannerWork: ["lays hides in the tanning pit", "scrapes hides at the tanner's beam", "fulls leather"],
  he: heEn,
  /** feminine form of a masculine job label (English has none) */
  femaleJob: (m: string) => m,
  /** "The new school" -> "the new school" (running text) */
  lcThe: lcEn,
  /** the same where the sentence needs the dative (no difference in English) */
  datThe: lcEn,
  mayor: mayorEn,
  elder: { m: "Elder", f: "Elder" },
  offices: {
    schreiber: { m: "Town Clerk", f: "Town Clerk" },
    marktvogt: { m: "Market Bailiff", f: "Market Bailiff" },
    buettel: { m: "Beadle", f: "Beadle" },
  } as Record<string, { m: string; f: string }>,
  envoy: "Envoy of the liege lord",
  nothing: "–",

  // ---- eras, discoveries
  eraDawns: (name: string, desc: string) => `A new era dawns: the ${name}. ${desc} The old shake their heads, the young can hardly wait.`,
  eraLog: (name: string) => `New era: **${name}**`,
  discoveryNews: (unlock: string, projs: string[], next: string[]) =>
    `New knowledge opens new paths: ${unlock}.${projs.length ? ` The village council can now deliberate on ${projs.join(" and ")}.` : ""}${next.length ? ` The cleverest already sense more to come (${next.slice(0, 2).join(", ")}).` : ""}`,
  discoveryLog: (short: string, unlock: string) => `Discovered: **${short}** – ${unlock}`,
  godDiscovery: (name: string, text: string) => `${name} has discovered: ${text}`,

  // ---- council motions
  projectMotion: (p: { what: string; taler: number; mat: string; name: string; treasury: number; benefit: string; by?: string }) => ({
    title: `Shall the village ${p.what} (${p.taler} coins from the treasury${p.mat ? `, plus ${p.mat}` : ""})?`,
    yes: `Building will begin: ${p.name}`,
    no: `No coins to spare for ${p.name}`,
    lage: `The common treasury holds ${p.treasury} coins. Benefit: ${p.benefit}.${p.by ? ` The motion is brought by ${p.by}.` : ""}`,
  }),
  zollMotion: (p: { from: number; to: number; up: boolean; lastYear: number; treasury: number }) => ({
    title: `Shall the market toll on sales to foreign traders ${p.up ? "rise" : "fall"} from ${p.from}% to ${p.to}%?`,
    yes: `The market toll is now ${p.to}%`,
    no: `The market toll stays at ${p.from}%`,
    lage: `Last year the toll brought in ${p.lastYear} coins. The treasury holds ${p.treasury} coins.`,
  }),
  stadtMotion: (p: { fee: number; pop: number; era: string }) => ({
    title: `Shall the village petition the liege lord for a town charter (${p.fee} coins fee)?`,
    yes: "The village becomes a town – with a mayor, a market and a wall",
    no: "It remains a village",
    lage: `The village counts ${p.pop} inhabitants and lives in the ${p.era}. A town has market rights, an elected mayor and may build a wall – but also new offices and quarrels.`,
  }),
  stadtRejected: "The old folk are relieved.",
  stadtGranted: "The charter is requested from the liege lord.",

  // ---- major projects
  projectRejectedLog: (name: string) => `Rejected: ${name}`,
  projectNoFunds: "But the treasury no longer suffices – the building must wait.",
  projectDecidedLog: (name: string, taler: number) => `Decided: **${name}** (${taler} coins)`,
  projectStartLog: (name: string) => `Construction begins: ${name}`,
  projectStarted: (missing: boolean) => `Work begins; communal labour for pay from the treasury.${missing ? " Part of the material is still missing." : ""}`,
  boughtMaterial: (the: string, cost: number) => `For ${lcEn(the)} the council buys missing material from outside (${cost} coins).`,
  communalWork: (a: string, b: string, the: string, pct: number) => `${a} and ${b} are working on ${lcEn(the)} as part of the communal labour (${pct}%).`,
  projectFinished: (the: string, isFields: boolean, benefit: string, extra: string) => `Finished: ${the}${isFields ? " has been laid out" : ""} – ${benefit}.${extra}`,
  finishLog: (name: string, benefit: string) => `Finished: **${name}** – ${benefit}`,
  needTanner: " Now the village needs a tanner.",
  inauguration: (n: number, the: string, speaker?: string) =>
    `Inauguration: ${n} people gathered as ${lcEn(the)} was opened with garlands and pennants${speaker ? ` – ${speaker} gave a short speech` : ""}.`,
  festWalk: (name?: string) => `goes to the inauguration${name ? ` (${name})` : ""}`,
  festDo: "joins the inauguration celebration",
  hofFields: (farm: string, fields: number, farmers: number) => ` Out beyond the village stands ${farm} with ${fields} freshly broken fields; ${farmers} ${farmers === 1 ? "farmer works" : "farmers work"} there now.`,
  newFields: (n: number) => ` ${n} new ${n === 1 ? "field lies" : "fields lie"} ploughed and ready for sowing.`,
  hofMigrate: (back: number, extra: string) => `The fields between the houses return to meadow (${back} fields); farmsteads rise outside the village in their place.${extra}`,
  buildWalk: (name: string) => `goes to the communal labour (${name})`,
  buildDoDefault: (name: string) => `helps build the project: ${name}`,
  buildDo: {
    felder: "breaks meadows up into fields",
    steinwege: "lays paving stones",
    stadtmauer: "builds the town wall",
    laternen: "sets up lamp posts",
    wasserleitung: "lays clay pipes",
  } as Record<string, string>,

  // ---- work
  schoolWalk: "hurries to school",
  schoolDo: "learns at school (apprentice)",
  tannerWalk: "goes to work",
  tannerDoElsewhere: "scrapes hides",
  tannerWalkHome: "goes to the tannery",
  apprenticeStory: (name: string, age: number, master: string, masterF: boolean) =>
    `${name} (${age}) lends ${masterF ? "Mistress" : "Master"} ${master} a hand: school in the morning, workshop in the afternoon.`,

  // ---- visitors
  passSnowed: "The pass is snowed in – no traders find their way to the village.",
  arriveWalk: (trader: boolean): string => (trader ? "drives the covered wagon into the village" : "comes up the road with a travelling staff"),
  arriveDo: (trader: boolean): string => (trader ? "sets up a stall at the market" : "looks around the village"),
  visitName: (kind: Kind, lead: string, f: boolean, names: string[]) =>
    kind === "haendler" ? `Caravan of ${lead}` : kind === "gelehrter" ? `Travelling scholar ${lead}` : `${names.length > 1 ? "Travelling journeymen" : f ? "Travelling journeywoman" : "Travelling journeyman"} ${names.join(" and ")}`,
  arriveNews: (p: { kind: Kind; name: string; from: string; wagons: number; names: string[]; stay: number; leadF: boolean; want: string[] }) =>
    p.kind === "haendler" ? `A merchant caravan ${p.from} rolls into the village with ${p.wagons} covered wagons: ${p.names.join(", ")}. They will stay ${p.stay} days at the market and ask above all for ${p.want.length ? p.want.join(", ") : "anything the village can spare"}.`
      : p.kind === "gelehrter" ? `${p.name} comes ${p.from} to the village and means to stay ${p.stay} days. ${p.leadF ? "She" : "He"} knows of things not yet known here.`
      : `${p.name} ${p.names.length > 1 ? "arrive" : "arrives"} ${p.from} on the road and ${p.names.length > 1 ? "seek" : "seeks"} work for a few days.`,
  arriveLog: (name: string, from: string) => `Visit: ${name} (${from})`,
  lectureWalk: "goes to the village square to tell what they know",
  lectureDo: (short?: string): string => (short ? `tells on the square: ${short}` : "tells of faraway cities"),
  lectureStory: (name: string, n: number, text: string, truth: boolean) =>
    `${name} tells ${n} curious listeners on the village square what is known elsewhere: ${text}${truth ? "" : " (Is that so, though?)"}`,

  // ---- trade
  tradeSituation: (p: { from: string; lead: string; good: string; price: string; usual: string; zoll: number; name: string; coins: number }) =>
    `\nSituation: A merchant caravan ${p.from} is at the market. ${p.lead} offers ${p.price} coins apiece for ${p.good} (the usual price is ${p.usual}). ${p.zoll}% of the proceeds go to the common treasury as market toll. ${p.name} has ${p.coins} coins.`,
  tradeQuestion: (name: string, f: boolean, job: string) => `Does ${name} sell some of what ${heEn(f)} produced as ${an(job)} ${job} to the traders?`,
  tradeYes: (good: string) => `sells the ${good} to the traders`,
  tradeNo: "keeps the goods in the village",
  luxuryStory: (name: string, lead: string, item: string, spend: number) => `${name} buys ${item} from ${lead} for ${spend} coins.`,
  councilBuy: (n: number, good: string, cost: number) => `The council buys ${n} ${good} from the caravan for ${cost} coins – the village was short.`,
  cheatCaught: (a: string, lead: string, pct: number) => `${a} catches ${lead} using false weights – the trader meant to pay ${pct}% too little. There is a loud outcry at the market.`,
  smuggleCaught: (a: string, good: string, warden: { name: string; f: boolean } | undefined, fine: number) =>
    `${a} tried to smuggle ${good} past the toll to the traders – ${warden ? `the market bailiff ${warden.name}` : "a neighbour"} noticed. Fine: ${fine} coins, and the good name is gone.`,
  smuggleLog: (name: string, fine: number) => `Smuggling uncovered: ${name} (${fine} coins fine)`,
  smuggleMemory: (good: string) => `Sold ${good} to the traders without paying toll. Nobody noticed.`,
  saleMemory: (n: number, good: string, lead: string, total: number, zoll: number) => `Sold ${n} ${good} to ${lead} for ${total} coins${zoll > 0 ? ` (${Math.round(zoll)} coins toll)` : ""}.`,
  saleStory: (a: string, n: number, good: string, total: number, zoll: number, haggle: number) =>
    `${a} sells ${n} ${good} to the caravan: ${total} coins${haggle > 0 ? " after hard haggling" : haggle < 0 ? ", somewhat under value" : ""}${zoll > 0 ? `, of which ${Math.round(zoll)} coins market toll for the treasury` : ""}.`,
  tradeWalk: (good: string) => `brings ${good} to the market`,
  tradeDo: (lead: string, good: string) => `haggles with ${lead} over ${good}`,
  leaveTrader: (p: { name: string; goods: string[]; taler: number; zoll: number; smuggled: number; caught: number; stayer?: string }) =>
    `${p.name} moves on. ${p.goods.length ? `The people sold ${p.goods.slice(0, 4).join(", ")} – for ${p.taler} coins, of which ${p.zoll} coins market toll went into the treasury` : "There was not much trade this time"}${p.smuggled ? `; goods slipped past the toll ${p.smuggled} ${p.smuggled === 1 ? "time" : "times"}` : ""}${p.caught ? `; fraud or smuggling was uncovered ${p.caught} ${p.caught === 1 ? "time" : "times"}` : ""}.${p.stayer ? ` ${p.stayer}, however, stays in the village.` : ""}`,
  leaveOther: (p: { name: string; ideas: string[]; stayer?: string }) =>
    `${p.name} moves on.${p.ideas.length ? ` Something to talk about stays behind: ${p.ideas.join(", ")}.` : ""}${p.stayer ? ` ${p.stayer}, however, stays and means to settle here.` : ""}`,
  leaveLog: (name: string, goods: string[], taler: number, zoll: number) =>
    `${name}: ${goods.length ? `sold ${goods.slice(0, 5).join(", ")}` : "hardly any trade"} – ${taler} coins, toll ${zoll} coins`,
  stayedLog: (name: string, job: string, from: string) => `Stayed: **${name}** (${job}, ${from})`,

  // ---- town charter
  townDebate: (pop: number) => `The inn gets loud: ${pop} people live here now – more than in many a market town. Should the liege lord be asked for a town charter? The village council is to decide.`,
  charterChron: "A messenger of the liege lord brings the sealed charter: the village has received the **town charter**! It may hold a market, build a wall and elects a mayor. The bells ring all evening.",
  charterLog: "**Town charter** granted",
  electedChron: (p: { again: boolean; name: string; f: boolean; tally: string; loser?: string; hard: boolean }) =>
    `${p.again ? "Re-elected" : "Elected"}: ${p.name} is ${p.f ? mayorEn.f : mayorEn.m} (${p.tally}).${p.loser ? ` ${p.loser} takes the defeat ${p.hard ? "hard" : "calmly"}.` : ""}`,
  electedLog: (again: boolean, f: boolean, name: string, votes: number) => `${again ? "Re-elected" : "Elected"}: ${f ? mayorEn.f : mayorEn.m} **${name}** (${votes} votes)`,
  electedMemory: (again: boolean): string => (again ? "Elected mayor again!" : "I have been elected mayor."),
  electionDispute: " over the mayoral election",
  elderMemory: (name: string) => `In the old days people listened to the old. Now ${name} speaks for everyone.`,
  officeMemory: (title: string) => `I am now the ${title}.`,
  officeStory: (name: string, title: string) => `${name} becomes the town's ${title}.`,
  officeLog: (title: string, name: string) => `New office: ${title} – ${name}`,
  conflictElder: (el: string, m: string) => `${el}, the eldest, accuses ${m} of ruling over the heads of the old. “In the old days the council decided, not one man alone!”`,
  conflictElderWhy: " over the chair of the council",
  conflictGuild: (mayorF: boolean, m: string, zm: string) => `The craftsmen's guild demands from ${mayorF ? mayorEn.f : mayorEn.m} ${m} the right to keep foreign craftsmen away from the market. ${zm} threatens to down tools.`,
  conflictGuildWhy: " over the guild's rights",
  conflictToll: (c: string, vogt: string) => `${c} rails at ${vogt}: the market toll eats up all the profit. Should the toll not be lowered?`,
  conflictTollWhy: " over the market toll",
  conflictWall: (f: string, m: string) => `The farmers grumble: instead of tending the fields they are to toil at the town wall. ${f} says so to ${m}'s face.`,
  conflictWallWhy: " over forced labour on the wall",
  conflictTreasury: (m: string) => `${m} laments the empty town treasury and wants to raise the market toll.`,

  // ---- views, persona, newspaper
  apprenticeLabel: (f: boolean, job: string, master: string | undefined, young: boolean) =>
    `${f ? "Apprentice lass" : "Apprentice lad"}: ${job}${master ? ` under ${master}` : ""}${young ? " (school in the mornings)" : ""}`,
  visitLabel: (name: string, from: string) => `${name} (${from})`,
  personaOffice: (amt: string, isMayor: boolean) => `Holds the office of ${amt}${isMayor ? " – leads the town, is responsible for the treasury, buildings and market" : ""}`,
  personaPassing: (besuch: string) => `Is only passing through: ${besuch}`,
  personaStayed: "Came with a caravan and stayed",
  /** [test, headline] in order; the first test that matches the chronicle text wins */
  headlines: [
    [(t: string) => /\bera\b/.test(t), "A new age begins"],
    [(t: string) => /town charter/i.test(t), "Town charter for our village!"],
    [(t: string) => /\bmayor\b/i.test(t) && /Elected|Re-elected/.test(t), "The town has voted"],
    [(t: string) => /[Cc]aravan/.test(t), "Merchants at the market"],
    [(t: string) => /[Tt]ravelling scholar|tells .* what is known elsewhere/.test(t), "Knowledge from afar"],
    [(t: string) => /New knowledge opens/.test(t), "New knowledge, new paths"],
    [(t: string) => /communal labour|Finished: /.test(t), "Built together"],
    [(t: string) => /[Ss]muggl|past the toll/.test(t), "Smuggling at the market"],
  ] as [(t: string) => boolean, string][],
  reportEra: (era: string, laws: number, total: number, next?: string) => `Era: ${era}; ${laws} of ${total} natural laws discovered${next ? `; next: ${next}` : ""}`,
  reportBuilding: (list: { name: string; pct: number; missing: string[] }[]) =>
    `Communal labour in progress: ${list.map((p) => `${p.name} ${p.pct}%${p.missing.length ? ` (missing: ${p.missing.join(", ")})` : ""}`).join("; ")}`,
  reportTrade: (verkauf: number, zoll: number, pct: number) => `Trade with foreign merchants: ${verkauf} coins earned by the villagers, **${zoll} coins market toll** (${pct}%) for the treasury`,
  reportApprentices: (n: number, school: number) => `Apprentices under 17: ${n} (${school} of them still go to school in the mornings)`,
  reportTown: (day: number, year: number, mayor: string, offices: string) => `Town since day ${day} of year ${year}; Mayor: ${mayor}; Offices: ${offices}`,
};

const de: typeof en = {
  goods: {
    korn: "Korn", gemuese: "Rüben und Kohl", brot: "Brot", mehl: "Mehl", tuch: "Tuch", wolle: "Wolle", werkzeug: "Werkzeug", naegel: "Nägel", spiesse: "Spieße",
    glas: "Glas", ziegel: "Ziegel", kalk: "Kalk", leder: "Leder", fleisch: "Fleisch", bretter: "Bretter", holzkohle: "Holzkohle", holz: "Holz", kaese: "Käse", eisen: "Eisen", stein: "Stein",
  },
  goodsOne: {},
  origins: ["aus dem Süden", "vom Salzweg", "aus der Stadt am Strom", "über den Pass im Osten", "aus dem Weinland", "von der Küste", "aus dem Bergland", "vom Bischofssitz"],
  hofNames: ["Neuhof", "Wiesenhof", "Lindenhof", "Sonnenhof", "Birkenhof", "Bachhof", "Eichhof", "Rodehof"],
  luxuries: ["ein Stück Tuch aus Flandern", "Pfeffer und Nelken", "einen Kupferkessel", "bunte Bänder", "ein Messer aus Stahl", "Glasperlen", "einen Beutel Salz"],
  tannerWork: ["legt Häute in die Lohgrube", "schabt Häute am Gerberbaum", "walkt Leder"],
  he: heDe,
  femaleJob: (m) => (m.endsWith("er") ? m + "in" : m),
  lcThe: lcDe,
  datThe: datDe,
  mayor: mayorDe,
  elder: { m: "Ältester", f: "Älteste" },
  offices: {
    schreiber: { m: "Stadtschreiber", f: "Stadtschreiberin" },
    marktvogt: { m: "Marktvogt", f: "Marktvögtin" },
    buettel: { m: "Büttel", f: "Büttelin" },
  },
  envoy: "Gesandter des Lehnsherrn",
  nothing: "–",

  eraDawns: (name, desc) => `Ein neues Zeitalter bricht an: die ${name}. ${desc} Die Alten schütteln den Kopf, die Jungen können es kaum erwarten.`,
  eraLog: (name) => `Neues Zeitalter: **${name}**`,
  discoveryNews: (unlock, projs, next) =>
    `Neues Wissen eröffnet neue Wege: ${unlock}.${projs.length ? ` Der Dorfrat kann nun über ${projs.join(" und ")} beraten.` : ""}${next.length ? ` Die Klügsten ahnen schon Weiteres (${next.slice(0, 2).join(", ")}).` : ""}`,
  discoveryLog: (short, unlock) => `Entdeckt: **${short}** – ${unlock}`,
  godDiscovery: (name, text) => `${name} hat entdeckt: ${text}`,

  projectMotion: (p) => ({
    title: `Soll das Dorf ${p.what} (${p.taler} Taler aus der Kasse${p.mat ? `, dazu ${p.mat}` : ""})?`,
    yes: `Es wird gebaut: ${p.name}`,
    no: `Kein Geld für ${p.name}`,
    lage: `In der Gemeinschaftskasse liegen ${p.treasury} Taler. Nutzen: ${p.benefit}.${p.by ? ` Den Antrag stellt ${p.by}.` : ""}`,
  }),
  zollMotion: (p) => ({
    title: `Soll der Marktzoll auf Verkäufe an fremde Händler von ${p.from} % auf ${p.to} % ${p.up ? "steigen" : "sinken"}?`,
    yes: `Der Marktzoll beträgt jetzt ${p.to} %`,
    no: `Der Marktzoll bleibt bei ${p.from} %`,
    lage: `Im letzten Jahr brachte der Zoll ${p.lastYear} Taler. In der Kasse liegen ${p.treasury} Taler.`,
  }),
  stadtMotion: (p) => ({
    title: `Soll das Dorf beim Landesherrn das Stadtrecht erbitten (${p.fee} Taler Gebühr)?`,
    yes: "Das Dorf wird eine Stadt – mit Bürgermeister, Markt und Mauer",
    no: "Man bleibt ein Dorf",
    lage: `Das Dorf zählt ${p.pop} Einwohner und lebt in der ${p.era}. Eine Stadt hat Marktrecht, einen gewählten Bürgermeister und darf eine Mauer bauen – aber auch neue Ämter und Streit.`,
  }),
  stadtRejected: "Die Alten sind erleichtert.",
  stadtGranted: "Die Urkunde wird beim Landesherrn erbeten.",

  projectRejectedLog: (name) => `Abgelehnt: ${name}`,
  projectNoFunds: "Doch die Kasse reicht inzwischen nicht mehr – der Bau muss warten.",
  projectDecidedLog: (name, taler) => `Beschlossen: **${name}** (${taler} Taler)`,
  projectStartLog: (name) => `Baubeginn: ${name}`,
  projectStarted: (missing) => `Die Arbeit beginnt; Gemeinwerk gegen Lohn aus der Kasse.${missing ? " Ein Teil des Materials fehlt noch." : ""}`,
  boughtMaterial: (the, cost) => `Für ${lcDe(the)} kauft der Rat fehlendes Material von auswärts (${cost} Taler).`,
  communalWork: (a, b, the, pct) => `${a} und ${b} arbeiten im Gemeinwerk an ${datDe(the)} (${pct} %).`,
  projectFinished: (the, isFields, benefit, extra) => `Geschafft: ${the} ${isFields ? "ist angelegt" : "ist fertig"} – ${benefit}.${extra}`,
  finishLog: (name, benefit) => `Fertig: **${name}** – ${benefit}`,
  needTanner: " Jetzt braucht das Dorf einen Gerber.",
  inauguration: (n, the, speaker) =>
    `Einweihung: ${n} Leute versammelten sich, als ${lcDe(the)} mit Girlanden und Wimpeln eingeweiht wurde${speaker ? ` – ${speaker} hielt eine kleine Rede` : ""}.`,
  festWalk: (name) => `geht zur Einweihung${name ? ` (${name})` : ""}`,
  festDo: "feiert die Einweihung mit",
  hofFields: (farm, fields, farmers) => ` Draußen vor dem Dorf steht der ${farm} mit ${fields} frisch umgebrochenen Feldern; ${farmers} Bauern arbeiten nun dort.`,
  newFields: (n) => ` ${n} neue Felder liegen umgebrochen bereit für die Saat.`,
  hofMigrate: (back, extra) => `Die Äcker zwischen den Häusern werden wieder zu Wiesen (${back} Felder); dafür entstehen Höfe draußen vor dem Dorf.${extra}`,
  buildWalk: (name) => `geht zum Gemeinwerk (${name})`,
  buildDoDefault: (name) => `baut mit am Projekt: ${name}`,
  buildDo: {
    felder: "bricht Wiesen zu Äckern um",
    steinwege: "setzt Pflastersteine",
    stadtmauer: "mauert an der Stadtmauer",
    laternen: "stellt Laternenpfähle auf",
    wasserleitung: "verlegt Tonröhren",
  },

  schoolWalk: "läuft zur Schule",
  schoolDo: "lernt in der Schule (Lehrling)",
  tannerWalk: "geht zur Arbeit",
  tannerDoElsewhere: "schabt Häute",
  tannerWalkHome: "geht zur Gerberei",
  apprenticeStory: (name, age, master, masterF) =>
    `${name} (${age}) geht ${masterF ? "Meisterin" : "Meister"} ${master} zur Hand: vormittags Schule, nachmittags Werkstatt.`,

  passSnowed: "Der Pass ist verschneit – keine Händler finden den Weg ins Dorf.",
  arriveWalk: (trader) => (trader ? "lenkt den Planwagen ins Dorf" : "kommt mit dem Wanderstab die Straße herauf"),
  arriveDo: (trader) => (trader ? "baut am Markt einen Stand auf" : "sieht sich im Dorf um"),
  visitName: (kind, lead, f, names) =>
    kind === "haendler" ? `Karawane von ${lead}` : kind === "gelehrter" ? `${f ? "Wandergelehrte" : "Wandergelehrter"} ${lead}` : `${names.length > 1 ? "Wandergesellen" : f ? "Wandergesellin" : "Wandergeselle"} ${names.join(" und ")}`,
  arriveNews: (p) =>
    p.kind === "haendler" ? `Eine Händlerkarawane ${p.from} rollt mit ${p.wagons} Planwagen ins Dorf: ${p.names.join(", ")}. Sie bleiben ${p.stay} Tage am Markt und fragen besonders nach ${p.want.length ? p.want.join(", ") : "allem, was das Dorf übrig hat"}.`
      : p.kind === "gelehrter" ? `${p.name} kommt ${p.from} ins Dorf und will ${p.stay} Tage bleiben. ${p.leadF ? "Sie" : "Er"} weiß von Dingen, die man hier noch nicht kennt.`
      : `${p.name} ${p.names.length > 1 ? "kommen" : "kommt"} ${p.from} auf der Walz ins Dorf und ${p.names.length > 1 ? "suchen" : "sucht"} für ein paar Tage Arbeit.`,
  arriveLog: (name, from) => `Besuch: ${name} (${from})`,
  lectureWalk: "geht zum Dorfplatz, um zu erzählen",
  lectureDo: (short) => (short ? `erzählt auf dem Platz: ${short}` : "erzählt von fernen Städten"),
  lectureStory: (name, n, text, truth) =>
    `${name} erzählt ${n} Neugierigen auf dem Dorfplatz, was man anderswo weiß: ${text}${truth ? "" : " (Ob das stimmt?)"}`,

  tradeSituation: (p) =>
    `\nLage: Eine Händlerkarawane ${p.from} steht am Markt. ${p.lead} bietet für ${p.good} ${p.price} Taler je Stück (üblich sind ${p.usual}). Vom Erlös gehen ${p.zoll} % Marktzoll an die Gemeinschaftskasse. ${p.name} hat ${p.coins} Taler.`,
  tradeQuestion: (name, f, job) => `Verkauft ${name} einen Teil von dem, was ${heDe(f)} als ${job} erzeugt hat, an die Händler?`,
  tradeYes: (good) => `verkauft ${good} an die Händler`,
  tradeNo: "behält die Ware im Dorf",
  luxuryStory: (name, lead, item, spend) => `${name} kauft bei ${lead} ${item} für ${spend} Taler.`,
  councilBuy: (n, good, cost) => `Der Rat kauft bei der Karawane ${n} ${good} für ${cost} Taler – im Dorf war es knapp.`,
  cheatCaught: (a, lead, pct) => `${a} ertappt ${lead} mit falschen Gewichten – der Händler wollte ${pct} % zu wenig zahlen. Es gibt lautes Gezeter am Markt.`,
  smuggleCaught: (a, good, warden, fine) =>
    `${a} wollte ${good} am Zoll vorbei an die Händler schaffen – ${warden ? `${warden.f ? "die Marktvögtin" : "der Marktvogt"} ${warden.name}` : "ein Nachbar"} hat es bemerkt. Strafe: ${fine} Taler, und der Ruf ist hin.`,
  smuggleLog: (name, fine) => `Schmuggel aufgeflogen: ${name} (${fine} Taler Strafe)`,
  smuggleMemory: (good) => `Habe ${good} ohne Zoll an die Händler verkauft. Hat keiner gemerkt.`,
  saleMemory: (n, good, lead, total, zoll) => `Habe ${n} ${good} an ${lead} verkauft, für ${total} Taler${zoll > 0 ? ` (${Math.round(zoll)} Taler Zoll)` : ""}.`,
  saleStory: (a, n, good, total, zoll, haggle) =>
    `${a} verkauft ${n} ${good} an die Karawane: ${haggle > 0 ? "nach zähem Feilschen " : haggle < 0 ? "etwas unter Wert " : ""}${total} Taler${zoll > 0 ? `, davon ${Math.round(zoll)} Taler Marktzoll für die Kasse` : ""}.`,
  tradeWalk: (good) => `bringt ${good} zum Markt`,
  tradeDo: (lead, good) => `feilscht mit ${lead} um ${good}`,
  leaveTrader: (p) =>
    `${p.name} zieht weiter. ${p.goods.length ? `Die Leute haben ${p.goods.slice(0, 4).join(", ")} verkauft – für ${p.taler} Taler, davon ${p.zoll} Taler Marktzoll in die Kasse` : "Viel Handel gab es diesmal nicht"}${p.smuggled ? `; ${p.smuggled}× ging Ware am Zoll vorbei` : ""}${p.caught ? `; ${p.caught}× flog Betrug oder Schmuggel auf` : ""}.${p.stayer ? ` ${p.stayer} aber bleibt im Dorf.` : ""}`,
  leaveOther: (p) =>
    `${p.name} zieht weiter.${p.ideas.length ? ` Zurück bleibt Gesprächsstoff: ${p.ideas.join(", ")}.` : ""}${p.stayer ? ` ${p.stayer} aber bleibt und will sich hier niederlassen.` : ""}`,
  leaveLog: (name, goods, taler, zoll) =>
    `${name}: ${goods.length ? `verkauft ${goods.slice(0, 5).join(", ")}` : "kaum Handel"} – ${taler} Taler, Zoll ${zoll} Taler`,
  stayedLog: (name, job, from) => `Geblieben: **${name}** (${job}, ${from})`,

  townDebate: (pop) => `Im Gasthaus wird es laut: ${pop} Menschen leben jetzt hier – mehr als in manchem Marktflecken. Soll man beim Landesherrn das Stadtrecht erbitten? Der Dorfrat soll entscheiden.`,
  charterChron: "Ein Bote des Landesherrn bringt die gesiegelte Urkunde: Das Dorf hat das **Stadtrecht**! Es darf einen Markt halten, eine Mauer bauen und wählt einen Bürgermeister. Die Glocken läuten den ganzen Abend.",
  charterLog: "**Stadtrecht** verliehen",
  electedChron: (p) =>
    `${p.again ? "Wiedergewählt" : "Gewählt"}: ${p.name} ist ${p.f ? mayorDe.f : mayorDe.m} (${p.tally}).${p.loser ? ` ${p.loser} nimmt die Niederlage ${p.hard ? "schwer" : "gelassen"}.` : ""}`,
  electedLog: (again, f, name, votes) => `${again ? "Wiedergewählt" : "Gewählt"}: ${f ? mayorDe.f : mayorDe.m} **${name}** (${votes} Stimmen)`,
  electedMemory: (again) => (again ? "Wieder zum Bürgermeister gewählt!" : "Ich bin zum Bürgermeister gewählt worden."),
  electionDispute: " wegen der Bürgermeisterwahl",
  elderMemory: (name) => `Früher hat man auf die Alten gehört. Jetzt redet ${name} für alle.`,
  officeMemory: (title) => `Ich bin jetzt ${title} der Stadt.`,
  officeStory: (name, title) => `${name} wird ${title} der Stadt.`,
  officeLog: (title, name) => `Neues Amt: ${title} – ${name}`,
  conflictElder: (el, m) => `${el}, der Älteste, wirft ${m} vor, über die Köpfe der Alten hinweg zu regieren. „Früher hat der Rat entschieden, nicht ein Einzelner!“`,
  conflictElderWhy: " um den Vorsitz im Rat",
  conflictGuild: (mayorF, m, zm) => `Die Handwerksgilde verlangt vom ${mayorF ? "der Bürgermeisterin" : "Bürgermeister"} ${m} das Recht, fremde Handwerker vom Markt fernzuhalten. ${zm} droht mit Arbeitsniederlegung.`,
  conflictGuildWhy: " um die Zunftrechte",
  conflictToll: (c, vogt) => `${c} schimpft auf ${vogt}: Der Marktzoll fresse den ganzen Gewinn. Ob man den Zoll nicht senken solle?`,
  conflictTollWhy: " wegen des Marktzolls",
  conflictWall: (f, m) => `Die Bauern murren: Statt auf den Äckern sollen sie an der Stadtmauer schuften. ${f} sagt es ${m} ins Gesicht.`,
  conflictWallWhy: " wegen der Mauerfron",
  conflictTreasury: (m) => `${m} klagt über die leere Stadtkasse und will den Marktzoll erhöhen.`,

  apprenticeLabel: (f, job, master, young) =>
    `${f ? "Lehrmädchen" : "Lehrbub"}: ${job}${master ? ` bei ${master}` : ""}${young ? " (vormittags Schule)" : ""}`,
  visitLabel: (name, from) => `${name} (${from})`,
  personaOffice: (amt, isMayor) => `Hat das Amt: ${amt}${isMayor ? " – führt die Stadt, verantwortet Kasse, Bauten und Markt" : ""}`,
  personaPassing: (besuch) => `Ist nur auf der Durchreise: ${besuch}`,
  personaStayed: "Ist mit einer Karawane gekommen und geblieben",
  headlines: [
    [(t) => /Zeitalter/.test(t), "Eine neue Zeit bricht an"],
    [(t) => /Stadtrecht/.test(t), "Stadtrecht für unser Dorf!"],
    [(t) => /Bürgermeister/.test(t) && /Gewählt|Wiedergewählt/.test(t), "Die Stadt hat gewählt"],
    [(t) => /Karawane/.test(t), "Händler am Markt"],
    [(t) => /Wandergelehrte|erzählt .* was man anderswo weiß/.test(t), "Wissen aus der Fremde"],
    [(t) => /Neues Wissen eröffnet/.test(t), "Neues Wissen, neue Wege"],
    [(t) => /Gemeinwerk|Geschafft: /.test(t), "Gemeinsam gebaut"],
    [(t) => /Schmuggel|am Zoll vorbei/.test(t), "Schmuggel am Markt"],
  ],
  reportEra: (era, laws, total, next) => `Zeitalter: ${era}; ${laws} von ${total} Naturgesetzen entdeckt${next ? `; nächstes: ${next}` : ""}`,
  reportBuilding: (list) =>
    `Gemeinwerk im Bau: ${list.map((p) => `${p.name} ${p.pct} %${p.missing.length ? ` (es fehlt: ${p.missing.join(", ")})` : ""}`).join("; ")}`,
  reportTrade: (verkauf, zoll, pct) => `Handel mit fremden Händlern: ${verkauf} Taler Erlös für die Bewohner, **${zoll} Taler Marktzoll** (${pct} %) für die Kasse`,
  reportApprentices: (n, school) => `Lehrlinge unter 17: ${n} (${school} davon gehen vormittags noch zur Schule)`,
  reportTown: (day, year, mayor, offices) => `Stadt seit Tag ${day} im Jahr ${year}; Bürgermeister: ${mayor}; Ämter: ${offices}`,
};

export const T = tx({ en, de });
