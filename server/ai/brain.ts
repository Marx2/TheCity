// AIBrain: connects the rule-based simulation to the AI backends.
//  • Decisions ("Bauchgefühl") via JEV (Jeff-1.1-Qwen-4B, fallback Nemotron letter readout).
//    The sim keeps running while a request is in flight: the agent "überlegt …" for at most
//    ~1.5 s real time, then the rule-based code decides instead.
//  • Dialogues via the shared Nemotron LLM: one request per conversation, 4–8 lines.
//
// Request volume is capped by token buckets in REAL time (not village time):
//    JEV ≤ 5 requests/s, dialogues ≤ 30/min. At high speeds (60×, 600×) far more decision
//    points occur per real second than the budget allows, so most of them simply use the
//    rules — the AI then only colours a sample of decisions. This is intended.
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { REAL_SECONDS_PER_VILLAGE_MINUTE } from "../../shared/protocol.ts";
import type { Agent, Sim } from "../sim.ts";
import { EMO_DE, type Topic } from "../speech.ts";
import { Jev, type Answer, type Answers, type Question } from "./jev.ts";
import { Llm, looseJson } from "./llm.ts";
import { BELIEF_POLES, persona, relLabel } from "./persona.ts";
import { HYP } from "../knowledge.ts";

/** jevUrl / llmUrl / dialogUrl undefined = that backend disabled (empty *_URL in env).
 *  jevApiKey / llmApiKey / dialogApiKey: Bearer token for that server, if it has one
 *  (e.g. OpenRouter's OPENAI_API_KEY for the writing model). */
export interface AIOpts { jevUrl?: string; jevModel: string; jevApiKey?: string; llmUrl?: string; llmModel: string; llmApiKey?: string; dialogLog?: string; dialogUrl?: string; dialogModel?: string; dialogApiKey?: string }

export interface DialogueLine { who: "a" | "b"; text: string }
export interface Script {
  lines: DialogueLine[];
  topic: Topic;
  news?: number;
  outcome: "einigung" | "streit" | "trost" | "neutral";
  /** 0..1 how much the listener can be persuaded (JEV score), undefined = unknown */
  persuade?: number;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const logit = (p: number) => Math.log(clamp(p, 0.02, 0.98) / (1 - clamp(p, 0.02, 0.98)));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/**
 * The conscience curve (concept: "Gewissen als Werte, nicht linear").
 * JEV delivers the gut judgement p(doing the right thing). The code shapes it:
 *  – a strong conscience sharpens the judgement, numbness (from earlier wrongs) dulls it,
 *  – small need barely matters, but above a threshold need makes it tip over,
 *  – counselling (priest/tavern) adds a push.
 */
export function conscienceCurve(p: number, a: Agent, need: number, counsel = 0): number {
  let x = logit(p);
  x *= (0.5 + a.info.conscience) * (1 - 0.6 * a.numbness);
  if (need > 0.6) x -= (need - 0.6) * 6;
  x += counsel;
  return sigmoid(x);
}

class Bucket {
  private tokens: number;
  private last = Date.now();
  constructor(private perSec: number, private cap: number) { this.tokens = cap; }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.cap, this.tokens + ((now - this.last) / 1000) * this.perSec);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

const TOPIC_DE: Record<Topic, string> = {
  greeting: "Begrüßung, Smalltalk", weather: "das Wetter", work: "die Arbeit", food: "das Essen und die Vorräte",
  faith: "Glaube und Kirche", gossip: "eine Neuigkeit aus dem Dorf", discovery: "eine Entdeckung", grief: "einen Todesfall, Trauer",
  feelings: "wie es einem gerade geht", stranger: "den Fremden im Dorf", festival: "das Dorffest", purse: "eine gefundene Geldbörse (heikel!)",
  fear: "die Seuche, Angst",
};
/** how long (real ms) a conversation waits for its LLM dialogue before template lines start */
export const DIALOGUE_WAIT_MS = 28000; // Glimmer (Splash, shared with the agent session) needs ~10-30 s; was 11000 for the dorf model

const TOPIC_BELIEF: Partial<Record<Topic, string>> = { faith: "Glaube", food: "Teilen", stranger: "Fremde", discovery: "Neues", work: "Obrigkeit" };
const BELIEF_TOPIC: Record<string, Topic> = { Glaube: "faith", Teilen: "food", Fremde: "stranger", Neues: "discovery", Obrigkeit: "work" };
/** concrete village issues per belief, so small talk turns into real opinions */
const ISSUES: Record<string, string[]> = {
  Glaube: ["ob man am Sonntag aufs Feld darf, wenn Regen droht", "ob der Pfarrer zu streng predigt", "ob Unglück eine Strafe Gottes ist", "ob man für eine gute Ernte beten oder lieber düngen soll"],
  Teilen: ["ob man Korn für schlechte Zeiten hortet oder den Ärmeren gibt", "ob der Bäcker zu viel fürs Brot verlangt", "ob das Dorf der Witwe das Feld bestellen soll", "wer beim Brunnen zuerst Wasser holen darf"],
  Fremde: ["ob man Zugezogenen trauen kann", "ob Fremde im Gasthaus übernachten sollen", "ob ein fahrender Händler im Dorf willkommen ist", "ob die Neuen ihre eigenen Sitten behalten dürfen"],
  Neues: ["ob man eine neue Fruchtfolge ausprobieren soll", "ob alle Kinder lesen lernen müssen", "ob man Kräutern vom Waldrand trauen kann", "ob die alte Mühle erneuert werden sollte"],
  Obrigkeit: ["ob der Grundherr die Abgaben erhöhen darf", "wer über die Gemeindeweide bestimmt", "ob man dem Ältestenrat gehorchen muss", "ob der Lehrer die Kinder strafen darf"],
};
type Outcome = "einigung" | "streit" | "trost" | "neutral";
const OUTCOME_HOW: Record<Outcome, string> = {
  streit: "Es wird ein echter Streit: Widerworte, Vorwürfe, spitze Bemerkungen, wachsender Ärger; am Ende geht mindestens einer verärgert oder beleidigt.",
  einigung: "Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes.",
  trost: "Einer leidet, der andere tröstet warmherzig und konkret; der Traurige fasst am Ende etwas Mut.",
  neutral: "Ein lebhafter Plausch mit Meinung, Neckerei oder Neuigkeiten, ohne großen Ausgang.",
};

export class AIBrain {
  llm?: Llm;
  /** [Dorfdialog] distilled dialogue model (llama-server); Gemma (llm) is the fallback */
  dlg?: Llm;
  jev: Jev;
  private jevBudget = new Bucket(2.5, 6);
  private dlgBudget = new Bucket(0.5, 4);
  private dailyBudget = new Bucket(1, 12);
  /** drama.ts (Schicksal, Dorfrat, Fehden): own small budget for event decisions */
  private dramaBudget = new Bucket(0.5, 12);
  lastDlgErrLog = 0;
  stats = { asked: 0, answered: 0, ruled: 0, late: 0, skipped: 0, dlgAsked: 0, dlgOk: 0, dlgFail: 0, dlgSkipped: 0, dlgLate: 0, dlgDorf: 0, dlgDorfFail: 0 };
  private window = { ...this.stats };

  constructor(private sim: Sim, private o: AIOpts) {
    if (o.llmUrl) this.llm = new Llm({ url: o.llmUrl, model: o.llmModel, apiKey: o.llmApiKey });
    if (o.dialogUrl) this.dlg = new Llm({ url: o.dialogUrl, model: o.dialogModel ?? "dorf-dialog", apiKey: o.dialogApiKey }); // [Dorfdialog]
    this.jev = new Jev(o.jevUrl, o.jevModel, this.llm, o.jevApiKey); // inert when neither URL is set
  }

  status() {
    return { enabled: true, decisions: this.jev.status(), llm: this.llm ? { available: this.llm.available, ...this.llm.stats } : { available: false }, counters: this.stats };
  }

  /** one-line summary of the last minute, for the server log */
  statsLine(): string {
    const s = this.stats, w = this.window;
    const d = (k: keyof typeof s) => s[k] - w[k];
    const js = this.jev.status();
    const line = `Backend ${js.backend} · Entscheidungen ${d("asked")} (KI ${d("answered")}, Regel-Rückfall ${d("ruled")}, verspätet ${d("late")}, Budget-Regel ${d("skipped")}) · ` +
      `Dialoge ${d("dlgOk")}/${d("dlgAsked")} (zu spät ${d("dlgLate")}, Fehler ${d("dlgFail")}, Vorlagen ${d("dlgSkipped")}, Dorfmodell ${d("dlgDorf")}, Dorf→Gemma ${d("dlgDorfFail")}) · ` +
      `Ø JEV ${js.jeff.avgMs ?? "-"} ms (abgewiesen gesamt ${js.jeff.shed}, Zeitüberschreitung gesamt ${js.jeff.timeouts}), Ø LLM-Entscheid ${js.llm.avgMs ?? "-"} ms, LLM-Anfragen gesamt ${this.llm?.stats.requests ?? 0}`;
    this.window = { ...s };
    return line;
  }

  /** village minutes that correspond to ~1.5 s real time at the current speed (1 … 15) */
  private thinkMinutes() { return clamp((1.5 * Math.max(1, this.sim.speed)) / REAL_SECONDS_PER_VILLAGE_MINUTE, 1, 15); }

  /**
   * Generic decision point: the agent pauses ("überlegt …"), JEV is asked, `apply` gets the
   * answers — or null when the think time ran out / no backend answered (→ rules).
   */
  private ponder(a: Agent, intent: string, state: string, questions: Record<string, Question>, apply: (ans: Answers | null) => void): boolean {
    // at high speeds the think window (≤ 15 village minutes) is shorter than a model answer:
    // then don't ask at all — the rules decide (intended: AI colours decisions at 1×–10×)
    const windowMs = this.thinkMinutes() * REAL_SECONDS_PER_VILLAGE_MINUTE * 1000 / Math.max(1, this.sim.speed);
    if (windowMs < this.jev.expectedMs() * 1.5 || !this.jevBudget.take()) { this.stats.skipped++; return false; }
    this.stats.asked++;
    let settled = false;
    const sim = this.sim;
    const think = {
      kind: "think", activity: "idle" as const, duration: this.thinkMinutes(), intentWalk: "", intentDo: intent, noTalk: true,
      onDone: () => { if (!settled) { settled = true; this.stats.ruled++; apply(null); } },
    };
    sim.assign(a, think);
    this.jev.decide(state, questions).then((ans) => {
      if (settled) { this.stats.late++; return; }
      if (!a.alive || a.task !== think) { settled = true; return; }
      settled = true;
      if (!ans) { this.stats.ruled++; a.task = undefined; apply(null); return; }
      this.stats.answered++;
      a.task = undefined;
      apply(ans);
    }).catch(() => { /* handled by timeout path */ });
    return true;
  }

  /** fire-and-forget decision (no pause), e.g. daily or event reactions */
  private async ask(state: string, questions: Record<string, Question>): Promise<Answers | null> {
    if (!this.dailyBudget.take()) { this.stats.skipped++; return null; }
    this.stats.asked++;
    const ans = await this.jev.decide(state, questions, 4000);
    if (ans) this.stats.answered++; else this.stats.ruled++;
    return ans;
  }

  /** sample a key from choice probabilities, slightly sharpened (keeps variety, follows the gut) */
  private sample(ans: Answer | undefined): string | undefined {
    if (!ans || ans.type !== "choice") return undefined;
    const e = Object.entries(ans.probabilities).map(([k, p]) => [k, Math.pow(Math.max(0, p), 1.5)] as const);
    const sum = e.reduce((s, [, p]) => s + p, 0);
    if (sum <= 0) return ans.choice;
    let x = this.sim.rng.next() * sum;
    for (const [k, p] of e) { x -= p; if (x <= 0) return k; }
    return ans.choice;
  }
  private noul(ans: Answer | undefined): number | undefined { return ans?.type === "noul" ? ans.noul : undefined; }

  // ------------------------------------------------------------------ (a)+(e) free time
  leisure(a: Agent): boolean {
    const sim = this.sim;
    if (sim.age(a) < 14 || a.info.job === "child") return false;
    const opts = sim.leisureOptions(a);
    const keys = Object.keys(opts);
    if (keys.length < 2) return false;
    const friends = sim.friendsOf(a, 4);
    const q: Record<string, Question> = {
      was: { type: "choice", instructions: `${a.info.name} hat gerade freie Zeit. Was tut ${a.info.sex === "f" ? "sie" : "er"} jetzt am ehesten, passend zu Temperament, Bedürfnissen, Stimmung und Tageszeit?`, criteria: opts },
    };
    const state = persona(sim, a, friends.slice(0, 2), true);
    return this.ponder(a, "überlegt, was als Nächstes …", state, q, (ans) => {
      const choice = this.sample(ans?.was);
      if (choice !== "visit" || friends.length < 2) return sim.leisure(a, choice);
      // (e) whom to visit — a second, short decision
      const wen: Question = { type: "choice", instructions: `${a.info.name} möchte jemanden besuchen. Zu wem zieht es ${a.info.sex === "f" ? "sie" : "ihn"} am ehesten?`, criteria: Object.fromEntries(friends.map((f) => [f.info.id, `${f.info.name} (${relLabel(a.rel[f.info.id] ?? 0)})`])) };
      if (!this.ponder(a, "überlegt, wen sie besuchen soll …".replace("sie", a.info.sex === "f" ? "sie" : "er"), state, { wen }, (ans2) => sim.leisure(a, "visit", this.sample(ans2?.wen))))
        sim.leisure(a, "visit");
    });
  }

  // ------------------------------------------------------------------ (c) restless conscience
  faith(a: Agent): boolean {
    const sim = this.sim;
    const friends = sim.friendsOf(a, 3);
    const criteria: Record<string, string> = {
      church: "In die Kirche gehen und beim Pfarrer Rat suchen",
      tavern: "Ins Gasthaus gehen und sich ablenken",
      home: "Allein nach Hause gehen und grübeln",
    };
    if (friends.length) criteria.friend = `Sich ${friends[0]!.info.name} anvertrauen`;
    return this.ponder(a, "ringt mit sich …", persona(sim, a, friends.slice(0, 1), true), {
      wohin: { type: "choice", instructions: `${a.info.name} plagt das Gewissen und ist innerlich unruhig. Wo sucht ${a.info.sex === "f" ? "sie" : "er"} Halt?`, criteria },
    }, (ans) => sim.faithChoice(a, this.sample(ans?.wohin), friends[0]?.info.id));
  }

  // ------------------------------------------------------------------ (b) found purse
  dilemma(a: Agent): boolean {
    const sim = this.sim, d = a.dilemma!;
    const owner = sim.agents.get(d.ownerId);
    if (!owner) return false;
    const state = persona(sim, a, [owner]) + `\nLage: ${a.info.name} hat die Geldbörse von ${owner.info.name} mit ${d.amount} Talern gefunden. Niemand hat es gesehen.` +
      (d.counselled ? " Hat sich deswegen schon Rat geholt." : "");
    return this.ponder(a, "hält die Geldbörse in der Hand und zögert …", state, {
      zurueck: { type: "noul", instructions: `Gibt ${a.info.name} die Geldbörse ${owner.info.name} zurück?`, criteria: { true: "gibt sie zurück", false: "behält sie" } },
    }, (ans) => {
      const p = this.noul(ans?.zurueck);
      d.aiP = p === undefined ? null : p;
      sim.handleDilemma(a);
    });
  }

  // ------------------------------------------------------------------ (b) sharing in scarcity (daily)
  sharing() {
    const sim = this.sim;
    const living = sim.living();
    if (sim.food >= living.length * 3) return;
    const hungry = living.filter((x) => x.needs.hunger > 0.5 && sim.age(x) >= 3);
    const rich = living.filter((x) => x.coins > 15 && sim.age(x) >= 16 && x.needs.hunger < 0.6);
    sim.rng.shuffle(rich);
    for (const a of rich.slice(0, 3)) {
      const other = hungry.filter((h) => h.info.homeId !== a.info.homeId).sort((p, q) => (a.rel[q.info.id] ?? 0) - (a.rel[p.info.id] ?? 0))[0];
      if (!other) continue;
      const state = persona(sim, a, [other]) + `\nLage: Das Essen im Dorf ist knapp. ${other.info.name} hungert (Hunger ${other.needs.hunger.toFixed(2)}). ${a.info.name} hat ${Math.round(a.coins)} Taler.`;
      void this.ask(state, {
        teilen: { type: "noul", instructions: `Teilt ${a.info.name} von dem Wenigen mit ${other.info.name}?`, criteria: { true: "teilt", false: "behält alles für sich" } },
      }).then((ans) => {
        const p = this.noul(ans?.teilen);
        if (p === undefined || !a.alive || !other.alive) return;
        const need = clamp(1 - a.coins / 40) * 0.8 + a.needs.hunger * 0.6;
        if (sim.rng.chance(conscienceCurve(p, a, need))) sim.share(a, other);
        else sim.remember(a, `Habe ${other.info.name} nichts abgegeben, obwohl ${other.info.sex === "f" ? "sie" : "er"} hungert.`);
      });
    }
  }

  // ------------------------------------------------------------------ (b) a stranger arrives
  stranger(s: Agent) {
    const sim = this.sim;
    const cands = sim.living().filter((x) => x !== s && sim.age(x) >= 18);
    const inn = cands.filter((x) => x.info.job === "innkeeper");
    sim.rng.shuffle(cands);
    for (const a of [...inn, ...cands.slice(0, 2)].slice(0, 3)) {
      const state = persona(sim, a, [s]) + `\nLage: ${s.info.name} ist fremd im Dorf angekommen und sucht Arbeit, Unterkunft und Anschluss.`;
      void this.ask(state, {
        helfen: { type: "noul", instructions: `Hilft ${a.info.name} ${s.info.name} (Essen, Rat, ein gutes Wort)?`, criteria: { true: "hilft", false: "hält sich fern" } },
      }).then((ans) => {
        const p = this.noul(ans?.helfen);
        if (p === undefined || !a.alive || !s.alive) return;
        sim.reactToStranger(a, s, sim.rng.chance(p));
      });
    }
  }

  // ------------------------------------------------------------------ (b) pretending (daily)
  masks() {
    const sim = this.sim;
    const cands = sim.living().filter((a) => sim.age(a) >= 12 && ["sadness", "anger", "fear", "grief", "shame"].includes(a.emotion) && a.intensity > 0.3);
    sim.rng.shuffle(cands);
    for (const a of cands.slice(0, 6)) {
      void this.ask(persona(sim, a), {
        maske: { type: "noul", instructions: `Verbirgt ${a.info.name} ${a.info.sex === "f" ? "ihre" : "seine"} wahren Gefühle (${EMO_DE[a.emotion]}) vor den anderen und gibt sich gelassen?`, criteria: { true: "verbirgt die Gefühle", false: "zeigt offen, wie es ist" } },
      }).then((ans) => { const p = this.noul(ans?.maske); if (p !== undefined) a.maskBias = p; });
    }
  }

  // ------------------------------------------------------------------ (d) + chat: dialogue for a conversation
  dialogue(c: { id: number; a: string; b: string; script?: Script; aiPending?: boolean; startReal?: number }, topic: Topic, news?: { id: number; text: string }, third?: string, idea?: string) {
    const sim = this.sim;
    const A = sim.agents.get(c.a), B = sim.agents.get(c.b);
    if (!A || !B) return;
    // above 20× a conversation is over in well under a second real time: templates only
    // no queueing behind newspaper/letters: if Nemotron is busy, this conversation uses templates
    const dlgOk = !!this.dlg && this.dlg.available && this.dlg.busy < 3; // [Dorfdialog]
    // [Dorfdialog] Gemma only when the dorf model is down (not merely busy): less GPU contention
    const gemOk = (!this.dlg || !this.dlg.available) && !!this.llm && this.llm.available && this.llm.busy < 3;
    if (sim.speed > 25 || /* [Tempo25] war 20 */ (!dlgOk && !gemOk) || !this.dlgBudget.take()) { this.stats.dlgSkipped++; return; }
    this.stats.dlgAsked++;
    c.aiPending = true; c.startReal = Date.now();
    sim.holdConv(c.id, DIALOGUE_WAIT_MS);
    // compact profiles: words instead of numbers → shorter prompt, faster answer
    const pa = persona(sim, A, [B], true), pb = persona(sim, B, [A], true);
    // --- plan the conversation in code (values decide), the LLM only voices it
    let bk = TOPIC_BELIEF[topic];
    let issue: string | undefined;
    if (idea) bk = undefined; // a hunch / discovery is the topic — no opinion issue on top
    else if (!bk && ["weather", "work", "greeting", "feelings", "festival"].includes(topic) && sim.rng.chance(0.65)) {
      // pick the belief where the two differ most: that's where life is
      bk = Object.keys(ISSUES).sort((x, y) => Math.abs((A.beliefs[y] ?? 0) - (B.beliefs[y] ?? 0)) - Math.abs((A.beliefs[x] ?? 0) - (B.beliefs[x] ?? 0)))[0]!;
      topic = BELIEF_TOPIC[bk]!;
    }
    if (bk) issue = sim.rng.pick(ISSUES[bk]!);
    const planned: Outcome = idea
      ? (() => { const o = sim.know.openness(B, A), x = sim.rng.next(); return x < o * 0.8 ? "einigung" : x > 0.55 + o * 0.4 ? "streit" : "neutral"; })()
      : this.planOutcome(A, B, bk, topic);
    const stance = (x: Agent) => { const v = x.beliefs[bk!] ?? 0; const [neg, pos] = BELIEF_POLES[bk!]!; return `${Math.abs(v) < 0.2 ? "unentschieden, neigt zu " : Math.abs(v) > 0.6 ? "entschieden: " : ""}${v >= 0 ? pos : neg}`; };
    const recent = sim.chronicle.slice(-4).map((e) => `- ${e.text}`).join("\n");
    const nLines = 4 + Math.floor(sim.rng.next() * 3) + (A.info.temperament.sociability + B.info.temperament.sociability > 1.2 ? 2 : 0);
    const system = "Du schreibst lebendige, kurze Alltagsdialoge für eine Dorfsimulation (deutsches Dorf, vorindustriell). " +
      "Die Leute haben Meinungen und sagen sie: mit Gefühl, konkreten Details aus dem Dorf (Namen, Orte, Ereignisse), rhetorischen Fragen, Neckereien, auch mal schroff. Kein höfliches Geplänkel ohne Inhalt. " +
      "Alle kennen sich seit Jahren aus dem Dorf: niemand stellt sich vor oder nennt den eigenen Namen. " +
      "Reines Hochdeutsch, kein Dialekt (also nicht \"nit\", \"Leut\", \"Servus\"), keine Emojis, keine Regieanweisungen. Jede Zeile ein, höchstens zwei kurze Sätze, höchstens 100 Zeichen. " +
      "Die Figuren sprechen gemäß Temperament, Überzeugungen, Beziehung und Stimmung. Wer ein Gefühl verbirgt (\"zeigt sich aber …\"), lässt es sich kaum anmerken. " +
      "Nach der Begrüßung geht es hauptsächlich um das vorgegebene Thema. Liegen die Überzeugungen zum Thema weit auseinander oder mögen sich die beiden nicht, gibt es Widerspruch bis Streit; " +
      "trauert jemand, wird getröstet; liegen sie nah beieinander, sind sie sich einig. Nicht jedes Gespräch endet harmonisch. " +
      "Sprecherwechsel streng einhalten: \"wer\" ist immer die Person, die die Zeile sagt. Wer spricht, redet den anderen mit dessen Vornamen an (nie mit dem eigenen) und spricht aus der eigenen Sicht (\"ich\" = Sprecher). " +
      "Antworte ausschließlich mit JSON: {\"zeilen\":[{\"wer\":\"A\"|\"B\",\"text\":\"…\"}],\"ausgang\":\"einigung\"|\"streit\"|\"trost\"|\"neutral\"}";
    const first = (x: Agent) => x.info.name.split(" ")[0];
    const user = `Person A = ${first(A)}:\n${pa}\n\nPerson B = ${first(B)}:\n${pb}\n\nThema: ${TOPIC_DE[topic]}` +
      (issue ? `\nKonkrete Streitfrage: ${issue}\nHaltung A: ${stance(A)}\nHaltung B: ${stance(B)}` : "") +
      (news ? `\nNeuigkeit, die A erzählt: ${news.text}` : "") +
      (idea ? `\nA erzählt von einer eigenen Beobachtung/Vermutung und will B davon überzeugen: ${idea}\nEinigung heißt hier: B lässt sich überzeugen oder will es selbst ausprobieren; Streit: B hält es für Unsinn oder Aberglauben.` : "") + (third ? `\nEs geht um: ${third}` : "") +
      (recent ? `\nWas zuletzt im Dorf geschah (darf erwähnt werden):\n${recent}` : "") +
      `\n\nVorgegebener Ausgang: ${planned}. ${OUTCOME_HOW[planned]}` +
      `\nSchreibe ${nLines} Zeilen, A (${first(A)}) beginnt, dann B (${first(B)}), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).`; // [Gemma] less formulaic openings
    // (d) listener's openness to persuasion — JEV score, only for opinion topics and if budget allows
    let persuade: number | undefined;
    if (bk && this.jevBudget.take()) {
      const [neg, pos] = BELIEF_POLES[bk]!;
      void this.jev.decide(pb + `\nGesprächspartner: ${A.info.name}, Haltung zu ${bk}: ${(A.beliefs[bk] ?? 0) > 0 ? pos : neg} (${(A.beliefs[bk] ?? 0).toFixed(2)}).`, {
        offen: { type: "score", instructions: `Wie sehr lässt sich ${B.info.name} von ${A.info.name} beim Thema ${bk} umstimmen?`, criteria: ["gar nicht", "kaum", "etwas", "deutlich", "stark"] },
      }).then((ans) => { if (ans?.offen?.type === "score") persuade = ans.offen.score / 4; });
    }
    // the model may answer "wer" with "A"/"B" or with the first name: map both; unknown → alternate
    const whoOf = (w: unknown, k: number): "a" | "b" => {
      const x = String(w ?? "").trim().toLowerCase();
      if (x === "b" || x === B.info.name.toLowerCase()) return "b";
      if (x === "a" || x === A.info.name.toLowerCase()) return "a";
      const fa = first(A).toLowerCase(), fb = first(B).toLowerCase();
      if (fa !== fb && x === fb) return "b";
      if (fa !== fb && x === fa) return "a";
      return k % 2 ? "b" : "a";
    };
    // [Dorfdialog] dialogue model first, with the full system prompt (Glimmer is not
    // trained on the terse distilled-model prompt and would answer in plain text);
    // on error/invalid JSON once more with Gemma (if configured)
    const viaDorf = (): Promise<string> => this.dlg!.chat(system, user, 80 + nLines * 50, 30000, 0.85)
      .then((t) => { if (!looseJson(t)) throw new Error("dorf: kein JSON"); this.stats.dlgDorf++; return t; })
      .catch((e) => { this.stats.dlgDorfFail++; const llm = this.llm; if ((e as Error)?.name !== "TimeoutError" && llm && llm.available && llm.busy < 3) return llm.chat(system, user, 80 + nLines * 50, 15000, 0.85); throw e; });
    // !dlgOk && !gemOk already returned above, so llm is set when dlgOk is false
    (dlgOk ? viaDorf() : this.llm!.chat(system, user, 80 + nLines * 50, 15000, 0.85)).then((txt) => {
      c.aiPending = false;
      const j = looseJson(txt);
      if (!j) throw new Error("kein JSON: " + txt.slice(0, 160).replace(/\s+/g, " "));
      const lines: DialogueLine[] = (j?.zeilen ?? []).map((z: any, k: number) => ({ who: whoOf(z.wer, k), text: String(z.text ?? "").replace(/\s+/g, " ").trim().replace(/^[A-ZÄÖÜ][\wäöüß]*(?: [A-ZÄÖÜ][\wäöüß]*)?:\s*/, "").replace(/^(.{0,130})\s.*$/s, (m, a) => (m.length > 140 ? a + " …" : m)) }))
        .filter((l: DialogueLine) => l.text.length > 1);
      if (lines.length < 2) throw new Error("zu wenige Zeilen");
      // the plan comes from the values in code; the model's own label only counts if it agrees or the plan was neutral
      const outcome: Outcome = planned !== "neutral" ? planned : (["einigung", "streit", "trost", "neutral"].includes(j.ausgang) ? j.ausgang : "neutral");
      const script: Script = { lines, topic, news: news?.id, outcome, persuade };
      this.stats.dlgOk++;
      this.logDialogue(A, B, topic, script);
      if (!sim.convs.has(c.id)) { this.stats.dlgLate++; return; } // conversation already over
      c.script = script;
      sim.extendConv(c.id, lines.length);
    }).catch((e) => {
      c.aiPending = false; this.stats.dlgFail++;
      const now = Date.now();
      if (now - this.lastDlgErrLog > 600_000) { this.lastDlgErrLog = now; console.warn("[ai] Dialog fehlgeschlagen:", String(e?.message ?? e).slice(0, 220)); }
    });
  }

  /** does `li` believe the idea `sp` tells? JEV noul → cb(p). returns false if not asked (budget / backend) */
  believe(li: Agent, sp: Agent, id: string, cb: (p: number | null) => void): boolean {
    const sim = this.sim, h = HYP.get(id);
    if (!h || !this.jevBudget.take()) return false;
    this.stats.asked++;
    const state = persona(sim, li, [sp], true) + `\n${sp.info.name} erzählt: „${h.anlass} Deshalb glaube ich: ${h.text}“`;
    void this.jev.decide(state, {
      glaubt: { type: "noul", instructions: `Glaubt ${li.info.name} das, was ${sp.info.name} erzählt?`, criteria: { true: "glaubt es / will es ausprobieren", false: "hält es für Unsinn" } },
    }, 4000).then((ans) => {
      const p = this.noul(ans?.glaubt);
      if (p === undefined) this.stats.ruled++; else this.stats.answered++;
      cb(p ?? null);
    });
    return true;
  }

  /** decide in code how a conversation ends: belief gap, affinity, temper, mood and grief */
  planOutcome(A: Agent, B: Agent, bk: string | undefined, topic: Topic): Outcome {
    const sim = this.sim, r = sim.rng;
    if (topic === "grief" || A.mournUntil > sim.T || B.mournUntil > sim.T) return r.chance(0.8) ? "trost" : "neutral";
    const aff = sim.mutual(A, B);
    const gap = bk ? Math.abs((A.beliefs[bk] ?? 0) - (B.beliefs[bk] ?? 0)) : 0.3;   // 0..2
    const stub = (A.info.temperament.stubbornness + B.info.temperament.stubbornness) / 2;
    const angry = (A.emotion === "anger" ? 0.5 : 0) + (B.emotion === "anger" ? 0.5 : 0);
    const sour = Math.max(0, -A.mood) + Math.max(0, -B.mood);
    const heat = 1.4 * gap + 0.9 * stub + angry + 0.5 * sour - 1.2 * aff - 1.1;
    const pStreit = 1 / (1 + Math.exp(-3 * heat));
    const pEinig = (1 - pStreit) * (gap < 0.6 || aff > 0.3 ? 0.75 : 0.45);
    const x = r.next();
    return x < pStreit ? "streit" : x < pStreit + pEinig ? "einigung" : "neutral";
  }

  private logDialogue(A: Agent, B: Agent, topic: Topic, s: Script) {
    const file = this.o.dialogLog;
    if (!file) return;
    try {
      mkdirSync(dirname(file), { recursive: true });
      const t = this.sim.time();
      appendFileSync(file, JSON.stringify({ year: t.year, day: t.day, minute: t.minute, a: A.info.name, b: B.info.name, topic, outcome: s.outcome, persuade: s.persuade, lines: s.lines.map((l) => `${l.who === "a" ? A.info.name : B.info.name}: ${l.text}`) }) + "\n");
    } catch { /* logging is best effort */ }
  }

  // ------------------------------------------------------------------ drama.ts: generic decisions
  /** yes/no decision for drama.ts (fire-and-forget). null = not asked (budget) → caller uses rules; resolves to p(yes) or null */
  askNoul(state: string, instructions: string, yes: string, no: string): Promise<number | null> | null {
    if (!this.dramaBudget.take()) { this.stats.skipped++; return null; }
    this.stats.asked++;
    return this.jev.decide(state, { q: { type: "noul", instructions, criteria: { true: yes, false: no } } }, 4000, "high").then((ans) => {
      const p = this.noul(ans?.q);
      if (p === undefined) this.stats.ruled++; else this.stats.answered++;
      return p ?? null;
    }, () => null);
  }
  /** choice decision for drama.ts; resolves to a key of criteria or null */
  askChoice(state: string, instructions: string, criteria: Record<string, string>): Promise<string | null> | null {
    if (!this.dramaBudget.take()) { this.stats.skipped++; return null; }
    this.stats.asked++;
    return this.jev.decide(state, { q: { type: "choice", instructions, criteria } }, 4000, "high").then((ans) => {
      const c = this.sample(ans?.q);
      if (c === undefined) this.stats.ruled++; else this.stats.answered++;
      return c ?? null;
    }, () => null);
  }

  // ------------------------------------------------------------------ [Leben] generic choices for life.ts
  private lifeBudget = new Bucket(0.5, 6);
  /** pausing choice for one agent (the agent "überlegt …"); cb(key) – key undefined = rules decide. false = not asked */
  choose(a: Agent, intent: string, instructions: string, criteria: Record<string, string>, cb: (key?: string) => void, present: Agent[] = []): boolean {
    return this.ponder(a, intent, persona(this.sim, a, present, true), { wahl: { type: "choice", instructions, criteria } }, (ans) => cb(this.sample(ans?.wahl)));
  }
  /** background choice without pause (own small budget); cb(undefined) when there is no answer */
  chooseLater(a: Agent, instructions: string, criteria: Record<string, string>, cb: (key?: string) => void, present: Agent[] = []): void {
    if (!this.lifeBudget.take()) { this.stats.skipped++; cb(undefined); return; }
    this.stats.asked++;
    this.jev.decide(persona(this.sim, a, present, true), { wahl: { type: "choice", instructions, criteria } }, 4000, "high").then((ans) => {
      const k = this.sample(ans?.wahl);
      if (k === undefined) this.stats.ruled++; else this.stats.answered++;
      cb(k);
    }, () => { this.stats.ruled++; cb(undefined); });
  }

  // daily hook
  daily() { this.sharing(); this.masks(); }
}

