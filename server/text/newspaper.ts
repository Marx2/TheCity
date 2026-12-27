// Chronicle & village newspaper texts (server/newspaper.ts), per language.
import { tx } from "../../shared/i18n.ts";

type Sex = "f" | "m";
interface Db { supPct: number; sup: { clause: string }; lawPct: number; law: { clause: string } }

const en = {
  paper: "The Village Messenger",
  /** matches a chronicle text that reports an experiment before witnesses */
  witnessRe: /witness/i,
  /** matches an experiment result that debunks a belief */
  debunkRe: /no difference|nothing to it|superstition/i,
  /** place phrases inside chronicle texts ("a different place" bonus of the novelty filter) */
  placeRe: /\b(on the (?:village square|market|field|farm|graveyard)|at the (?:well|mill|market)|in the smithy|in front of the (?:church|bakery|school)|at the inn|at the tavern|at the woodcutter's)\b/i,
  recordTail: " More than ever before!",
  he: (sex: Sex): string => (sex === "f" ? "she" : "he"),
  sermonTail: (who: string, text: string) => ` – ${who} ${text}.`,
  sermon: {
    plague: "calls for penance and togetherness during the plague",
    consolation: "speaks about death and consolation",
    thanks: "preaches about gratitude",
    sharing: "urges sharing in times of need",
    harvest: "gives thanks for the harvest",
    belief: {
      Glaube: ["admonishes the doubters to repent", "preaches about the fear of God"],
      Teilen: ["preaches that everyone should look after themselves", "preaches about charity"],
      Fremde: ["warns against strangers", "preaches about hospitality"],
      Obrigkeit: ["preaches about conscience before obedience", "preaches about obedience and order"],
      Neues: ["warns against newfangled things", "praises diligence and curiosity"],
    } as Record<string, [string, string]>,
  },
  guestPriest: (name: string) => `Even Father ${name} is sitting at the table.`,
  guestNewcomer: (name: string, sex: Sex) => `Right in the middle: ${name}, the newcomer to the village.`,
  guestDebate: (sk: string, hu: string) => `At the regulars' table ${sk} and ${hu} argue about what is knowledge and what is superstition.`,
  guestElder: (name: string, sex: Sex) => `${name} has ventured out too, despite ${sex === "f" ? "her" : "his"} age.`,

  chronistStart: (name: string, took: boolean, paper: string) => `${name} ${took ? "takes over" : "founds"} the village gazette “${paper}” and will write it every week from now on.`,
  someone: "someone",

  // ------------------------------------------------------------ LLM prompt
  promptSystem:
    "You write the weekly village gazette of a small pre-industrial medieval village, from the point of view of one particular villager who is its author. " +
    "The author is not neutral: they present friends kindly, play down the faults of friends, are pointed or curt about people they dislike, and write their opinion on the village's disputed questions clearly into the paper (in keeping with their temperament and beliefs). " +
    "Plain English in the tone of an old village gazette, lively and concrete, using the names from the reports; no emojis, no modern slang. " +
    "Stick strictly to the reports: do not invent events, experiments, persons or family relations; take over the results of experiments exactly as they stand in the report. " +
    "Report in the third person; the author took part themself only where their name appears in the report. The colouring comes from selection, choice of words and commentary, not from false facts. " +
    "Answer only with JSON, in English, keeping these exact keys: {\"titel\":\"a gripping headline about the most important report (not the name of the paper)\",\"artikel\":[{\"ueberschrift\":\"…\",\"text\":\"2–4 sentences\",\"art\":\"bericht\"|\"meinung\"}]} (\"bericht\" = report, \"meinung\" = opinion piece)",
  biasFriend: " (concerns friends of the author)",
  biasFoe: " (concerns people the author dislikes)",
  biasSelf: " (concerns the author)",
  promptAuthor: (persona: string) => `Author:\n${persona}\n`,
  promptRejected: (rej: string[]) => `The author considers this superstition: ${rej.join("; ")}.\n`,
  promptSkeptic: "The author is a skeptic: believes only what can be tested before witnesses, and mocks superstition.\n",
  promptKeeper: "The author holds to the handed-down knowledge of the old folk and distrusts the newfangled experiments of the scholars.\n",
  promptFriends: (names: string[]) => `Friends of the author: ${names.join(", ")}.\n`,
  promptFoes: (names: string[]) => `People the author dislikes: ${names.join(", ")}.\n`,
  promptIssue: (paper: string, nr: number, year: number, day: number) => `\nNewspaper: “${paper}”, issue no. ${nr}, year ${year}, week ending day ${day}.\n`,
  promptDebate: (supPct: number, supClause: string, skeptics: number, keepers: number) =>
    `Dispute in the village – what is true, what is superstition? The most widespread disputed belief: ${supPct}% are convinced that ${supClause}. ` +
    `The village has ${skeptics} skeptics and ${keepers} keepers of the old knowledge.\n`,
  promptReports: (lines: string) => `\nReports of this week from the village chronicle:\n${lines}\n`,
  promptTask: "\nWrite 3 to 5 short articles: the most important events of the week as reports (coloured by the author's point of view) and exactly one opinion piece on the hottest topic of the week. Combine repetitions. Write everything in English.",

  // ------------------------------------------------------------ template issue
  head: {
    death: (name: string) => `Mourning for ${name}`,
    birth: "New life in the village",
    arrival: "A new face",
    discoveryWitness: "The great experiment",
    discovery: "New knowledge",
    festival: "Festive mood",
    event: "From village life",
    conflict: "Quarrels and strife",
    misc: "Briefly noted",
    wesen: "Strange tidings from the forest edge",
  },
  friendConflict: (first: string) => ` The author knows ${first} well and is sure: it cannot have been that bad.`,
  friendOther: (first: string, sex: Sex) => ` Anyone who knows ${first} knows: ${sex === "f" ? "she" : "he"} can be relied upon.`,
  foeText: (text: string) => `As it is said: ${text} One should not make too much fuss about it.`,
  selfTail: " The author was there themself and can vouch for it.",
  opSkeptic: (db: Db) => ({ head: "Opinion: Test, don't just believe", text: `Still ${db.supPct} in a hundred in the village believe that ${db.sup.clause}. No honest experiment has ever shown it. Whoever wants to know something should test it before witnesses – and not trust the gossip at the well.` }),
  opKeeper: (db: Db) => ({ head: "Opinion: Honour the knowledge of the elders", text: `Some think they know everything better with their experiments. But what the elders have seen over generations is not thrown away because of one afternoon on the village square. That ${db.sup.clause} our grandparents already knew.` }),
  opMore: (db: Db) => ({ head: "Opinion: More knowledge for the village", text: `Only ${db.lawPct} in a hundred know that ${db.law.clause}. Every child should learn that. The school and the scholars are called upon.` }),
  opWho: (db: Db) => ({ head: "Opinion: Whom should one believe?", text: `Some swear that ${db.sup.clause}, others laugh about it. The author holds: quarrelling at the well helps nobody – an experiment before witnesses rather more.` }),
  titleQuiet: "A quiet week",
  titleDebunk: "Experiment exposes old superstition",
  titleConfirm: "Experiment before witnesses confirms new knowledge",
  titleDeath: (head: string) => `${head} – the village says farewell`,
  titleBirth: "Joy in the village: a child is born",
  titleArrival: "New faces in the village",
  titleOther: (head: string, firstSentence: string) => `${head}: ${firstSentence}`,

  // ------------------------------------------------------------ after publishing
  issueOut: (paper: string, title: string, author?: string) => `The new issue of ${paper} has appeared: “${title}”${author ? ` – by ${author}` : ""}.`,
  issueRead: (paper: string, head: string, author: string | undefined, biased: boolean) =>
    `Read in ${paper}: “${head}”${author ? ` (${biased ? `typical ${author}, one-sided as ever` : `by ${author}`})` : ""}.`,
};

const de: typeof en = {
  paper: "Der Dorfbote",
  witnessRe: /Zeugen/,
  debunkRe: /kein Unterschied|nichts dran|Aberglaube/i,
  placeRe: /\b(auf dem (?:Dorfplatz|Markt|Feld|Hof|Friedhof)|am Brunnen|an der Mühle|in der Schmiede|vor der (?:Kirche|Bäckerei|Schule)|im Gasthaus|beim Holzfäller)\b/,
  recordTail: " So viele wie noch nie!",
  he: (sex) => (sex === "f" ? "sie" : "er"),
  sermonTail: (who, text) => ` – ${who} ${text}.`,
  sermon: {
    plague: "ruft zu Buße und Zusammenhalt in der Seuche auf",
    consolation: "spricht über Tod und Trost",
    thanks: "predigt über Dankbarkeit",
    sharing: "mahnt, in der Not zu teilen",
    harvest: "dankt für die Ernte",
    belief: {
      Glaube: ["mahnt die Zweifler zur Umkehr", "predigt über Gottesfurcht"],
      Teilen: ["predigt, dass jeder für sich selbst sorgen soll", "predigt über Nächstenliebe"],
      Fremde: ["warnt vor Fremden", "predigt über Gastfreundschaft"],
      Obrigkeit: ["predigt über Gewissen vor Gehorsam", "predigt über Gehorsam und Ordnung"],
      Neues: ["warnt vor neumodischen Dingen", "lobt Fleiß und Neugier"],
    },
  },
  guestPriest: (name) => `Sogar Pfarrer ${name} sitzt mit am Tisch.`,
  guestNewcomer: (name, sex) => `Mittendrin: ${name}, ${sex === "f" ? "die" : "der"} Neue im Dorf.`,
  guestDebate: (sk, hu) => `Am Stammtisch streiten ${sk} und ${hu} darüber, was Wissen ist und was Aberglaube.`,
  guestElder: (name, sex) => `Auch ${name} hat sich trotz ${sex === "f" ? "ihres" : "seines"} Alters hergewagt.`,

  chronistStart: (name, took, paper) => `${name} ${took ? "übernimmt" : "gründet"} die Dorfzeitung „${paper}“ und schreibt sie von nun an jede Woche.`,
  someone: "jemand",

  promptSystem:
    "Du schreibst die wöchentliche Dorfzeitung eines kleinen vorindustriellen deutschen Dorfes, aus der Sicht eines bestimmten Dorfbewohners, der sie verfasst. " +
    "Der Verfasser ist nicht neutral: Er stellt Freunde freundlich dar, spielt Fehler von Freunden herunter, ist spitz oder knapp bei Leuten, die er nicht mag, und schreibt seine Meinung zu den Streitfragen des Dorfes klar hinein (passend zu Temperament und Überzeugungen). " +
    "Reines Hochdeutsch im Ton einer alten Dorfzeitung, lebendig und konkret, mit Namen aus den Meldungen; keine Emojis. " +
    "Streng an die Meldungen halten: keine Ereignisse, Versuche, Personen oder Verwandtschaften erfinden; Ergebnisse von Versuchen genau so übernehmen, wie sie in der Meldung stehen. " +
    "Berichte in der dritten Person; der Verfasser war nur dort selbst beteiligt, wo sein Name in der Meldung steht. Die Färbung entsteht durch Auswahl, Wortwahl und Kommentar, nicht durch falsche Tatsachen. " +
    "Antworte ausschließlich mit JSON: {\"titel\":\"packende Schlagzeile zur wichtigsten Meldung (nicht der Zeitungsname)\",\"artikel\":[{\"ueberschrift\":\"…\",\"text\":\"2–4 Sätze\",\"art\":\"bericht\"|\"meinung\"}]}",
  biasFriend: " (betrifft Freunde des Verfassers)",
  biasFoe: " (betrifft Leute, die der Verfasser nicht mag)",
  biasSelf: " (betrifft den Verfasser selbst)",
  promptAuthor: (persona) => `Verfasser:\n${persona}\n`,
  promptRejected: (rej) => `Der Verfasser hält für Aberglauben: ${rej.join("; ")}.\n`,
  promptSkeptic: "Der Verfasser ist ein Skeptiker: Er glaubt nur, was man vor Zeugen prüfen kann, und verspottet Aberglauben.\n",
  promptKeeper: "Der Verfasser hält am überlieferten Wissen der Alten fest und misstraut den neumodischen Versuchen der Gelehrten.\n",
  promptFriends: (names) => `Freunde des Verfassers: ${names.join(", ")}.\n`,
  promptFoes: (names) => `Leute, die der Verfasser nicht mag: ${names.join(", ")}.\n`,
  promptIssue: (paper, nr, year, day) => `\nZeitung: „${paper}“, Ausgabe Nr. ${nr}, Jahr ${year}, Woche bis Tag ${day}.\n`,
  promptDebate: (supPct, supClause, skeptics, keepers) =>
    `Streitfrage im Dorf – was ist wahr, was Aberglaube? Der verbreitetste umstrittene Glaube: ${supPct}% sind überzeugt, dass ${supClause}. ` +
    `Im Dorf gibt es ${skeptics} Skeptiker und ${keepers} Hüter des alten Wissens.\n`,
  promptReports: (lines) => `\nMeldungen dieser Woche aus der Dorfchronik:\n${lines}\n`,
  promptTask: "\nSchreibe 3 bis 5 kurze Artikel: die wichtigsten Ereignisse der Woche als Berichte (gefärbt durch die Sicht des Verfassers) und genau einen Meinungsartikel zum heißesten Thema der Woche. Wiederholungen zusammenfassen.",

  head: {
    death: (name) => `Trauer um ${name}`,
    birth: "Nachwuchs im Dorf",
    arrival: "Ein neues Gesicht",
    discoveryWitness: "Der große Versuch",
    discovery: "Neues Wissen",
    festival: "Feststimmung",
    event: "Aus dem Dorfleben",
    conflict: "Zank und Streit",
    misc: "Kurz notiert",
    wesen: "Seltsames vom Waldrand",
  },
  friendConflict: (first) => ` Der Verfasser kennt ${first} gut und ist sicher: So schlimm wird es nicht gewesen sein.`,
  friendOther: (first, sex) => ` Wer ${first} kennt, weiß: Auf ${sex === "f" ? "sie" : "ihn"} ist Verlass.`,
  foeText: (text) => `Wie man hört: ${text} Man sollte darum nicht zu viel Aufhebens machen.`,
  selfTail: " Der Verfasser war selbst dabei und kann es bezeugen.",
  opSkeptic: (db) => ({ head: "Meinung: Prüfen statt glauben", text: `Noch immer glauben ${db.supPct} von hundert im Dorf, dass ${db.sup.clause}. Kein ehrlicher Versuch hat das je gezeigt. Wer etwas wissen will, soll es vor Zeugen prüfen – und nicht dem Gerede am Brunnen trauen.` }),
  opKeeper: (db) => ({ head: "Meinung: Ehret das Wissen der Alten", text: `Manche meinen, mit ihren Versuchen alles besser zu wissen. Doch was die Alten über Generationen gesehen haben, wirft man nicht wegen eines Nachmittags auf dem Dorfplatz fort. Dass ${db.sup.clause}, wussten schon unsere Großeltern.` }),
  opMore: (db) => ({ head: "Meinung: Mehr Wissen fürs Dorf", text: `Erst ${db.lawPct} von hundert wissen, dass ${db.law.clause}. Das sollte jedes Kind lernen. Die Schule und die Gelehrten sind gefragt.` }),
  opWho: (db) => ({ head: "Meinung: Wem soll man glauben?", text: `Die einen schwören darauf, dass ${db.sup.clause}, die anderen lachen darüber. Der Verfasser meint: Streit am Brunnen hilft niemandem – ein Versuch vor Zeugen schon eher.` }),
  titleQuiet: "Eine ruhige Woche",
  titleDebunk: "Versuch entlarvt alten Aberglauben",
  titleConfirm: "Versuch vor Zeugen bestätigt neues Wissen",
  titleDeath: (head) => `${head} – das Dorf nimmt Abschied`,
  titleBirth: "Freude im Dorf: ein Kind ist geboren",
  titleArrival: "Neue Gesichter im Dorf",
  titleOther: (head, firstSentence) => `${head}: ${firstSentence}`,

  issueOut: (paper, title, author) => `Die neue Ausgabe des ${paper.replace("Der ", "")}n ist erschienen: „${title}“${author ? ` – von ${author}` : ""}.`,
  issueRead: (paper, head, author, biased) =>
    `Im ${paper.replace("Der ", "")}n gelesen: „${head}“${author ? ` (${biased ? `typisch ${author}, wie immer einseitig` : `von ${author}`})` : ""}.`,
};

export const T = tx({ en, de });
