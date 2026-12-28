import { tx } from "../../shared/i18n.ts";

// Prompts and texts of the AI layer (ai/brain.ts): decision questions for the decision model (JEV)
// and the dialogue prompt for the chat LLM. Machine-readable parts stay German on purpose
// (JSON keys "zeilen"/"wer"/"text"/"ausgang", outcome ids "einigung"/"streit"/"trost"/"neutral").

type Sex = "f" | "m";
type TopicId =
  | "greeting" | "weather" | "work" | "food" | "faith" | "gossip" | "discovery"
  | "grief" | "feelings" | "stranger" | "festival" | "purse" | "fear" | "habit";

const en = {
  topics: {
    greeting: "greeting, small talk", weather: "the weather", work: "work", food: "food and the stores",
    faith: "faith and the church", gossip: "a piece of news from the village", discovery: "a discovery", grief: "a death, mourning",
    feelings: "how one is feeling just now", stranger: "the stranger in the village", festival: "the village festival", purse: "a purse that was found (delicate!)",
    fear: "the plague, fear", habit: "a habit or routine of someone in the village",
  } as Record<TopicId, string>,
  /** concrete village issues per belief, so small talk turns into real opinions */
  issues: {
    Glaube: ["whether one may work the fields on a Sunday when rain threatens", "whether the priest preaches too sternly", "whether misfortune is a punishment from God", "whether one should pray for a good harvest or rather manure the fields"],
    Teilen: ["whether to hoard grain for bad times or give to the poorer folk", "whether the baker charges too much for bread", "whether the village should work the widow's field", "who may draw water first at the well"],
    Fremde: ["whether newcomers can be trusted", "whether strangers should lodge at the inn", "whether a travelling pedlar is welcome in the village", "whether the newcomers may keep their own customs"],
    Neues: ["whether to try a new crop rotation", "whether all children must learn to read", "whether herbs from the forest edge can be trusted", "whether the old mill should be renewed"],
    Obrigkeit: ["whether the lord of the manor may raise the dues", "who decides over the common pasture", "whether one must obey the council of elders", "whether the schoolmaster may punish the children"],
  } as Record<string, string[]>,
  outcomeHow: {
    streit: "It turns into a real quarrel: backtalk, accusations, pointed remarks, growing anger; in the end at least one leaves annoyed or offended.",
    einigung: "They come together: first differing views or doubts, then understanding; in the end they agree or arrange something concrete.",
    trost: "One is suffering, the other comforts them warmly and concretely; the sad one takes some heart in the end.",
    neutral: "A lively chat with opinions, teasing or news, without any great outcome.",
  } as Record<"einigung" | "streit" | "trost" | "neutral", string>,

  // --- decision questions
  thinkNext: "wonders what to do next …",
  thinkVisit: (_sex: Sex) => "wonders whom to visit …",
  leisureQ: (name: string, sex: Sex) => `${name} has some free time right now. What is ${sex === "f" ? "she" : "he"} most likely to do now, given temperament, needs, mood and time of day?`,
  visitQ: (name: string, sex: Sex) => `${name} wants to visit someone. Who is ${sex === "f" ? "she" : "he"} most drawn to?`,
  faithThink: "wrestles with their conscience …",
  faithChurch: "Go to church and seek the priest's counsel",
  faithTavern: "Go to the inn and take one's mind off it",
  faithHome: "Go home alone and brood",
  faithFriend: (name: string) => `Confide in ${name}`,
  faithQ: (name: string, sex: Sex) => `${name} is troubled by conscience and uneasy inside. Where does ${sex === "f" ? "she" : "he"} seek support?`,
  purseThink: "holds the purse in hand, hesitating …",
  purseSituation: (name: string, owner: string, amount: number, counselled: boolean) =>
    `\nSituation: ${name} has found ${owner}'s purse with ${amount} coins. Nobody saw it.` + (counselled ? " Has already sought counsel about it." : ""),
  purseQ: (name: string, owner: string) => `Does ${name} give the purse back to ${owner}?`,
  purseYes: "gives it back",
  purseNo: "keeps it",
  shareSituation: (other: string, hunger: string, name: string, coins: number) =>
    `\nSituation: Food is scarce in the village. ${other} is going hungry (hunger ${hunger}). ${name} has ${coins} coins.`,
  shareQ: (name: string, other: string) => `Does ${name} share some of the little there is with ${other}?`,
  shareYes: "shares",
  shareNo: "keeps everything for themselves",
  shareNot: (other: string, otherSex: Sex) => `I gave ${other} nothing, although ${otherSex === "f" ? "she" : "he"} is going hungry.`,
  strangerSituation: (stranger: string) => `\nSituation: ${stranger} has arrived in the village as a stranger and is looking for work, lodging and company.`,
  strangerQ: (name: string, stranger: string) => `Does ${name} help ${stranger} (food, advice, a kind word)?`,
  strangerYes: "helps",
  strangerNo: "keeps away",
  maskQ: (name: string, sex: Sex, emotion: string) => `Does ${name} hide ${sex === "f" ? "her" : "his"} true feelings (${emotion}) from the others and put on a calm face?`,
  maskYes: "hides the feelings",
  maskNo: "openly shows how things are",
  believeSaid: (speaker: string, anlass: string, text: string) => `\n${speaker} says: “${anlass} That is why I believe: ${text}”`,
  believeQ: (listener: string, speaker: string) => `Does ${listener} believe what ${speaker} is saying?`,
  believeYes: "believes it / wants to try it",
  believeNo: "thinks it nonsense",
  persuadePartner: (name: string, belief: string, pole: string, v: string) => `\nConversation partner: ${name}, stance on ${belief}: ${pole} (${v}).`,
  persuadeQ: (listener: string, speaker: string, belief: string) => `How far can ${speaker} change ${listener}'s mind on the topic of ${belief}?`,
  persuadeScale: ["not at all", "hardly", "somewhat", "markedly", "strongly"] as string[],

  // --- dialogue prompt
  dialogueSystem: "You write lively, short everyday dialogues for a village simulation (an English-speaking village in the Middle Ages, pre-industrial). " +
    "The people have opinions and voice them: with feeling, concrete details from the village (names, places, events), rhetorical questions, teasing, sometimes gruff. No polite chit-chat without substance. " +
    "Everyone has known each other for years: nobody introduces themselves or says their own name. " +
    "Plain, natural English with a slightly old-fashioned, rustic flavour, but no thee/thou, no dialect spellings, no modern slang or modern expressions, no emojis, no stage directions. Each line is one, at most two short sentences, at most 100 characters. " +
    "The characters speak according to temperament, beliefs, relationship and mood. Someone who hides a feeling (\"but shows …\") hardly lets it show. " +
    "After the greeting the talk is mainly about the given topic. If the beliefs on the topic are far apart or the two dislike each other, there is contradiction up to a quarrel; " +
    "if someone is grieving, they are comforted; if they are close, they agree. Not every conversation ends harmoniously. " +
    "Keep strictly to the speaker order: \"wer\" is always the person who says the line. The speaker addresses the other by their first name (never their own) and speaks from their own point of view (\"I\" = the speaker). " +
    "Answer only with JSON: {\"zeilen\":[{\"wer\":\"A\"|\"B\",\"text\":\"…\"}],\"ausgang\":\"einigung\"|\"streit\"|\"trost\"|\"neutral\"} " +
    "(einigung = agreement, streit = quarrel, trost = comfort, neutral = neither). Write the \"text\" values in English.",
  people: (a: string, pa: string, b: string, pb: string) => `Person A = ${a}:\n${pa}\n\nPerson B = ${b}:\n${pb}`,
  topic: (t: string) => `\n\nTopic: ${t}`,
  issue: (issue: string, stanceA: string, stanceB: string) => `\nConcrete point of dispute: ${issue}\nStance A: ${stanceA}\nStance B: ${stanceB}`,
  news: (text: string) => `\nNews that A tells: ${text}`,
  idea: (idea: string) => `\nA tells of an observation/hunch of their own and wants to convince B of it: ${idea}\nAgreement (einigung) here means: B is persuaded or wants to try it out themselves; quarrel (streit): B thinks it nonsense or superstition.`,
  third: (t: string) => `\nIt is about: ${t}`,
  recent: (list: string) => `\nWhat happened in the village lately (may be mentioned):\n${list}`,
  outcome: (planned: string, how: string) => `\n\nPrescribed outcome: ${planned}. ${how}`,
  task: (n: number, a: string, b: string) => `\nWrite ${n} lines, A (${a}) begins, then B (${b}), strictly alternating. Mostly no greeting and straight to the point; if any, a brief greeting that fits the time of day and relationship (not always “Good morning”).`,
  /** a leading "Name:" in a model line (speaker label) is stripped */
  speakerPrefix: /^[A-Z][\w'-]*(?: [A-Z][\w'-]*)?:\s*/,
};

const de: typeof en = {
  topics: {
    greeting: "Begrüßung, Smalltalk", weather: "das Wetter", work: "die Arbeit", food: "das Essen und die Vorräte",
    faith: "Glaube und Kirche", gossip: "eine Neuigkeit aus dem Dorf", discovery: "eine Entdeckung", grief: "einen Todesfall, Trauer",
    feelings: "wie es einem gerade geht", stranger: "den Fremden im Dorf", festival: "das Dorffest", purse: "eine gefundene Geldbörse (heikel!)",
    fear: "die Seuche, Angst", habit: "eine Gewohnheit von jemandem im Dorf",
  },
  issues: {
    Glaube: ["ob man am Sonntag aufs Feld darf, wenn Regen droht", "ob der Pfarrer zu streng predigt", "ob Unglück eine Strafe Gottes ist", "ob man für eine gute Ernte beten oder lieber düngen soll"],
    Teilen: ["ob man Korn für schlechte Zeiten hortet oder den Ärmeren gibt", "ob der Bäcker zu viel fürs Brot verlangt", "ob das Dorf der Witwe das Feld bestellen soll", "wer beim Brunnen zuerst Wasser holen darf"],
    Fremde: ["ob man Zugezogenen trauen kann", "ob Fremde im Gasthaus übernachten sollen", "ob ein fahrender Händler im Dorf willkommen ist", "ob die Neuen ihre eigenen Sitten behalten dürfen"],
    Neues: ["ob man eine neue Fruchtfolge ausprobieren soll", "ob alle Kinder lesen lernen müssen", "ob man Kräutern vom Waldrand trauen kann", "ob die alte Mühle erneuert werden sollte"],
    Obrigkeit: ["ob der Grundherr die Abgaben erhöhen darf", "wer über die Gemeindeweide bestimmt", "ob man dem Ältestenrat gehorchen muss", "ob der Lehrer die Kinder strafen darf"],
  },
  outcomeHow: {
    streit: "Es wird ein echter Streit: Widerworte, Vorwürfe, spitze Bemerkungen, wachsender Ärger; am Ende geht mindestens einer verärgert oder beleidigt.",
    einigung: "Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes.",
    trost: "Einer leidet, der andere tröstet warmherzig und konkret; der Traurige fasst am Ende etwas Mut.",
    neutral: "Ein lebhafter Plausch mit Meinung, Neckerei oder Neuigkeiten, ohne großen Ausgang.",
  },

  thinkNext: "überlegt, was als Nächstes …",
  thinkVisit: (sex) => "überlegt, wen sie besuchen soll …".replace("sie", sex === "f" ? "sie" : "er"),
  leisureQ: (name, sex) => `${name} hat gerade freie Zeit. Was tut ${sex === "f" ? "sie" : "er"} jetzt am ehesten, passend zu Temperament, Bedürfnissen, Stimmung und Tageszeit?`,
  visitQ: (name, sex) => `${name} möchte jemanden besuchen. Zu wem zieht es ${sex === "f" ? "sie" : "ihn"} am ehesten?`,
  faithThink: "ringt mit sich …",
  faithChurch: "In die Kirche gehen und beim Pfarrer Rat suchen",
  faithTavern: "Ins Gasthaus gehen und sich ablenken",
  faithHome: "Allein nach Hause gehen und grübeln",
  faithFriend: (name) => `Sich ${name} anvertrauen`,
  faithQ: (name, sex) => `${name} plagt das Gewissen und ist innerlich unruhig. Wo sucht ${sex === "f" ? "sie" : "er"} Halt?`,
  purseThink: "hält die Geldbörse in der Hand und zögert …",
  purseSituation: (name, owner, amount, counselled) =>
    `\nLage: ${name} hat die Geldbörse von ${owner} mit ${amount} Talern gefunden. Niemand hat es gesehen.` + (counselled ? " Hat sich deswegen schon Rat geholt." : ""),
  purseQ: (name, owner) => `Gibt ${name} die Geldbörse ${owner} zurück?`,
  purseYes: "gibt sie zurück",
  purseNo: "behält sie",
  shareSituation: (other, hunger, name, coins) =>
    `\nLage: Das Essen im Dorf ist knapp. ${other} hungert (Hunger ${hunger}). ${name} hat ${coins} Taler.`,
  shareQ: (name, other) => `Teilt ${name} von dem Wenigen mit ${other}?`,
  shareYes: "teilt",
  shareNo: "behält alles für sich",
  shareNot: (other, otherSex) => `Habe ${other} nichts abgegeben, obwohl ${otherSex === "f" ? "sie" : "er"} hungert.`,
  strangerSituation: (stranger) => `\nLage: ${stranger} ist fremd im Dorf angekommen und sucht Arbeit, Unterkunft und Anschluss.`,
  strangerQ: (name, stranger) => `Hilft ${name} ${stranger} (Essen, Rat, ein gutes Wort)?`,
  strangerYes: "hilft",
  strangerNo: "hält sich fern",
  maskQ: (name, sex, emotion) => `Verbirgt ${name} ${sex === "f" ? "ihre" : "seine"} wahren Gefühle (${emotion}) vor den anderen und gibt sich gelassen?`,
  maskYes: "verbirgt die Gefühle",
  maskNo: "zeigt offen, wie es ist",
  believeSaid: (speaker, anlass, text) => `\n${speaker} erzählt: „${anlass} Deshalb glaube ich: ${text}“`,
  believeQ: (listener, speaker) => `Glaubt ${listener} das, was ${speaker} erzählt?`,
  believeYes: "glaubt es / will es ausprobieren",
  believeNo: "hält es für Unsinn",
  persuadePartner: (name, belief, pole, v) => `\nGesprächspartner: ${name}, Haltung zu ${belief}: ${pole} (${v}).`,
  persuadeQ: (listener, speaker, belief) => `Wie sehr lässt sich ${listener} von ${speaker} beim Thema ${belief} umstimmen?`,
  persuadeScale: ["gar nicht", "kaum", "etwas", "deutlich", "stark"],

  dialogueSystem: "Du schreibst lebendige, kurze Alltagsdialoge für eine Dorfsimulation (deutsches Dorf, vorindustriell). " +
    "Die Leute haben Meinungen und sagen sie: mit Gefühl, konkreten Details aus dem Dorf (Namen, Orte, Ereignisse), rhetorischen Fragen, Neckereien, auch mal schroff. Kein höfliches Geplänkel ohne Inhalt. " +
    "Alle kennen sich seit Jahren aus dem Dorf: niemand stellt sich vor oder nennt den eigenen Namen. " +
    "Reines Hochdeutsch, kein Dialekt (also nicht \"nit\", \"Leut\", \"Servus\"), keine Emojis, keine Regieanweisungen. Jede Zeile ein, höchstens zwei kurze Sätze, höchstens 100 Zeichen. " +
    "Die Figuren sprechen gemäß Temperament, Überzeugungen, Beziehung und Stimmung. Wer ein Gefühl verbirgt (\"zeigt sich aber …\"), lässt es sich kaum anmerken. " +
    "Nach der Begrüßung geht es hauptsächlich um das vorgegebene Thema. Liegen die Überzeugungen zum Thema weit auseinander oder mögen sich die beiden nicht, gibt es Widerspruch bis Streit; " +
    "trauert jemand, wird getröstet; liegen sie nah beieinander, sind sie sich einig. Nicht jedes Gespräch endet harmonisch. " +
    "Sprecherwechsel streng einhalten: \"wer\" ist immer die Person, die die Zeile sagt. Wer spricht, redet den anderen mit dessen Vornamen an (nie mit dem eigenen) und spricht aus der eigenen Sicht (\"ich\" = Sprecher). " +
    "Antworte ausschließlich mit JSON: {\"zeilen\":[{\"wer\":\"A\"|\"B\",\"text\":\"…\"}],\"ausgang\":\"einigung\"|\"streit\"|\"trost\"|\"neutral\"}",
  people: (a, pa, b, pb) => `Person A = ${a}:\n${pa}\n\nPerson B = ${b}:\n${pb}`,
  topic: (t) => `\n\nThema: ${t}`,
  issue: (issue, stanceA, stanceB) => `\nKonkrete Streitfrage: ${issue}\nHaltung A: ${stanceA}\nHaltung B: ${stanceB}`,
  news: (text) => `\nNeuigkeit, die A erzählt: ${text}`,
  idea: (idea) => `\nA erzählt von einer eigenen Beobachtung/Vermutung und will B davon überzeugen: ${idea}\nEinigung heißt hier: B lässt sich überzeugen oder will es selbst ausprobieren; Streit: B hält es für Unsinn oder Aberglauben.`,
  third: (t) => `\nEs geht um: ${t}`,
  recent: (list) => `\nWas zuletzt im Dorf geschah (darf erwähnt werden):\n${list}`,
  outcome: (planned, how) => `\n\nVorgegebener Ausgang: ${planned}. ${how}`,
  task: (n, a, b) => `\nSchreibe ${n} Zeilen, A (${a}) beginnt, dann B (${b}), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).`,
  speakerPrefix: /^[A-ZÄÖÜ][\wäöüß]*(?: [A-ZÄÖÜ][\wäöüß]*)?:\s*/,
};

const talary = (n: number) => (n === 1 ? "talar" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "talary" : "talarów");

const pl: typeof en = {
  topics: {
    greeting: "powitanie, luźna rozmowa", weather: "pogoda", work: "praca", food: "jedzenie i zapasy",
    faith: "wiara i kościół", gossip: "nowina ze wsi", discovery: "odkrycie", grief: "śmierć, żałoba",
    feelings: "jak się teraz czujemy", stranger: "obcy we wsi", festival: "wiejskie święto", purse: "znaleziony mieszek (delikatna sprawa!)",
    fear: "zaraza, strach", habit: "nawyk kogoś ze wsi",
  } as Record<TopicId, string>,
  issues: {
    Glaube: ["czy wolno pracować w polu w niedzielę, gdy grozi deszcz", "czy proboszcz kazania prawi zbyt surowo", "czy nieszczęście to kara Boża", "czy modlić się o dobre żniwa, czy raczej użyźnić pole"],
    Teilen: ["czy trzymać zboże na złe czasy, czy oddać biedniejszym", "czy piekarz nie drogo sprzedaje chleb", "czy wieś ma uprawiać pole wdowy", "kto ma pierwszy nabrać wody przy studni"],
    Fremde: ["czy można ufać przybyszom", "czy obcy powinni nocować w karczmie", "czy wędrowny kramarz jest we wsi mile widziany", "czy nowi mogą zachować swoje obyczaje"],
    Neues: ["czy wypróbować nowy płodozmian", "czy wszystkie dzieci mają się uczyć czytać", "czy ziołom z leśnej miedzy można ufać", "czy stary młyn warto odnowić"],
    Obrigkeit: ["czy pan dworu może podnieść daniny", "kto decyduje o wspólnym pastwisku", "czy trzeba słuchać rady starszych", "czy nauczyciel może karać dzieci"],
  } as Record<string, string[]>,
  outcomeHow: {
    streit: "Dochodzi do prawdziwej kłótni: odpowiedzi, oskarżenia, złośliwe uwagi, rosnący gniew; na koniec przynajmniej jedno odchodzi zirytowane albo urażone.",
    einigung: "Dochodzą do porozumienia: najpierw różne poglądy lub wątpliwości, potem zrozumienie; na koniec są zgodni albo ustalają coś konkretnego.",
    trost: "Jedno cierpi, drugie pociesza serdecznie i konkretnie; smutny na koniec nabiera otuchy.",
    neutral: "Ożywiona pogawędka z opiniami, przekomarzaniem lub nowinami, bez większego finału.",
  } as Record<"einigung" | "streit" | "trost" | "neutral", string>,

  thinkNext: "zastanawia się, co robić dalej …",
  thinkVisit: (_sex) => "zastanawia się, kogo odwiedzić …",
  leisureQ: (name, sex) => `${name} ma teraz wolny czas. Co ${sex === "f" ? "ona" : "on"} najchętniej zrobi, zważywszy na temperament, potrzeby, nastrój i porę dnia?`,
  visitQ: (name, sex) => `${name} chce kogoś odwiedzić. Do kogo ${sex === "f" ? "ją" : "go"} najbardziej ciągnie?`,
  faithThink: "zmaga się z sumieniem …",
  faithChurch: "Pójść do kościoła i poradzić się pastora",
  faithTavern: "Pójść do karczmy i zapomnieć o zmartwieniu",
  faithHome: "Wrócić samemu do domu i rozmyślać",
  faithFriend: (name) => `Zwierzyć się: ${name}`,
  faithQ: (name, sex) => `${name} dręczy sumienie i jest niespokojny w środku. Gdzie ${sex === "f" ? "ona" : "on"} szuka oparcia?`,
  purseThink: "trzyma mieszek w dłoni, wahając się …",
  purseSituation: (name, owner, amount, counselled) =>
    `\nSytuacja: u ${name} jest mieszek ${owner} z ${amount} ${talary(amount)}. Nikt tego nie widział.` + (counselled ? " W tej sprawie już się poradzono." : ""),
  purseQ: (name, owner) => `Czy ${name} odda mieszek właścicielowi (${owner})?`,
  purseYes: "oddaje go",
  purseNo: "zatrzymuje go",
  shareSituation: (other, hunger, name, coins) =>
    `\nSytuacja: Jedzenia we wsi brakuje. ${other} głoduje (głód: ${hunger}). ${name} ma ${coins} ${talary(coins)}.`,
  shareQ: (name, other) => `Czy ${name} podzieli się z ${other} tym niewielkim zapasem?`,
  shareYes: "dzieli się",
  shareNo: "zatrzymuje wszystko dla siebie",
  shareNot: (other, otherSex) => `Nie dano ${other} ani kęsa, choć ${otherSex === "f" ? "ona" : "on"} głoduje.`,
  strangerSituation: (stranger) => `\nSytuacja: ${stranger} przyszedł do wsi jako obcy i szuka pracy, dachu nad głową i towarzystwa.`,
  strangerQ: (name, stranger) => `Czy ${name} pomoże ${stranger} (jedzeniem, radą, dobrym słowem)?`,
  strangerYes: "pomaga",
  strangerNo: "trzyma się z dala",
  maskQ: (name, sex, emotion) => `Czy ${name} ukrywa przed innymi, jak ${sex === "f" ? "ona" : "on"} naprawdę się czuje (${emotion}), i przybiera spokojną minę?`,
  maskYes: "ukrywa uczucia",
  maskNo: "otwarcie pokazuje, jak jest",
  believeSaid: (speaker, anlass, text) => `\n${speaker} mówi: „${anlass} Dlatego wierzę: ${text}”`,
  believeQ: (listener, speaker) => `Czy ${listener} wierzy temu, co mówi ${speaker}?`,
  believeYes: "wierzy / chce spróbować",
  believeNo: "uważa to za bzdurę",
  persuadePartner: (name, belief, pole, v) => `\nRozmówca: ${name}, stanowisko wobec: ${belief}: ${pole} (${v}).`,
  persuadeQ: (listener, speaker, belief) => `Jak bardzo ${speaker} może przekonać ${listener} w sprawie: ${belief}?`,
  persuadeScale: ["wcale", "ledwo", "trochę", "wyraźnie", "mocno"] as string[],

  dialogueSystem: "Piszesz żywe, krótkie codzienne dialogi do symulacji wiejskiej (polska wieś w średniowieczu, przedindustrialna). " +
    "Ludzie mają opinie i wyrażają je: z emocją, konkretnymi szczegółami ze wsi (imiona, miejsca, wydarzenia), pytaniami retorycznymi, przekomarzaniem, czasem szorstko. Żadnej grzecznej paplaniny bez treści. " +
    "Wszyscy znają się od lat: nikt się nie przedstawia ani nie mówi własnym imieniem. " +
    "Zwykły, naturalny język polski, lekko staroświecki, wiejski, bez gwary, bez współczesnego slangu i współczesnych zwrotów, bez emotikonów, bez didaskaliów. Każda linia to jedno, najwyżej dwa krótkie zdania, najwyżej 100 znaków. " +
    "Postacie mówią zgodnie z temperamentem, przekonaniami, relacją i nastrojem. Kto ukrywa uczucie („ale pokazuje …”), ledwo pozwala je poznać. " +
    "Po powitaniu rozmowa dotyczy głównie zadanego tematu. Jeśli przekonania w tym temacie są dalekie od siebie albo obaj się nie lubią, dochodzi do sprzeciwu aż po kłótnię; " +
    "jeśli ktoś opłakuje zmarłego, zostaje pocieszony; jeśli są sobie bliscy, zgadzają się. Nie każda rozmowa kończy się zgodnie. " +
    "Ściśle pilnuj kolejności mówiących: \"wer\" to zawsze osoba, która mówi daną linię. Mówiący zwraca się do drugiego po imieniu (nigdy po własnym) i mówi z własnego punktu widzenia (\"ja\" = mówiący). " +
    "Odpowiedz wyłącznie JSON-em: {\"zeilen\":[{\"wer\":\"A\"|\"B\",\"text\":\"…\"}],\"ausgang\":\"einigung\"|\"streit\"|\"trost\"|\"neutral\"}",
  people: (a, pa, b, pb) => `Osoba A = ${a}:\n${pa}\n\nOsoba B = ${b}:\n${pb}`,
  topic: (t) => `\n\nTemat: ${t}`,
  issue: (issue, stanceA, stanceB) => `\nKonkretny spór: ${issue}\nStanowisko A: ${stanceA}\nStanowisko B: ${stanceB}`,
  news: (text) => `\nNowina, którą opowiada A: ${text}`,
  idea: (idea) => `\nA opowiada o własnej obserwacji/przeczuciu i chce przekonać B: ${idea}\nZgoda (einigung) oznacza tu: B daje się przekonać albo chce spróbować sam; sprzeciw (streit): B uważa to za bzdurę lub przesąd.`,
  third: (t) => `\nChodzi o: ${t}`,
  recent: (list) => `\nCo ostatnio działo się we wsi (może zostać wspomniane):\n${list}`,
  outcome: (planned, how) => `\n\nZaplanowany wynik: ${planned}. ${how}`,
  task: (n, a, b) => `\nNapisz ${n} wypowiedzi, A (${a}) zaczyna, potem B (${b}), ściśle naprzemiennie. Zwykle bez powitania, od razu do rzeczy; jeśli już, krótkie powitanie pasujące do pory dnia i relacji (nie zawsze „Dzień dobry”).`,
  speakerPrefix: /^[A-ZĄĆĘŁŃÓŚŹŻ][\wąćęłńóśźż]*(?: [A-ZĄĆĘŁŃÓŚŹŻ][\wąćęłńóśźż]*)?:\s*/,
};

export const T = tx({ en, de, pl });
