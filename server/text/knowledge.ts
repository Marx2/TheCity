// Natural laws, superstitions, hypothesis statements and the knowledge-process lines of server/knowledge.ts, per language.
import { tx } from "../../shared/i18n.ts";

type Sex = "f" | "m";
export type ExpPlace = "plaza" | "field";

type PlaceWords = Record<ExpPlace, { to: string; at: string }>;
const placeEn: PlaceWords = { plaza: { to: "to the village square", at: "on the village square" }, field: { to: "to the field", at: "in the field" } };
const placeDe: PlaceWords = { plaza: { to: "auf den Dorfplatz", at: "auf dem Dorfplatz" }, field: { to: "aufs Feld", at: "auf dem Feld" } };
const placePl: PlaceWords = { plaza: { to: "na plac wiejski", at: "na placu wiejskim" }, field: { to: "na pole", at: "na polu" } };
const countPl = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many}`;

const en = {
  // ------------------------------------------------------------ the hypotheses (id → texts)
  hyps: {
    // ---- true laws of this world
    fieberkraut: {
      text: "Feverwort from the forest edge lowers the fever – but only if it is picked after rain.", short: "Feverwort works only after rain",
      clause: "feverwort works against fever when it is picked after rain", anlass: "After the rain the herb at the forest edge looked fresher and smelled stronger.",
      test: "picks feverwort after the rain and brews a decoction", intent: "gathers feverwort after the rain",
    },
    brache: {
      text: "A field that rests for a year bears almost double afterwards.", short: "Resting fields bear double",
      clause: "a field bears double after a fallow year", anlass: "The field that lay fallow last year stands much thicker than the others.",
      test: "compares the ears on the old fallow field with the others",
    },
    blaupilz: {
      text: "The blue mushrooms on the brook bank ease the cough.", short: "Blue mushrooms ease coughs",
      clause: "the blue mushrooms from the brook bank ease the cough", anlass: "Whoever had eaten of the blue mushrooms by the brook coughed less.",
      test: "gathers blue mushrooms by the brook and gives them to someone who is coughing", intent: "gathers blue mushrooms by the brook",
    },
    eichenrinde: {
      text: "Iron hardened in an oak-bark brew does not break.", short: "Oak bark hardens iron",
      clause: "iron does not break when it is hardened in oak-bark brew", anlass: "The iron that happened to lie in the oak-bark brew did not crack.",
      test: "hardens a piece of iron in oak-bark brew and bends it",
    },
    mondsaat: {
      text: "Grain sown under a waxing moon sprouts faster.", short: "Moon-sown grain sprouts faster",
      clause: "grain sprouts faster when it is sown under a waxing moon", anlass: "What was sown under a waxing moon stood green in the field sooner.",
      test: "sows one row under a waxing moon and one under a waning moon",
    },
    quellwasser: {
      text: "Water from the mountain spring makes children stronger.", short: "Mountain spring water strengthens children",
      clause: "water from the mountain spring makes children stronger", anlass: "The children who drank water at the spring up there are stronger than the others.",
      test: "fetches water from the mountain spring for the children", intent: "fetches water from the mountain spring",
    },
    // ---- plausible, but false
    hufeisen: {
      text: "A horseshoe over the door keeps the fever away from the house.", short: "A horseshoe keeps fever away",
      clause: "a horseshoe over the door keeps the fever away", anlass: "In the house with the horseshoe over the door nobody was ill all winter.",
      test: "nails a horseshoe over the door and waits", intent: "straightens the horseshoe over the door",
    },
    rotbeeren: {
      text: "Red berries from the forest edge cure the cough.", short: "Red berries cure coughs",
      clause: "red berries from the forest edge cure the cough", anlass: "After a few red berries from the forest edge the little one coughed less.",
      test: "gathers red berries and gives them to someone who is coughing", intent: "gathers red berries at the forest edge",
    },
    brunnen: {
      text: "Whoever walks three times around the well stays healthy.", short: "Three times round the well keeps one healthy",
      clause: "whoever walks three times around the well stays healthy", anlass: "The old woman who walks around the well every morning is never ill.",
      test: "walks three times around the well every morning", intent: "walks three times around the well",
    },
    kraehen: {
      text: "Crows in the morning bring bad luck.", short: "Morning crows bring bad luck",
      clause: "crows in the morning bring bad luck", anlass: "Crows sat on the fence in the morning – and at noon the plough broke.",
      test: "watches the crows in the morning and the misfortune afterwards", intent: "shoos the crows from the field",
    },
    salz: {
      text: "Salt on the threshold keeps plagues away.", short: "Salt on the threshold against plague",
      clause: "salt on the threshold keeps plagues away", anlass: "In the last plague the house with the salt before its door was spared.",
      test: "scatters salt on the threshold", intent: "scatters salt on the threshold",
    },
    eichenlaub: {
      text: "Oak leaves in the barn give more milk.", short: "Oak leaves give more milk",
      clause: "oak leaves in the barn give more milk", anlass: "Since oak leaves have lain in the barn, the cow gives more milk.",
      test: "lays oak leaves in the barn and measures the milk", intent: "carries oak leaves into the barn",
    },
    freitag: {
      text: "Iron that is forged on a Friday breaks.", short: "Friday iron breaks",
      clause: "iron forged on a Friday breaks", anlass: "The scythe that was forged on a Friday cracked at once.",
      test: "forges a piece on a Friday and tests it",
    },
    vollmondernte: {
      text: "Grain that is harvested at full moon keeps longer.", short: "Full-moon harvest keeps longer",
      clause: "grain harvested at full moon keeps longer", anlass: "The grain from the full-moon night has not spoiled in the granary.",
      test: "harvests a plot at full moon and stores it separately",
    },
  },
  // ------------------------------------------------------------ speech
  sayDebunkSeen: (clause: string) => `don't you believe that ${clause} – I saw it with my own eyes at the experiment: nothing to it!`,
  sayDebunkTried: (clause: string) => `I tried it out: that ${clause} is superstition.`,
  sayDebunk: (clause: string) => `that ${clause}? That is just superstition, believe me.`,
  sayTried: (clause: string) => `I tried it out – I believe ${clause}.`,
  sayHunch: (clause: string, anlass: string) => `I almost believe ${clause}. ${anlass}`,
  dlgDebunk: (text: string, name: string, why: "seen" | "tried" | "hearsay", tests: number, skeptic: boolean) =>
    `A considers this superstition and wants to talk B, who believes in it, out of it: “${text}” (${name} ${why === "seen" ? "saw at an experiment before witnesses that it is not true" : why === "tried" ? `has tried it ${tests} times himself, without success` : "considers it unproven gossip"}${skeptic ? "; A is a sceptic who only believes what can be tested" : ""}.)`,
  dlgIdea: (text: string, anlass: string, name: string, how: "sure" | "tried" | "hunch", tests: number, successes: number) =>
    `${text} What prompted it: ${anlass} (${name} ${how === "sure" ? "is firmly convinced of it" : how === "tried" ? `has tried it ${tests} times (it worked ${successes} times)` : "only suspects it"}.)`,
  // ------------------------------------------------------------ observing / hearing
  observedMem: (anlass: string, clause: string) => `Observed: ${anlass} Perhaps ${clause}?`,
  suspectsStory: (name: string, clause: string, anlass: string) => `${name} suspects that ${clause}. (${anlass})`,
  heardMem: (sp: string, clause: string) => `${sp} says that ${clause}. Could be true.`,
  heardNonsenseMem: (sp: string, clause: string) => `${sp} believes that ${clause} – nonsense, if you ask me.`,
  pondererMem: (sp: string, clause: string) => `${sp} has made me ponder: perhaps it is not true after all that ${clause}.`,
  offendedMem: (sp: string, clause: string, spSex: Sex) => `${sp} calls it superstition that ${clause}. What does ${spSex === "f" ? "she" : "he"} know of the old ways!`,
  offendedStory: (sp: string, li: string, clause: string) => `${sp} calls it superstition that ${clause} – ${li} furiously objects.`,
  // ------------------------------------------------------------ testing
  testIntent: (clause: string) => `wants to test whether ${clause}`,
  noticeNothingMem: (clause: string) => `Whether ${clause}? I can't really notice anything of it.`,
  testedMem: (clause: string, ok: boolean) => `Tried whether ${clause}: ${ok ? "it worked" : "it did not work"}.`,
  testedStory: (name: string, clause: string, ok: boolean) => `${name} tried whether ${clause} – ${ok ? "it worked" : "it did not work"}.`,
  rejectsStory: (name: string, clause: string) => `${name} no longer thinks that ${clause}.`,
  convincedMem: (text: string) => `Now I am sure: ${text}`,
  discoveredChron: (name: string, re: boolean, text: string) => `${name} has ${re ? "rediscovered" : "discovered"}: ${text}`,
  convincedStory: (name: string, text: string) => `${name} is firmly convinced: ${text}`,
  // ------------------------------------------------------------ public experiments
  expInvite: (place: ExpPlace) => `invites people to an experiment before witnesses ${placeEn[place].to}`,
  expDo: (clause: string) => `tests before witnesses whether ${clause}`,
  expGoes: (first: string) => `goes to ${first}'s experiment`,
  expWatches: (first: string) => `watches ${first}'s experiment`,
  expWishMem: (clause: string) => `I want to test before witnesses whether ${clause}. A fair comparison shall show it.`,
  expNobodyMem: (clause: string) => `Hardly anyone came to my experiment on whether ${clause}.`,
  expNobodyStory: (org: string, place: ExpPlace, clause: string) => `${org} wanted to test ${placeEn[place].at} before witnesses whether ${clause} – but hardly anyone came.`,
  expSawMem: (org: string, text: string) => `Saw with my own eyes at ${org}'s experiment: ${text}`,
  expHokusMem: (org: string, clause: string) => `${org} wants to use an experiment to prove that it isn't true that ${clause}. Hocus-pocus – the old folk knew better.`,
  expNotTrueMem: (org: string, clause: string) => `Saw at ${org}'s experiment: it is not true that ${clause}.`,
  nameList: (l: string[], total: number) => total > l.length + 1 ? `${l.join(", ")} and ${total - l.length} others` : total === l.length + 1 ? `${l.join(", ")} and one other` : l.join(" and "),
  expTitles: [
    (org: string, place: ExpPlace, clause: string, n: number) => `Experiment before witnesses ${placeEn[place].at}: ${org} tests with a fair comparison whether ${clause}. ${n} people look on.`,
    (org: string, place: ExpPlace, clause: string, n: number) => `${n} people throng ${placeEn[place].at}: ${org} wants to show once and for all whether ${clause}.`,
    (org: string, place: ExpPlace, clause: string, n: number) => `${org} has brought ${n} witnesses ${placeEn[place].to} to compare fairly whether ${clause}.`,
  ],
  expOk: ["The difference is plain – it is true!", "The result leaves no doubt: it is true.", "And indeed: it works."],
  expNo: ["No difference – there is nothing to it.", "The result is sobering: no difference.", "Nothing – both sides the same. It is superstition."],
  expConverted: (names: string, n: number) => ` ${names} ${n === 1 ? "is" : "are"} now convinced.`,
  expShaken: (names: string, n: number) => ` ${names} no longer believe${n === 1 ? "s" : ""} in it.`,
  expDeniers: (names: string, n: number) => ` ${names} ${n === 1 ? "refuses" : "refuse"} to accept it all the same.`,
  expClashStory: (sk: string, den: string, denFirst: string, skFirst: string) => `After the experiment ${sk} and ${den} clash: ${denFirst} calls it blasphemy, ${skFirst} speaks of stupid superstition.`,
  expPriestMem: (org: string) => `${org} stages experiments to mock the old customs. That belongs in the pulpit on Sunday.`,
  // ------------------------------------------------------------ sermon, daily
  sermonWarn: (clause: string) => `warns against challenging God with experiments – and defends the old custom that ${clause}`,
  sermonPraise: "praises the inquiring mind as a gift of God",
  sundayMem: (pr: string, clause: string) => `Father ${pr} has preached against the experiments. The old folk knew well why ${clause}.`,
  spreadStory: (n: number, clause: string) => `Word gets around: ${n} people in the village now know that ${clause}.`,
  superstitionStory: (n: number, clause: string) => `Superstition is making the rounds: ${n} people in the village now believe that ${clause}.`,
  keptInBookStory: (name: string, short: string) => `With ${name} dies the last who knew “${short}” – but it is written in the book of the Collegium in the Mist.`,
  lostChron: (name: string, short: string) => `With ${name} a piece of knowledge has been lost: “${short}”.`,
  // ------------------------------------------------------------ persona
  personaConvinced: (list: string) => `Is convinced: ${list}`,
  personaHunch: (list: string) => `Suspects: ${list}`,
  personaRejected: (list: string) => `Considers superstition: ${list}`,
  personaSkeptic: "Is a sceptic: believes only what can be tested before witnesses, and talks others out of their superstitions",
  personaHueter: "Holds on to the lore handed down by the elders and distrusts newfangled experiments",
};

const de: typeof en = {
  hyps: {
    fieberkraut: {
      text: "Fieberkraut vom Waldrand senkt das Fieber – aber nur, wenn man es nach Regen pflückt.", short: "Fieberkraut hilft nur nach Regen",
      clause: "Fieberkraut nach Regen gegen Fieber hilft", anlass: "Nach dem Regen sah das Kraut am Waldrand frischer aus und roch stärker.",
      test: "pflückt Fieberkraut nach dem Regen und kocht einen Sud", intent: "sammelt Fieberkraut nach dem Regen",
    },
    brache: {
      text: "Ein Feld, das ein Jahr ruht, trägt danach fast doppelt.", short: "Ruhende Felder tragen doppelt",
      clause: "ein Feld nach einem Brachjahr doppelt trägt", anlass: "Das Feld, das letztes Jahr brachlag, steht viel dichter als die anderen.",
      test: "vergleicht die Ähren auf dem alten Brachfeld mit den anderen",
    },
    blaupilz: {
      text: "Die blauen Pilze am Bachufer lindern den Husten.", short: "Blaupilze lindern Husten",
      clause: "die blauen Pilze vom Bachufer den Husten lindern", anlass: "Wer von den blauen Pilzen am Bach gegessen hatte, hustete weniger.",
      test: "sammelt blaue Pilze am Bach und gibt sie einem Hustenden", intent: "sammelt blaue Pilze am Bach",
    },
    eichenrinde: {
      text: "In Eichenrindensud gehärtetes Eisen bricht nicht.", short: "Eichenrinde härtet Eisen",
      clause: "Eisen nicht bricht, wenn man es in Eichenrindensud härtet", anlass: "Das Eisen, das zufällig im Eichenrindensud lag, ist nicht gesprungen.",
      test: "härtet ein Eisen in Eichenrindensud und biegt es",
    },
    mondsaat: {
      text: "Bei zunehmendem Mond gesätes Korn keimt schneller.", short: "Mondsaat keimt schneller",
      clause: "Korn schneller keimt, wenn man es bei zunehmendem Mond sät", anlass: "Was bei zunehmendem Mond gesät wurde, stand früher grün auf dem Acker.",
      test: "sät eine Reihe bei zunehmendem Mond und eine bei abnehmendem",
    },
    quellwasser: {
      text: "Wasser aus der Bergquelle macht Kinder kräftiger.", short: "Bergquellwasser stärkt Kinder",
      clause: "Wasser aus der Bergquelle Kinder kräftiger macht", anlass: "Die Kinder, die oben an der Quelle Wasser tranken, sind kräftiger als die anderen.",
      test: "holt Wasser von der Bergquelle für die Kinder", intent: "holt Wasser von der Bergquelle",
    },
    hufeisen: {
      text: "Ein Hufeisen über der Tür hält das Fieber vom Haus fern.", short: "Hufeisen hält Fieber fern",
      clause: "ein Hufeisen über der Tür das Fieber fernhält", anlass: "Im Haus mit dem Hufeisen über der Tür war den ganzen Winter niemand krank.",
      test: "nagelt ein Hufeisen über die Tür und wartet ab", intent: "rückt das Hufeisen über der Tür zurecht",
    },
    rotbeeren: {
      text: "Rote Beeren vom Waldrand heilen den Husten.", short: "Rote Beeren heilen Husten",
      clause: "rote Beeren vom Waldrand den Husten heilen", anlass: "Nach ein paar roten Beeren vom Waldrand hustete der Kleine weniger.",
      test: "sammelt rote Beeren und gibt sie einem Hustenden", intent: "sammelt rote Beeren am Waldrand",
    },
    brunnen: {
      text: "Wer den Brunnen dreimal umrundet, bleibt gesund.", short: "Dreimal um den Brunnen hält gesund",
      clause: "gesund bleibt, wer den Brunnen dreimal umrundet", anlass: "Die alte Frau, die jeden Morgen um den Brunnen geht, ist nie krank.",
      test: "geht jeden Morgen dreimal um den Brunnen", intent: "geht dreimal um den Brunnen",
    },
    kraehen: {
      text: "Krähen am Morgen bringen Unglück.", short: "Morgenkrähen bringen Unglück",
      clause: "Krähen am Morgen Unglück bringen", anlass: "Am Morgen saßen Krähen auf dem Zaun – und mittags brach der Pflug.",
      test: "achtet auf die Krähen am Morgen und auf das Unglück danach", intent: "scheucht die Krähen vom Feld",
    },
    salz: {
      text: "Salz auf der Schwelle hält Seuchen ab.", short: "Salz auf der Schwelle gegen Seuchen",
      clause: "Salz auf der Schwelle Seuchen abhält", anlass: "Bei der letzten Seuche blieb das Haus mit dem Salz vor der Tür verschont.",
      test: "streut Salz auf die Schwelle", intent: "streut Salz auf die Schwelle",
    },
    eichenlaub: {
      text: "Eichenlaub im Stall gibt mehr Milch.", short: "Eichenlaub gibt mehr Milch",
      clause: "Eichenlaub im Stall mehr Milch gibt", anlass: "Seit Eichenlaub im Stall liegt, gibt die Kuh mehr Milch.",
      test: "legt Eichenlaub in den Stall und misst die Milch", intent: "trägt Eichenlaub in den Stall",
    },
    freitag: {
      text: "Eisen, das am Freitag geschmiedet wird, bricht.", short: "Freitagseisen bricht",
      clause: "am Freitag geschmiedetes Eisen bricht", anlass: "Die Sense, die am Freitag geschmiedet wurde, ist gleich gesprungen.",
      test: "schmiedet am Freitag ein Stück und prüft es",
    },
    vollmondernte: {
      text: "Korn, das bei Vollmond geerntet wird, hält sich länger.", short: "Vollmondernte hält länger",
      clause: "bei Vollmond geerntetes Korn sich länger hält", anlass: "Das Korn von der Vollmondnacht ist im Speicher nicht verdorben.",
      test: "erntet ein Stück bei Vollmond und lagert es getrennt",
    },
  },
  sayDebunkSeen: (clause) => `glaub doch nicht, dass ${clause} – ich hab's beim Versuch mit eigenen Augen gesehen: nichts dran!`,
  sayDebunkTried: (clause) => `ich hab's ausprobiert: Dass ${clause}, ist Aberglaube.`,
  sayDebunk: (clause) => `dass ${clause}? Das ist doch Aberglaube, glaub mir.`,
  sayTried: (clause) => `ich hab's ausprobiert – ich glaube, ${clause}.`,
  sayHunch: (clause, anlass) => `ich glaube fast, ${clause}. ${anlass}`,
  dlgDebunk: (text, name, why, tests, skeptic) =>
    `A hält das für Aberglauben und will B, der/die daran glaubt, davon abbringen: „${text}“ (${name} ${why === "seen" ? "hat bei einem Versuch vor Zeugen gesehen, dass es nicht stimmt" : why === "tried" ? `hat es ${tests}× selbst ausprobiert, ohne Erfolg` : "hält es für unbewiesenes Gerede"}${skeptic ? "; A ist ein Skeptiker, der nur glaubt, was man prüfen kann" : ""}.)`,
  dlgIdea: (text, anlass, name, how, tests, successes) =>
    `${text} Anlass: ${anlass} (${name} ${how === "sure" ? "ist fest davon überzeugt" : how === "tried" ? `hat es ${tests}× ausprobiert (${successes}× geklappt)` : "vermutet es nur"}.)`,
  observedMem: (anlass, clause) => `Beobachtet: ${anlass} Vielleicht ${clause}?`,
  suspectsStory: (name, clause, anlass) => `${name} vermutet, dass ${clause}. (${anlass})`,
  heardMem: (sp, clause) => `${sp} meint, dass ${clause}. Könnte stimmen.`,
  heardNonsenseMem: (sp, clause) => `${sp} glaubt, dass ${clause} – Unsinn, wenn du mich fragst.`,
  pondererMem: (sp, clause) => `${sp} hat mich ins Grübeln gebracht: Vielleicht stimmt es doch nicht, dass ${clause}.`,
  offendedMem: (sp, clause, spSex) => `${sp} nennt es Aberglauben, dass ${clause}. Was weiß ${spSex === "f" ? "sie" : "er"} schon von den alten Dingen!`,
  offendedStory: (sp, li, clause) => `${sp} nennt es Aberglauben, dass ${clause} – ${li} hält erbost dagegen.`,
  testIntent: (clause) => `will ausprobieren, ob ${clause}`,
  noticeNothingMem: (clause) => `Ob ${clause}? So recht merke ich nichts davon.`,
  testedMem: (clause, ok) => `Ausprobiert, ob ${clause}: ${ok ? "es hat geklappt" : "es hat nicht geklappt"}.`,
  testedStory: (name, clause, ok) => `${name} hat ausprobiert, ob ${clause} – ${ok ? "es hat geklappt" : "es hat nicht geklappt"}.`,
  rejectsStory: (name, clause) => `${name} hält nichts mehr davon, dass ${clause}.`,
  convincedMem: (text) => `Jetzt bin ich sicher: ${text}`,
  discoveredChron: (name, re, text) => `${name} hat ${re ? "wiederentdeckt" : "entdeckt"}: ${text}`,
  convincedStory: (name, text) => `${name} ist fest überzeugt: ${text}`,
  expInvite: (place) => `lädt zum Versuch vor Zeugen ${placeDe[place].to}`,
  expDo: (clause) => `prüft vor Zeugen, ob ${clause}`,
  expGoes: (first) => `geht zum Versuch von ${first}`,
  expWatches: (first) => `schaut beim Versuch von ${first} zu`,
  expWishMem: (clause) => `Ich will vor Zeugen prüfen, ob ${clause}. Ein gerechter Vergleich soll es zeigen.`,
  expNobodyMem: (clause) => `Kaum jemand kam zu meinem Versuch, ob ${clause}.`,
  expNobodyStory: (org, place, clause) => `${org} wollte ${placeDe[place].at} vor Zeugen prüfen, ob ${clause} – doch kaum jemand kam.`,
  expSawMem: (org, text) => `Beim Versuch von ${org} mit eigenen Augen gesehen: ${text}`,
  expHokusMem: (org, clause) => `${org} will mit einem Versuch beweisen, dass nicht stimmt, dass ${clause}. Hokuspokus – die Alten wussten es besser.`,
  expNotTrueMem: (org, clause) => `Beim Versuch von ${org} gesehen: Dass ${clause}, stimmt nicht.`,
  nameList: (l, total) => total > l.length + 1 ? `${l.join(", ")} und ${total - l.length} weitere` : total === l.length + 1 ? `${l.join(", ")} und noch jemand` : l.join(" und "),
  expTitles: [
    (org, place, clause, n) => `Versuch vor Zeugen ${placeDe[place].at}: ${org} prüft mit einem gerechten Vergleich, ob ${clause}. ${n} Leute schauen zu.`,
    (org, place, clause, n) => `${placeDe[place].at[0]!.toUpperCase()}${placeDe[place].at.slice(1)} drängen sich ${n} Leute: ${org} will ein für alle Mal zeigen, ob ${clause}.`,
    (org, place, clause, n) => `${org} hat ${n} Zeugen ${placeDe[place].to} geholt, um gerecht zu vergleichen, ob ${clause}.`,
  ],
  expOk: ["Der Unterschied ist deutlich – es stimmt!", "Das Ergebnis lässt keinen Zweifel: Es stimmt.", "Und tatsächlich: Es wirkt."],
  expNo: ["Kein Unterschied – es ist nichts dran.", "Das Ergebnis ist ernüchternd: kein Unterschied.", "Nichts – beide Seiten gleich. Es ist Aberglaube."],
  expConverted: (names, n) => ` ${names} ${n === 1 ? "ist" : "sind"} jetzt überzeugt.`,
  expShaken: (names, n) => ` ${names} ${n === 1 ? "glaubt" : "glauben"} nicht mehr daran.`,
  expDeniers: (names, n) => ` ${names} ${n === 1 ? "will" : "wollen"} es trotzdem nicht wahrhaben.`,
  expClashStory: (sk, den, denFirst, skFirst) => `Nach dem Versuch geraten ${sk} und ${den} aneinander: ${denFirst} nennt es Gotteslästerei, ${skFirst} spricht von dummem Aberglauben.`,
  expPriestMem: (org) => `${org} führt Versuche vor, die alten Bräuche zu verhöhnen. Das gehört am Sonntag auf die Kanzel.`,
  sermonWarn: (clause) => `warnt davor, Gott mit Versuchen herauszufordern – und verteidigt den alten Brauch, dass ${clause}`,
  sermonPraise: "lobt den prüfenden Verstand als Gabe Gottes",
  sundayMem: (pr, clause) => `Pfarrer ${pr} hat gegen die Versuche gepredigt. Die Alten wussten schon, warum ${clause}.`,
  spreadStory: (n, clause) => `Es spricht sich herum: ${n} Leute im Dorf wissen inzwischen, dass ${clause}.`,
  superstitionStory: (n, clause) => `Aberglaube macht die Runde: ${n} Leute im Dorf glauben inzwischen, dass ${clause}.`,
  keptInBookStory: (name, short) => `Mit ${name} stirbt der letzte, der „${short}“ wusste – doch es steht im Buch des Kollegiums im Nebel.`,
  lostChron: (name, short) => `Mit ${name} ist ein Wissen verloren gegangen: „${short}“.`,
  personaConvinced: (list) => `Ist überzeugt: ${list}`,
  personaHunch: (list) => `Vermutet: ${list}`,
  personaRejected: (list) => `Hält für Aberglauben: ${list}`,
  personaSkeptic: "Ist ein Skeptiker: glaubt nur, was man vor Zeugen prüfen kann, und redet anderen ihren Aberglauben aus",
  personaHueter: "Hält am überlieferten Wissen der Alten fest und misstraut neumodischen Versuchen",
};

const pl: typeof en = {
  hyps: {
    fieberkraut: {
      text: "Gorączkowiec z brzegu lasu obniża gorączkę – ale tylko wtedy, gdy zerwie się go po deszczu.", short: "Gorączkowiec działa tylko po deszczu",
      clause: "gorączkowiec zerwany po deszczu pomaga na gorączkę", anlass: "Po deszczu zioło na skraju lasu wyglądało świeżej i pachniało mocniej.",
      test: "zrywa gorączkowiec po deszczu i parzy z niego napar", intent: "zbiera gorączkowiec po deszczu",
    },
    brache: {
      text: "Pole, które odpoczywa rok, potem plonuje prawie dwukrotnie.", short: "Odpoczywające pola plonują podwójnie",
      clause: "pole po roku ugoru plonuje podwójnie", anlass: "Pole, które leżało ugorem w zeszłym roku, stoi dużo gęściej niż inne.",
      test: "porównuje kłosy na starym ugorze z innymi polami",
    },
    blaupilz: {
      text: "Niebieskie grzyby z brzegu potoku łagodzą kaszel.", short: "Niebieskie grzyby łagodzą kaszel",
      clause: "niebieskie grzyby z brzegu potoku łagodzą kaszel", anlass: "Kto zjadł niebieskie grzyby nad potokiem, kaszlał mniej.",
      test: "zbiera niebieskie grzyby nad potokiem i daje je kaszlącemu", intent: "zbiera niebieskie grzyby nad potokiem",
    },
    eichenrinde: {
      text: "Żelazo hartowane w wywarze z kory dębowej nie pęka.", short: "Kora dębowa hartuje żelazo",
      clause: "żelazo nie pęka, gdy hartuje się je w wywarze z kory dębowej", anlass: "Żelazo, które przypadkiem leżało w wywarze z kory dębowej, nie pękło.",
      test: "hartuje kawałek żelaza w wywarze z kory dębowej i go zgina",
    },
    mondsaat: {
      text: "Zboże zasiane przy przybywającym księżycu szybciej kiełkuje.", short: "Zboże z siewu przy księżycu kiełkuje szybciej",
      clause: "zboże szybciej kiełkuje, gdy sieje się je przy przybywającym księżycu", anlass: "Co zasiano przy przybywającym księżycu, wcześniej zazieleniło się na polu.",
      test: "sieje jeden rząd przy przybywającym księżycu, a jeden przy ubywającym",
    },
    quellwasser: {
      text: "Woda z górskiego źródła czyni dzieci silniejszymi.", short: "Woda z górskiego źródła wzmacnia dzieci",
      clause: "woda z górskiego źródła czyni dzieci silniejszymi", anlass: "Dzieci, które piły wodę u źródła na górze, są silniejsze od innych.",
      test: "przynosi dzieciom wodę z górskiego źródła", intent: "przynosi wodę z górskiego źródła",
    },
    hufeisen: {
      text: "Podkowa nad drzwiami trzyma gorączkę z dala od domu.", short: "Podkowa trzyma gorączkę z dala",
      clause: "podkowa nad drzwiami trzyma gorączkę z dala", anlass: "W domu z podkową nad drzwiami nikt nie chorował przez całą zimę.",
      test: "przybija podkowę nad drzwiami i czeka", intent: "poprawia podkowę nad drzwiami",
    },
    rotbeeren: {
      text: "Czerwone jagody z brzegu lasu leczą kaszel.", short: "Czerwone jagody leczą kaszel",
      clause: "czerwone jagody z brzegu lasu leczą kaszel", anlass: "Po kilku czerwonych jagodach z brzegu lasu maluch kaszlał mniej.",
      test: "zbiera czerwone jagody i daje je kaszlącemu", intent: "zbiera czerwone jagody na brzegu lasu",
    },
    brunnen: {
      text: "Kto trzy razy obejdzie studnię, pozostaje zdrowy.", short: "Trzy obejścia studni zdrowią",
      clause: "kto trzy razy obejdzie studnię, pozostaje zdrowy", anlass: "Stara kobieta, która co rana chodzi wokół studni, nigdy nie choruje.",
      test: "co rana trzy razy obchodzi studnię", intent: "obchodzi trzy razy studnię",
    },
    kraehen: {
      text: "Wrony rano przynoszą pecha.", short: "Poranne wrony przynoszą pecha",
      clause: "wrony rano przynoszą pecha", anlass: "Rano wrony siedziały na płocie – a w południe pękł pług.",
      test: "patrzy na wrony rano i na nieszczęście potem", intent: "przegania wrony z pola",
    },
    salz: {
      text: "Sól na progu odstrasza zarazę.", short: "Sól na progu przeciw zarazie",
      clause: "sól na progu odstrasza zarazę", anlass: "W ostatniej zarazie dom z solą przed drzwiami został oszczędzony.",
      test: "rozsypuje sól na progu", intent: "rozsypuje sól na progu",
    },
    eichenlaub: {
      text: "Liście dębu w oborze dają więcej mleka.", short: "Liście dębu dają więcej mleka",
      clause: "liście dębu w oborze dają więcej mleka", anlass: "Odkąd w oborze leżą liście dębu, krowa daje więcej mleka.",
      test: "kładzie liście dębu w oborze i mierzy mleko", intent: "wnosi liście dębu do obory",
    },
    freitag: {
      text: "Żelazo kute w piątek pęka.", short: "Piątkowe żelazo pęka",
      clause: "żelazo kute w piątek pęka", anlass: "Kosa, która została wykuta w piątek, od razu pękła.",
      test: "kuje w piątek kawałek i go sprawdza",
    },
    vollmondernte: {
      text: "Zboże zebrane przy pełni księżyca dłużej się trzyma.", short: "Żniwa przy pełni trzymają się dłużej",
      clause: "zboże zebrane przy pełni księżyca dłużej się trzyma", anlass: "Zboże z nocy pełni nie zepsuło się w spichlerzu.",
      test: "zbiera kawałek pola przy pełni księżyca i składuje osobno",
    },
  },
  sayDebunkSeen: (clause) => `nie wierz, że ${clause} – na doświadczeniu widziano to na własne oczy: nic w tym nie ma!`,
  sayDebunkTried: (clause) => `sprawdzono to: że ${clause}, to przesąd.`,
  sayDebunk: (clause) => `że ${clause}? To przesąd, uwierz mi.`,
  sayTried: (clause) => `sprawdzono – wierzę, że ${clause}.`,
  sayHunch: (clause, anlass) => `prawie wierzę, że ${clause}. ${anlass}`,
  dlgDebunk: (text, name, why, tests, skeptic) =>
    `A uważa to za przesąd i chce przekonać B, który w to wierzy: „${text}” (${name}: ${why === "seen" ? "na doświadczeniu przed świadkami widziano, że to nieprawda" : why === "tried" ? `próbowano już ${tests}×, bez skutku` : "to niesprawdzona plotka"}${skeptic ? "; A jest sceptykiem, który wierzy tylko w to, co można sprawdzić" : ""}.)`,
  dlgIdea: (text, anlass, name, how, tests, successes) =>
    `${text} Powód: ${anlass} (${name}: ${how === "sure" ? "jest tego mocno przekonany" : how === "tried" ? `próbowano ${tests}×, udało się ${successes}×` : "tylko podejrzewa"}.)`,
  observedMem: (anlass, clause) => `Zaobserwowano: ${anlass} Może ${clause}?`,
  suspectsStory: (name, clause, anlass) => `${name} podejrzewa, że ${clause}. (${anlass})`,
  heardMem: (sp, clause) => `${sp} mówi, że ${clause}. Mogło być prawdą.`,
  heardNonsenseMem: (sp, clause) => `${sp} wierzy, że ${clause} – bzdura, jeśli mnie pytasz.`,
  pondererMem: (sp, clause) => `${sp} dał mi do myślenia: może jednak nieprawda, że ${clause}.`,
  offendedMem: (sp, clause, spSex) => `${sp} nazywa przesądem to, że ${clause}. Co ${spSex === "f" ? "ona" : "on"} wie o dawnych sprawach!`,
  offendedStory: (sp, li, clause) => `${sp} nazywa przesądem to, że ${clause} – ${li} gniewnie protestuje.`,
  testIntent: (clause) => `chce sprawdzić, czy ${clause}`,
  noticeNothingMem: (clause) => `Czy ${clause}? Niewiele z tego zauważam.`,
  testedMem: (clause, ok) => `Sprawdzono, czy ${clause}: ${ok ? "udało się" : "nie udało się"}.`,
  testedStory: (name, clause, ok) => `U ${name} sprawdzono, czy ${clause} – ${ok ? "udało się" : "nie udało się"}.`,
  rejectsStory: (name, clause) => `${name} nie wierzy już, że ${clause}.`,
  convincedMem: (text) => `Teraz nie ma wątpliwości: ${text}`,
  discoveredChron: (name, re, text) => `${name}: ${re ? "ponownie odkryto" : "odkryto"}: ${text}`,
  convincedStory: (name, text) => `${name} jest mocno przekonany: ${text}`,
  expInvite: (place) => `zaprasza na doświadczenie przed świadkami ${placePl[place].to}`,
  expDo: (clause) => `sprawdza przed świadkami, czy ${clause}`,
  expGoes: (first) => `idzie na doświadczenie ${first}`,
  expWatches: (first) => `patrzy na doświadczenie ${first}`,
  expWishMem: (clause) => `Chcę przed świadkami sprawdzić, czy ${clause}. Sprawiedliwe porównanie ma to pokazać.`,
  expNobodyMem: (clause) => `Prawie nikt nie przyszedł na moje doświadczenie, czy ${clause}.`,
  expNobodyStory: (org, place, clause) => `${org} chciał ${placePl[place].at} sprawdzić przed świadkami, czy ${clause} – ale prawie nikt nie przyszedł.`,
  expSawMem: (org, text) => `Widziano na własne oczy na doświadczeniu ${org}: ${text}`,
  expHokusMem: (org, clause) => `${org} chce doświadczeniem udowodnić, że nieprawda, iż ${clause}. Hokus-pokus – dawni wiedzieli lepiej.`,
  expNotTrueMem: (org, clause) => `Na doświadczeniu ${org} widziano: nieprawda, że ${clause}.`,
  nameList: (l, total) => total > l.length + 1 ? `${l.join(", ")} i ${total - l.length} innych` : total === l.length + 1 ? `${l.join(", ")} i jeszcze jedna osoba` : l.join(" i "),
  expTitles: [
    (org, place, clause, n) => `Doświadczenie przed świadkami ${placePl[place].at}: ${org} sprawdza przy sprawiedliwym porównaniu, czy ${clause}. Przygląda się ${countPl(n, "osoba", "osoby", "osób")}.`,
    (org, place, clause, n) => `${countPl(n, "osoba tłoczy", "osoby tłoczą", "osób tłoczy")} się ${placePl[place].at}: ${org} chce raz na zawsze pokazać, czy ${clause}.`,
    (org, place, clause, n) => `${org} przyprowadził ${n} świadków ${placePl[place].to}, by sprawiedliwie porównać, czy ${clause}.`,
  ],
  expOk: ["Różnica jest wyraźna – to prawda!", "Wynik nie pozostawia wątpliwości: to prawda.", "I rzeczywiście: działa."],
  expNo: ["Żadnej różnicy – nic w tym nie ma.", "Wynik jest otrzeźwiający: brak różnicy.", "Nic – obie strony tak samo. To przesąd."],
  expConverted: (names, n) => ` ${names} ${n === 1 ? "jest już przekonany" : "są już przekonani"}.`,
  expShaken: (names, n) => ` ${names} ${n === 1 ? "nie wierzy" : "nie wierzą"} już w to.`,
  expDeniers: (names, n) => ` ${names} ${n === 1 ? "nie chce" : "nie chcą"} tego jednak przyjąć.`,
  expClashStory: (sk, den, denFirst, skFirst) => `Po doświadczeniu ${sk} i ${den} zwarli się: ${denFirst} nazywa to bluźnierstwem, ${skFirst} mówi o głupim przesądzie.`,
  expPriestMem: (org) => `${org} urządza doświadczenia, by wyśmiewać dawne obyczaje. To powinno trafić na ambonę w niedzielę.`,
  sermonWarn: (clause) => `przestrzega przed wystawianiem Boga na próbę doświadczeniami – i broni dawnego zwyczaju, że ${clause}`,
  sermonPraise: "chwali dociekliwy umysł jako dar Boży",
  sundayMem: (pr, clause) => `Ojciec ${pr} kazał przeciw doświadczeniom. Dawni wiedzieli dobrze, dlaczego ${clause}.`,
  spreadStory: (n, clause) => `Słowo się rozchodzi: ${countPl(n, "osoba we wsi wie", "osoby we wsi wiedzą", "osób we wsi wie")} już, że ${clause}.`,
  superstitionStory: (n, clause) => `Przesąd krąży po wsi: ${countPl(n, "osoba we wsi wierzy", "osoby we wsi wierzą", "osób we wsi wierzy")}, że ${clause}.`,
  keptInBookStory: (name, short) => `Wraz z ${name} odchodzi ostatni, kto znał „${short}” – ale zapisano to w księdze Kolegium we Mgle.`,
  lostChron: (name, short) => `Wraz z ${name} zaginęła pewna wiedza: „${short}”.`,
  personaConvinced: (list) => `Jest przekonany: ${list}`,
  personaHunch: (list) => `Podejrzewa: ${list}`,
  personaRejected: (list) => `Uważa za przesąd: ${list}`,
  personaSkeptic: "Jest sceptykiem: wierzy tylko w to, co można sprawdzić przed świadkami, i wyperswadowuje innym przesądy",
  personaHueter: "Trzyma się przekazanej wiedzy przodków i nie ufa nowomodnym doświadczeniom",
};

export const T = tx({ en, de, pl });
