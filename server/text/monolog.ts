// Texts of the "tell me about you" module (server/monolog.ts): the LLM prompt, intents, chronicle line, memories and the
// template statements (used without an LLM), per language. The 5 statements always come in the same order:
// plan, miss, desire, fear, secret.
import { tx } from "../../shared/i18n.ts";

export type Kin = "spouse" | "ex" | "parent" | "child" | "sibling" | "friend" | "other";

const en = {
  open: { plan: "I plan to", miss: "I miss", desire: "My desire is", fear: "I am afraid of", secret: "Nobody knows that" },
  memHead: "Memories: ",
  goneHead: "Gone from my life: ",
  kin: { spouse: "spouse", ex: "former spouse", parent: "parent", child: "child", sibling: "sibling", friend: "friend", other: "acquaintance" } as Record<Kin, string>,
  goneItem: (name: string, kin: string, how: string) => `${name} (${kin}, ${how})`,
  goneDead: "dead", goneLeft: "left the village",
  sys: "You write the inner voice of a villager in a small medieval village. The villager stops and says things aloud that nobody expects. Stay strictly in character, use only the facts you are given, do not invent people, places or events.",
  user: (profile: string, name: string, o: { plan: string; miss: string; desire: string; fear: string; secret: string }) =>
    `${profile}\n\nTASK: ${name} stops and starts telling the people around, loudly and openly, things nobody expects. Write exactly 5 statements in the first person, in this order, each beginning with the given words:\n` +
    `1. "${o.plan} ..." – a concrete plan, based on a goal, a need or the situation in the profile.\n` +
    `2. "${o.miss} ..." – a person, a time or a thing that is gone from this life (look at who is gone and the memories; if nobody is gone, an earlier time of life, a habit or a place that fits the age and the work).\n` +
    `3. "${o.desire} ..." – something this person wants and does not have; it may be secret or clash with how they live.\n` +
    `4. "${o.fear} ..." – a specific fear drawn from the profile (needs, conscience, enemies, beliefs), not a generic one.\n` +
    `5. "${o.secret} ..." – a surprising truth the others would not guess: a contradiction between how this person appears and how they feel, a hidden feeling, a small secret.\n` +
    `Rules: every statement uses at least one concrete fact from the profile (a name, a number, a belief, a memory, a goal). Be surprising and personal, never generic. Speak the way the villager would, never in terms of scores, numbers, levels or labels from the profile: translate traits into everyday life. Mention each other person at most once. Do not invent people, places or events that are not in the profile; feelings you may infer. Plain village speech, one or two short sentences, at most 160 characters each. Reply only as JSON: {"lines":["...","...","...","...","..."]}`,
  say: "tells everybody around about themselves",
  listenWalk: "stops to listen",
  listenDo: (n: string) => `listens to ${n} talking about themselves`,
  chron: (n: string) => `${n} stops in the middle of the day and tells everybody around about themselves.`,
  memSelf: "I stopped and told everybody what I really am. It was strange to say it aloud.",
  memListen: (n: string) => `I heard ${n} talk openly about themselves. I learned a lot.`,
  // template statements without an LLM, built from the profile
  fb: {
    plan: (goal: string) => `My plan: ${goal}.`,
    planDefault: "I plan to get through the season with my work done and my people fed.",
    miss: (name: string, kin: string) => `I miss ${name}, my ${kin}. Not a day passes without a thought.`,
    missDefault: "I miss having an hour for myself.",
    desire: { social: "My desire is to have more people around me.", curiosity: "My desire is to understand what nobody has understood yet.", faith: "My desire is to feel close to God again.", hunger: "My desire is a full table every single day.", coins: "My desire is a purse that is never empty.", default: "My desire is a quiet evening with nobody wanting anything from me." },
    fear: { foe: (n: string) => `I am afraid of what ${n} might do to me.`, hunger: "I am afraid of an empty cellar in winter.", anxious: "I am afraid that all I have built is not enough.", default: "I am afraid of being forgotten when I am gone." },
    secret: { lover: (n: string) => `Nobody knows that I love ${n} in secret.`, sweetheart: (n: string) => `Nobody knows how often I think of ${n}.`, numb: "Nobody knows that I feel less and less when others suffer.", lonely: "Nobody knows how alone I feel among all these people.", longing: "Nobody knows how much I long for company.", doubt: "Nobody knows how often I doubt myself." },
  },
};

const de: typeof en = {
  open: { plan: "Ich plane,", miss: "Ich vermisse", desire: "Mein Wunsch ist", fear: "Ich habe Angst vor", secret: "Keiner weiß, dass" },
  memHead: "Erinnerungen: ",
  goneHead: "Aus meinem Leben verschwunden: ",
  kin: { spouse: "Ehepartner", ex: "früherer Ehepartner", parent: "Elternteil", child: "Kind", sibling: "Geschwister", friend: "Freund", other: "Bekannter" },
  goneItem: (name, kin, how) => `${name} (${kin}, ${how})`,
  goneDead: "gestorben", goneLeft: "hat das Dorf verlassen",
  sys: "Du schreibst die innere Stimme eines Dorfbewohners in einem kleinen mittelalterlichen Dorf. Der Dorfbewohner bleibt stehen und sagt laut Dinge, die niemand erwartet. Bleibe streng in der Rolle, nutze nur die gegebenen Fakten, erfinde keine Personen, Orte oder Ereignisse.",
  user: (profile, name, o) =>
    `${profile}\n\nAUFGABE: ${name} bleibt stehen und erzählt den Leuten ringsum laut und offen Dinge, die niemand erwartet. Schreibe genau 5 Aussagen in der Ich-Form, in dieser Reihenfolge, jede beginnt mit den angegebenen Worten:\n` +
    `1. „${o.plan} ..." – ein konkreter Plan, gestützt auf ein Ziel, ein Bedürfnis oder die Lage aus dem Profil.\n` +
    `2. „${o.miss} ..." – ein Mensch, eine Zeit oder eine Sache, die aus diesem Leben verschwunden ist (sieh auf die Verschwundenen und die Erinnerungen; ist niemand verschwunden, eine frühere Lebenszeit, eine Gewohnheit oder ein Ort, passend zu Alter und Arbeit).\n` +
    `3. „${o.desire} ..." – etwas, das diese Person will und nicht hat; es darf geheim sein oder im Widerspruch zu ihrem Leben stehen.\n` +
    `4. „${o.fear} ..." – eine bestimmte Angst aus dem Profil (Bedürfnisse, Gewissen, Feinde, Überzeugungen), keine allgemeine.\n` +
    `5. „${o.secret} ..." – eine überraschende Wahrheit, die die anderen nicht ahnen: ein Widerspruch zwischen Auftreten und Gefühl, ein verborgenes Gefühl, ein kleines Geheimnis.\n` +
    `Regeln: Jede Aussage nutzt mindestens eine konkrete Tatsache aus dem Profil (ein Name, eine Zahl, eine Überzeugung, eine Erinnerung, ein Ziel). Sei überraschend und persönlich, nie allgemein. Sprich, wie der Dorfbewohner sprechen würde, nie in Werten, Zahlen, Stufen oder Etiketten aus dem Profil: übersetze Eigenschaften in den Alltag. Nenne jede andere Person höchstens einmal. Erfinde keine Personen, Orte oder Ereignisse, die nicht im Profil stehen; Gefühle darfst du ableiten. Einfache Dorfsprache, ein bis zwei kurze Sätze, höchstens 160 Zeichen je Aussage. Antworte nur als JSON: {"lines":["...","...","...","...","..."]}`,
  say: "erzählt allen ringsum von sich",
  listenWalk: "bleibt stehen, um zuzuhören",
  listenDo: (n) => `hört zu, wie ${n} von sich erzählt`,
  chron: (n) => `${n} bleibt mitten am Tag stehen und erzählt allen ringsum von sich selbst.`,
  memSelf: "Ich bin stehen geblieben und habe allen gesagt, wer ich wirklich bin. Es war seltsam, es laut zu sagen.",
  memListen: (n) => `Ich habe gehört, wie ${n} offen von sich erzählt hat. Ich habe viel gelernt.`,
  fb: {
    plan: (goal) => `Mein Plan: ${goal}.`,
    planDefault: "Ich plane, die Jahreszeit mit getaner Arbeit zu überstehen und meine Leute satt zu bekommen.",
    miss: (name, kin) => `Ich vermisse ${name} (${kin}). Kein Tag vergeht ohne einen Gedanken.`,
    missDefault: "Ich vermisse eine Stunde für mich allein.",
    desire: { social: "Mein Wunsch ist, mehr Menschen um mich zu haben.", curiosity: "Mein Wunsch ist zu verstehen, was noch niemand verstanden hat.", faith: "Mein Wunsch ist, Gott wieder nahe zu sein.", hunger: "Mein Wunsch ist ein voller Tisch, jeden einzelnen Tag.", coins: "Mein Wunsch ist ein Beutel, der nie leer wird.", default: "Mein Wunsch ist ein ruhiger Abend, an dem keiner etwas von mir will." },
    fear: { foe: (n) => `Ich habe Angst vor dem, was ${n} mir antun könnte.`, hunger: "Ich habe Angst vor einem leeren Keller im Winter.", anxious: "Ich habe Angst, dass alles, was ich aufgebaut habe, nicht reicht.", default: "Ich habe Angst davor, vergessen zu werden, wenn ich nicht mehr da bin." },
    secret: { lover: (n) => `Keiner weiß, dass ich ${n} heimlich liebe.`, sweetheart: (n) => `Keiner weiß, wie oft ich an ${n} denke.`, numb: "Keiner weiß, dass ich immer weniger fühle, wenn andere leiden.", lonely: "Keiner weiß, wie allein ich mich unter all diesen Leuten fühle.", longing: "Keiner weiß, wie sehr ich mich nach Gesellschaft sehne.", doubt: "Keiner weiß, wie oft ich an mir selbst zweifle." },
  },
};

const pl: typeof en = {
  open: { plan: "Planuję", miss: "Tęsknię za", desire: "Pragnę", fear: "Boję się", secret: "Nikt nie wie, że" },
  memHead: "Wspomnienia: ",
  goneHead: "Zniknęli z mojego życia: ",
  kin: { spouse: "małżonek", ex: "dawny małżonek", parent: "rodzic", child: "dziecko", sibling: "rodzeństwo", friend: "przyjaciel", other: "znajomy" },
  goneItem: (name, kin, how) => `${name} (${kin}, ${how})`,
  goneDead: "nie żyje", goneLeft: "opuścił wieś",
  sys: "Piszesz wewnętrzny głos mieszkańca małej średniowiecznej wsi. Mieszkaniec zatrzymuje się i głośno mówi rzeczy, których nikt się nie spodziewa. Trzymaj się ściśle roli, używaj tylko podanych faktów, nie wymyślaj osób, miejsc ani zdarzeń.",
  user: (profile, name, o) =>
    `${profile}\n\nZADANIE: ${name} zatrzymuje się i głośno, otwarcie mówi ludziom wokół rzeczy, których nikt się nie spodziewa. Napisz dokładnie 5 wypowiedzi w pierwszej osobie, w tej kolejności, każda zaczyna się od podanych słów:\n` +
    `1. „${o.plan} ..." – konkretny plan oparty na celu, potrzebie lub sytuacji z profilu.\n` +
    `2. „${o.miss} ..." – osoba, czas lub rzecz, której już nie ma w tym życiu (spójrz na tych, którzy zniknęli, i wspomnienia; jeśli nikogo nie ma, wcześniejszy okres życia, nawyk lub miejsce pasujące do wieku i pracy).\n` +
    `3. „${o.desire} ..." – coś, czego ta osoba chce i nie ma; może to być sekret lub sprzeczność z jej życiem.\n` +
    `4. „${o.fear} ..." – konkretny lęk z profilu (potrzeby, sumienie, wrogowie, przekonania), nie ogólny.\n` +
    `5. „${o.secret} ..." – zaskakująca prawda, której inni by się nie domyślili: sprzeczność między tym, jak ta osoba się pokazuje, a tym, co czuje, ukryte uczucie, drobny sekret.\n` +
    `Zasady: każda wypowiedź używa co najmniej jednego konkretnego faktu z profilu (imię, liczba, przekonanie, wspomnienie, cel). Bądź zaskakujący i osobisty, nigdy ogólny. Mów tak, jak mówiłby mieszkaniec wsi, nigdy w kategoriach wyników, liczb, poziomów ani etykiet z profilu: przekładaj cechy na codzienne życie. Każdą inną osobę wymień najwyżej raz. Nie wymyślaj osób, miejsc ani zdarzeń, których nie ma w profilu; uczucia możesz wywnioskować. Prosta wiejska mowa, jedno lub dwa krótkie zdania, najwyżej 160 znaków każda. Odpowiedz tylko jako JSON: {"lines":["...","...","...","...","..."]}`,
  say: "opowiada wszystkim wokół o sobie",
  listenWalk: "zatrzymuje się, żeby posłuchać",
  listenDo: (n) => `słucha, jak ${n} opowiada o sobie`,
  chron: (n) => `${n} zatrzymuje się w środku dnia i opowiada wszystkim wokół o sobie.`,
  memSelf: "Dziwnie było powiedzieć wszystkim na głos, kim naprawdę jestem.",
  memListen: (n) => `Słowa ${n} o sobie, wypowiedziane otwarcie, zostaną ze mną na długo.`,
  fb: {
    plan: (goal) => `Mój plan: ${goal}.`,
    planDefault: "Planuję przetrwać tę porę roku z odrobioną pracą i najedzonymi bliskimi.",
    miss: (name, kin) => `Tęsknię za ${name} (${kin}). Nie mija dzień bez myśli o tej osobie.`,
    missDefault: "Tęsknię za godziną tylko dla siebie.",
    desire: { social: "Pragnę mieć wokół siebie więcej ludzi.", curiosity: "Pragnę zrozumieć to, czego nikt jeszcze nie zrozumiał.", faith: "Pragnę znów czuć bliskość Boga.", hunger: "Pragnę pełnego stołu każdego dnia.", coins: "Pragnę trzosa, który nigdy nie jest pusty.", default: "Pragnę spokojnego wieczoru, w którym nikt niczego ode mnie nie chce." },
    fear: { foe: (n) => `Boję się tego, co może mi zrobić ${n}.`, hunger: "Boję się pustej piwnicy zimą.", anxious: "Boję się, że to wszystko, co mam, to za mało.", default: "Boję się, że po mojej śmierci nikt o mnie nie wspomni." },
    secret: { lover: (n) => `Nikt nie wie, że po cichu kocham ${n}.`, sweetheart: (n) => `Nikt nie wie, jak często myślę o ${n}.`, numb: "Nikt nie wie, że czuję coraz mniej, gdy inni cierpią.", lonely: "Nikt nie wie, jak samotnie czuję się wśród tych wszystkich ludzi.", longing: "Nikt nie wie, jak bardzo tęsknię za towarzystwem.", doubt: "Nikt nie wie, jak często wątpię w siebie." },
  },
};

export const T = tx({ en, de, pl });
