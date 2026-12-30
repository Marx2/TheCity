// TheCity — [Orphans] children without an adult in their house.
//   • Stranded with a living parent (the parent moved out or the household broke up): the child goes to that parent.
//     No vote.
//   • Orphans (no living parent, no adult in the house): the village council votes on a guardian. Candidates come in
//     order: relatives first, then people with ties to the children and room in their house. Up to 3 rounds, then the
//     best relative, or the inn if nobody fits.
//   • Guard in Sim.moveHome: minors follow a parent who leaves when no adult stays behind.
// Stateless: everything is read from the world each day, so a saved game resumes cleanly. Votes are council motions
// (drama.ts extMotions "orphans"); the round and the candidates already voted down are kept on the question.
import type { Agent, Sim } from "./sim.ts";
import type { ExtMotion, Question } from "./drama.ts";
import { IMP } from "./memory.ts";
import { T } from "./text/orphans.ts";

const MINOR_AGE = 16; // below: a child; at 16 and older someone can keep house (same rule as moveHousehold)
const GUARDIAN_AGE = 18;
const MAX_ROUNDS = 3;
const EXCLUDED: string[] = ["priest", "child", "pilgrim", "peddler"];
const EXT = "orphans";

export class Orphans {
  private registered = false;

  constructor(private s: Sim) {}

  private first(a: Agent) { return this.s.first(a); }
  private names(list: Agent[]) { return list.map((a) => this.first(a)).join(" & "); }

  daily() {
    this.register();
    const s = this.s;
    const living = s.living();
    const byHome = new Map<string, Agent[]>();
    for (const k of living) {
      if (s.age(k) >= MINOR_AGE) continue;
      const l = byHome.get(k.info.homeId) ?? [];
      l.push(k); byHome.set(k.info.homeId, l);
    }
    for (const [homeId, kids] of byHome) {
      if (living.some((x) => x.info.homeId === homeId && s.age(x) >= MINOR_AGE)) continue;
      const orphans: Agent[] = [];
      for (const k of kids) {
        const parent = this.livingParent(k);
        if (parent && parent.info.homeId !== homeId) {
          s.moveHome(k, parent.info.homeId);
          s.remember(k, T.backMem(this.first(parent)), IMP.important);
        } else orphans.push(k);
      }
      if (!orphans.length || s.drama.hasMotion(EXT, orphans[0]!.info.id)) continue;
      const cand = this.rank(orphans, [])[0];
      if (cand) s.drama.motion({ kind: "ext", ext: EXT, subject: orphans[0]!.info.id, arg: cand.info.id, round: 1, tried: [], prio: 4 });
      else this.chronicle(this.toInn(orphans), orphans);
    }
  }

  private register() {
    const dr = this.s.drama;
    if (this.registered || !dr.extMotions) return;
    this.registered = true;
    const O = this;
    const motion: ExtMotion = {
      text: (q: Question) => {
        const kids = O.kidsOf(q), who = O.s.agents.get(q.arg ?? "");
        return {
          title: T.motion.title(O.names(kids), who ? O.first(who) : "?"),
          yes: T.motion.yes(who ? O.first(who) : "?"),
          no: T.motion.no,
          lage: T.motion.lage(kids.length),
        };
      },
      lean: (a: Agent, q: Question) => {
        const kids = O.kidsOf(q), who = O.s.agents.get(q.arg ?? "");
        if (!who || !kids.length) return -1;
        if (a.info.id === who.info.id) return 0.6;
        const tie = Math.max(...kids.map((k) => a.rel[k.info.id] ?? 0));
        return -0.3 + 0.9 * (a.rel[who.info.id] ?? 0) + 0.5 * tie + (kids.some((k) => O.family(who, k)) ? 0.4 : 0) + 0.3 * a.info.conscience;
      },
      apply: (q: Question, pass: boolean) => O.apply(q, pass),
    };
    dr.extMotions[EXT] = motion;
  }

  private apply(q: Question, pass: boolean): string {
    const s = this.s;
    const kids = this.kidsOf(q);
    if (!kids.length) return "";
    const cand = s.agents.get(q.arg ?? "");
    const usable = !!cand && cand.alive && s.age(cand) >= GUARDIAN_AGE && cand.info.homeId !== kids[0]!.info.homeId;
    if (pass && usable) return this.placeWith(kids, cand!);
    const tried = [...(q.tried ?? []), ...(q.arg ? [q.arg] : [])];
    const round = q.round ?? 1;
    if (round < MAX_ROUNDS) {
      const next = this.rank(kids, tried)[0];
      if (next) {
        s.drama.motion({ kind: "ext", ext: EXT, subject: kids[0]!.info.id, arg: next.info.id, round: round + 1, tried, prio: 4 });
        return T.rejectedNext(this.first(cand ?? next));
      }
    }
    const best = this.rank(kids, tried)[0];
    if (best && this.kids(kids).some((k) => this.family(best, k))) return this.placeWith(kids, best);
    return this.toInn(kids);
  }

  /** children with no adult in their house, at the house of the question's subject */
  private kidsOf(q: Question): Agent[] {
    const subj = q.subject ? this.s.agents.get(q.subject) : undefined;
    if (!subj || !subj.alive) return [];
    return this.kids(this.s.living().filter((x) => x.info.homeId === subj.info.homeId));
  }
  private kids(list: Agent[]) { return list.filter((x) => this.s.age(x) < MINOR_AGE); }

  private livingParent(k: Agent): Agent | undefined {
    return k.info.parents.map((id) => this.s.agents.get(id)).find((p): p is Agent => !!p && p.alive && this.s.age(p) >= MINOR_AGE);
  }

  /** a blood tie: sibling (shares a parent), grandparent, or the parent themself */
  private family(c: Agent, k: Agent): boolean {
    const pp = k.info.parents;
    const gp = pp.flatMap((id) => this.s.agents.get(id)?.info.parents ?? []);
    return c.info.parents.some((x) => pp.includes(x)) || gp.includes(c.info.id) || pp.includes(c.info.id);
  }

  /** guardian candidates, best first: relatives, then people the children know and who have room */
  private rank(kids: Agent[], tried: string[]): Agent[] {
    const s = this.s, w = s.wohnen;
    const home = kids[0]?.info.homeId;
    const scored: [Agent, number][] = [];
    for (const c of s.living()) {
      if (s.age(c) < GUARDIAN_AGE || c.info.homeId === home || tried.includes(c.info.id) || EXCLUDED.includes(c.info.job)) continue;
      const fam = kids.some((k) => this.family(c, k));
      const tie = Math.max(0, ...kids.map((k) => Math.max(c.rel[k.info.id] ?? 0, k.rel[c.info.id] ?? 0)));
      const b = s.bById.get(c.info.homeId);
      const spare = b ? w.capacity(b) - w.res(b).length : 0;
      const ownKids = s.living().filter((x) => x.info.parents.includes(c.info.id) && s.age(x) < MINOR_AGE).length;
      scored.push([c, (fam ? 2 : 0) + tie + (spare >= kids.length ? 0.4 : 0) - 0.2 * ownKids]);
    }
    return scored.sort((x, y) => y[1] - x[1]).map(([c]) => c);
  }

  private placeWith(kids: Agent[], guardian: Agent): string {
    const s = this.s;
    for (const k of kids) {
      s.moveHome(k, guardian.info.homeId);
      s.remember(k, T.tookInMem(this.first(guardian)), IMP.crucial);
    }
    s.remember(guardian, T.tookMem(this.names(kids)), IMP.crucial);
    return T.placed(this.first(guardian), this.names(kids));
  }

  private toInn(kids: Agent[]): string {
    const s = this.s;
    const inn = s.buildings.find((b) => b.kind === "tavern");
    if (!inn) return "";
    for (const k of kids) {
      s.moveHome(k, inn.id);
      s.remember(k, T.inn(this.names(kids)), IMP.crucial);
    }
    return T.inn(this.names(kids));
  }

  /** the no-vote outcomes (a parent takes them back, the inn) are chronicled here; a vote's result is chronicled by the council */
  private chronicle(text: string, kids: Agent[], guardian?: Agent) {
    if (text) this.s.addChron("misc", text, [...(guardian ? [guardian.info.id] : []), ...kids.map((k) => k.info.id)], 0);
  }
}

