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

const pl: typeof en = {
  paper: "Posłaniec Wiejski",
  witnessRe: /świadk/i,
  debunkRe: /żadnej różnicy|nic w tym nie ma|przesąd/i,
  placeRe: /\b(na (?:placu wiejskim|polu|podwórzu|cmentarzu)|przy (?:studni|młynie)|w kuźni|przed (?:kościołem|piekarnią|szkołą)|w karczmie|u drwala)/i,
  recordTail: " Tak wielu jak nigdy dotąd!",
  he: (sex) => (sex === "f" ? "ona" : "on"),
  sermonTail: (who, text) => ` – ${who} ${text}.`,
  sermon: {
    plague: "wzywa do pokuty i wspólnoty w czasie zarazy",
    consolation: "mówi o śmierci i pocieszeniu",
    thanks: "naucza o wdzięczności",
    sharing: "nawołuje do dzielenia się w potrzebie",
    harvest: "dziękuje za żniwa",
    belief: {
      Glaube: ["upomina wątpiących, by się nawrócili", "naucza o bojaźni Bożej"],
      Teilen: ["naucza, że każdy ma dbać o siebie", "naucza o miłosierdziu"],
      Fremde: ["przestrzega przed obcymi", "naucza o gościnności"],
      Obrigkeit: ["naucza, że sumienie jest ważniejsze od posłuszeństwa", "naucza o posłuszeństwie i porządku"],
      Neues: ["przestrzega przed nowinkami", "chwali pilność i ciekawość"],
    },
  },
  guestPriest: (name) => `Nawet ksiądz ${name} siedzi przy stole.`,
  guestNewcomer: (name, sex) => `Pośrodku siedzi ${name}, ${sex === "f" ? "nowa" : "nowy"} we wsi.`,
  guestDebate: (sk, hu) => `Przy stoliku stałych bywalców ${sk} i ${hu} spierają się o to, co jest wiedzą, a co przesądem.`,
  guestElder: (name, sex) => `Również ${name} się odważ${sex === "f" ? "yła" : "ył"} wyjść, mimo podeszłego wieku.`,

  chronistStart: (name, took, paper) => `${name} ${took ? "przejmuje" : "zakłada"} gazetę wiejską „${paper}” i będzie ją od tej pory pisać co tydzień.`,
  someone: "ktoś",

  promptSystem:
    "Piszesz cotygodniową gazetę wiejską małej, przedprzemysłowej wioski średniowiecznej, z punktu widzenia jednego konkretnego mieszkańca, który jest jej autorem. " +
    "Autor nie jest bezstronny: przedstawia przyjaciół łaskawie, bagatelizuje ich winy, bywa ostry lub zwięzły wobec osób, których nie lubi, i wyraźnie wpisuje swoje zdanie w sporne kwestie wsi (zgodnie z temperamentem i przekonaniami). " +
    "Prosty język w tonie starej gazety wiejskiej, żywy i konkretny, z nazwiskami z meldunków; bez emotikonów i współczesnego slangu. " +
    "Trzymaj się ściśle meldunków: nie wymyślaj zdarzeń, doświadczeń, osób ani pokrewieństw; wyniki doświadczeń przejmuj dokładnie tak, jak stoją w meldunku. " +
    "Pisz w trzeciej osobie; autor sam uczestniczył tylko tam, gdzie jego imię występuje w meldunku. Zabarwienie bierze się z wyboru, doboru słów i komentarza, nie z fałszywych faktów. " +
    "Odpowiadaj tylko JSON, po polsku, zachowując dokładnie te klucze: {\"titel\":\"chwytliwy nagłówek o najważniejszym meldunku (nie nazwa gazety)\",\"artikel\":[{\"ueberschrift\":\"…\",\"text\":\"2–4 zdania\",\"art\":\"bericht\"|\"meinung\"}]} (\"bericht\" = relacja, \"meinung\" = artykuł opinii)",
  biasFriend: " (dotyczy przyjaciół autora)",
  biasFoe: " (dotyczy osób, których autor nie lubi)",
  biasSelf: " (dotyczy samego autora)",
  promptAuthor: (persona) => `Autor:\n${persona}\n`,
  promptRejected: (rej) => `Autor uważa to za przesąd: ${rej.join("; ")}.\n`,
  promptSkeptic: "Autor jest sceptykiem: wierzy tylko w to, co można sprawdzić przed świadkami, i wyśmiewa przesądy.\n",
  promptKeeper: "Autor trzyma się przekazanej wiedzy dawnych ludzi i nie ufa nowomodnym doświadczeniom uczonych.\n",
  promptFriends: (names) => `Przyjaciele autora: ${names.join(", ")}.\n`,
  promptFoes: (names) => `Osoby, których autor nie lubi: ${names.join(", ")}.\n`,
  promptIssue: (paper, nr, year, day) => `\nGazeta: „${paper}”, numer ${nr}, rok ${year}, tydzień do dnia ${day}.\n`,
  promptDebate: (supPct, supClause, skeptics, keepers) =>
    `Spór we wsi – co jest prawdą, a co przesądem? Najbardziej rozpowszechniony sporny pogląd: ${supPct}% jest przekonanych, że ${supClause}. ` +
    `Sceptycy we wsi: ${skeptics}, strażnicy dawnej wiedzy: ${keepers}.\n`,
  promptReports: (lines) => `\nMeldunki z tego tygodnia z kroniki wsi:\n${lines}\n`,
  promptTask: "\nNapisz 3 do 5 krótkich artykułów: najważniejsze wydarzenia tygodnia jako relacje (zabarwione punktem widzenia autora) i dokładnie jeden artykuł opinii o najgorętszym temacie tygodnia. Połącz powtórzenia. Pisz wszystko po polsku.",

  head: {
    death: (name) => `Żałoba: ${name}`,
    birth: "Nowe życie we wsi",
    arrival: "Nowa twarz",
    discoveryWitness: "Wielki eksperyment",
    discovery: "Nowa wiedza",
    festival: "Świąteczny nastrój",
    event: "Z życia wsi",
    conflict: "Kłótnie i waśnie",
    misc: "Krótko odnotowane",
    wesen: "Dziwne wieści z skraju lasu",
  },
  friendConflict: (first) => ` Autor zna ${first} dobrze i jest pewien: nie mogło być aż tak źle.`,
  friendOther: (first, sex) => ` Kto zna ${first}, wie: na ${sex === "f" ? "nią" : "niego"} można polegać.`,
  foeText: (text) => `Jak się mówi: ${text} Nie należy robić z tego wielkiej sprawy.`,
  selfTail: " Autor sam tam był i może to poświadczyć.",
  opSkeptic: (db) => ({ head: "Opinia: Sprawdzać, a nie wierzyć", text: `Wciąż ${db.supPct} na sto mieszkańców wierzy, że ${db.sup.clause}. Żaden uczciwy eksperyment tego nie wykazał. Kto chce coś wiedzieć, niech sprawdzi to przed świadkami – a nie ufa plotkom przy studni.` }),
  opKeeper: (db) => ({ head: "Opinia: Szanować wiedzę starszych", text: `Niektórzy sądzą, że dzięki swoim doświadczeniom wiedzą wszystko lepiej. Ale tego, co starsi widzieli przez pokolenia, nie wyrzuca się przez jedno popołudnie na placu. Że ${db.sup.clause}, wiedzieli już nasi dziadowie.` }),
  opMore: (db) => ({ head: "Opinia: Więcej wiedzy dla wsi", text: `Dopiero ${db.lawPct} na sto wie, że ${db.law.clause}. Każde dziecko powinno się tego uczyć. Wzywa się szkołę i uczonych.` }),
  opWho: (db) => ({ head: "Opinia: Komu wierzyć?", text: `Jedni przysięgają, że ${db.sup.clause}, inni się z tego śmieją. Autor uważa: kłótnie przy studni nikomu nie pomagają – eksperyment przed świadkami już bardziej.` }),
  titleQuiet: "Spokojny tydzień",
  titleDebunk: "Eksperyment obnaża stary przesąd",
  titleConfirm: "Eksperyment przed świadkami potwierdza nową wiedzę",
  titleDeath: (head) => `${head} – wieś żegna się`,
  titleBirth: "Radość we wsi: urodziło się dziecko",
  titleArrival: "Nowe twarze we wsi",
  titleOther: (head, firstSentence) => `${head}: ${firstSentence}`,

  issueOut: (paper, title, author) => `Ukazał się nowy numer „${paper}”: „${title}”${author ? ` – autorstwa ${author}` : ""}.`,
  issueRead: (paper, head, author, biased) =>
    `Przeczytano w „${paper}”: „${head}”${author ? ` (${biased ? `typowo ${author}, jak zawsze jednostronnie` : `autorstwa ${author}`})` : ""}.`,
};

export const T = tx({ en, de, pl });
