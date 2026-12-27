// Text of server/drama.ts (feuds, theft & village court, village council, events, new priest), per language.
import { tx } from "../../shared/i18n.ts";

/** how a feud was settled (see Drama.reconcile) */
export type Recon = "time" | "hardship" | "also" | "priest" | "friend" | "grudge";
/** why a new priest comes */
export type PriestReason = "alter" | "abgesetzt" | "vakant" | "gott";

interface ProjectText { name: string; the: string; what: string; labour: string; benefit: string }
interface QText { title: string; yes: string; no: string; lage: string }

const listEn = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);
const listDe = (l: string[]) => l.join(", ");

const coin = (n: number) => `${n} ${n === 1 ? "coin" : "coins"}`;

const en = {
  /** prefix of the situation block in LLM prompts */
  situation: "\nSituation: ",
  /** list joining ("A, B and C") */
  list: listEn,
  /** priest's name with title */
  priest: (n: string) => `Father ${n}`,
  stages: ["", "Slight", "Feud", "Brawl", "Village court"] as string[],

  // causes of death (departure causes live in text/sim.ts)
  causeWolves: "killed by wolves",
  causeDrowned: "drowned in the river",

  outsideNews: [
    "a new duke has come to power in the south and demands high tolls",
    "in the town by the river they have built a bridge entirely of stone",
    "a war has broken out beyond the mountains",
    "a comet has been seen above the bishopric – an evil omen",
    "in the towns they now wear buttons instead of laces on their clothes",
    "in the neighbouring valley half the cattle have died of a plague",
    "the bishop wants to have all village priests examined",
    "in the town even the children of craftsmen are learning to read",
    "a miller in the west grinds with wind power instead of water",
    "at the markets there is pepper now – dearer than silver",
    "robbers are making the forest road to the north unsafe",
    "a travelling doctor cures fever with willow bark",
  ],
  goods: ["a piece of Flemish cloth", "a pouch of salt", "pepper and cloves", "a steel knife", "colourful ribbons", "a copper kettle", "a prayer book", "glass beads", "a new plough", "wool from the south"],
  doctrine: {
    streng: "preaches strict fear of God, obedience and distrust of everything new",
    milde: "preaches charity, openness towards strangers and sharing with the poor",
    "aufgeklärt": "preaches that God works through knowledge and innovation too",
    "fleiß": "preaches diligence, self-reliance and order",
    armut: "preaches poverty and humility and rails against the rich and the lords",
  } as Record<string, string>,
  projects: {
    brunnen: { name: "new well", the: "The new well", what: "dig a second well", labour: "digging the second well", benefit: "clean water – plagues fade faster" },
    kornspeicher: { name: "granary", the: "The granary", what: "build a common granary", labour: "building the common granary", benefit: "less spoilage, a reserve against failed harvests" },
    bruecke: { name: "new bridge", the: "The new bridge", what: "rebuild the bridge over the river", labour: "rebuilding the bridge over the river", benefit: "more trade, less damage in floods" },
    palisade: { name: "palisade at the forest edge", the: "The palisade at the forest edge", what: "raise a palisade at the forest edge", labour: "raising the palisade at the forest edge", benefit: "protection from wolves" },
  } as Record<string, ProjectText>,

  // timers
  strangerNotAllowed: (n: string) => `By the will of the village council, ${n} may not stay and moves on.`,
  plagueOver: (pr?: string) => `The plague is over! ${pr ? `Father ${pr} holds a service of thanksgiving, and the` : "The"} whole village breathes a sigh of relief.`,
  granarySaves: "The granary saves part of the stores – it could have been worse.",

  // feuds
  slightStory: (x: string, y: string, why: string) => `${x} feels slighted by ${y}${why}.`,
  slightMem: (y: string, why: string) => `${y} has slighted me${why}.`,
  feudStory: (a: string, b: string, why: string, again: boolean) => again
    ? `The feud between ${a} and ${b} flares up again${why} – the oath sworn before the village court is forgotten.`
    : `${a} and ${b} are now in open feud${why}. They keep out of each other's way.`,
  feudMem: (o: string) => `I am at feud with ${o}.`,
  brawlWalk: "storms off in a rage",
  brawlDo: (o: string) => `gets into a scuffle with ${o}`,
  hurt: ["a black eye", "a split brow", "a broken nose", "a sprained hand", "bruises"],
  brawlStory: (a: string, b: string, loser: string, hurt: string, tavern: string | undefined, why: string | undefined) =>
    `Brawl${tavern ? " outside " + tavern : ""}: ${a} and ${b} come to blows${why ? " – it began" + why : ""}. ${loser} comes away with ${hurt}.`,
  brawlMemLose: (win: string, hurt: string) => `${win} beat me up (${hurt}).`,
  brawlMemWin: (lose: string) => `I got into a fight with ${lose}.`,
  incidents: (y: string) => [`insults ${y} in the open street`, `spits at ${y}'s feet`, `spreads vile gossip about ${y}`, `snubs ${y} in front of everyone`],
  incidentStory: (x: string, what: string) => `${x} ${what}.`,
  reconLage: (hard: string, soft: string, why: string, mediator?: string) => `${hard} is at feud with ${soft}${why}.${mediator ? ` ${mediator} wants to mediate.` : ""}`,
  reconInstr: (hard: string, soft: string) => `Is ${hard} ready to make peace with ${soft}?`,
  reconYes: "offers a hand",
  reconNo: "remains unforgiving",
  mediationFailed: (m: string, hard: string, soft: string) => `${m} tries to mediate between ${hard} and ${soft} – in vain.`,
  reconMem: (y: string) => `I have made peace with ${y}.`,
  reconciled: (a: string, b: string, how: Recon, who?: string) => {
    const pre = how === "time" ? "Time heals all wounds: " : how === "hardship" ? "Misfortune binds people together: " : how === "priest" ? `Through the mediation of Father ${who}, ` : how === "friend" ? `At ${who}'s urging, ` : how === "grudge" ? "After long resentment, " : "";
    return how === "also" ? `${a} and ${b}, too, shake hands – the feud is settled.` : `${pre}${a} and ${b} shake hands – the feud is settled.`;
  },

  // theft
  theftWhat: (hungry: boolean, baker: boolean, amount: number) => hungry ? (baker ? "bread from the bakehouse" : "provisions from the pantry") : `${coin(amount)}`,
  theftLage: (a: string, coins: number, hungry: boolean, v: string, vcoins: number, what: string) => `${a} is poor (${coin(coins)}) and ${hungry ? "hungry" : "envious"}. ${v} (${coin(vcoins)}) has left ${what} lying around unguarded. It is evening, nobody seems to be looking.`,
  theftInstr: (a: string, v: string) => `Does ${a} resist the temptation to steal from ${v}?`,
  theftResist: "keeps their hands off",
  theftSteal: "steals",
  theftResistMem: (v: string) => `I very nearly stole from ${v} – but I left it.`,
  sneakWalk: "creeps through the darkness",
  sneakDo: "hides something",
  caughtStory: (w: string, a: string, victim: string, what: string, wIsVictim: boolean, female: boolean) => wIsVictim
    ? `Theft! ${victim} catches ${a} trying to steal ${what}.`
    : `Theft! ${w} catches ${a} trying to steal ${what} from ${victim}.`,
  caughtMemVictim: (a: string) => `${a} tried to rob me!`,
  caughtMemThief: "I was caught stealing. The shame of it!",
  theftWhy: " over the theft",
  secretStory: (v: string, food: boolean, amount: number) => `${food ? `Provisions have gone missing at ${v}'s.` : `${amount === 1 ? "1 coin has" : `${amount} coins have`} vanished from ${v}'s.`} There is no trace of the thief.`,
  suspectMem: (s: string) => `Someone has robbed me. I suspect ${s}.`,
  confession: (a: string, v: string, pr?: string) => `${a} confesses${pr ? ` after a talk with Father ${pr}` : ""} to having robbed ${v}, and begs forgiveness.`,

  // village court
  chair: (n: string, isPriest: boolean) => `Village court, presided over by ${isPriest ? "Father " : ""}${n}`,
  courtWalk: "goes to the village court",
  courtDo: "stands before the village court",
  feudVerdict: (chair: string, a: string, b: string, fine: number) => `${chair}: ${a} and ${b} must each pay ${coin(fine)} in atonement into the village treasury and swear to keep the peace.`,
  banishMotion: (chair: string, a: string) => `${chair}: ${a} has been caught stealing not for the first time. The village council is to decide on banishment.`,
  courtOpts: (fine: number, b?: string) => ({
    strafe: `A fine of ${coin(fine)} into the village treasury`,
    pranger: "A morning in the pillory on the village square",
    dienst: `A week of labour service for ${b ?? "the community"}`,
  }) as Record<string, string>,
  verdictFine: (a: string, paid: number) => `${a} must pay a fine of ${coin(paid)} into the village treasury.`,
  verdictPillory: (a: string) => `${a} must stand in the pillory tomorrow morning.`,
  verdictService: (a: string, b?: string) => `${a} must perform a week of labour service ${b ? `for ${b}` : "for the community"}.`,
  verdictMem: (opt: string) => `The village court has sentenced me: ${opt}.`,
  courtLage: (head: string, a: string, b: string | undefined, repeat: boolean, coins: number) => `${head} presides over the village court. ${a} was caught stealing from ${b ?? "someone"} (${repeat ? "repeated" : "first"} offence, owns ${coin(coins)}).`,
  courtInstr: (head: string) => `What punishment does ${head} impose?`,
  pilloryWalk: "is led to the pillory",
  pilloryDo: "stands in the pillory",
  pilloryStory: (a: string) => `${a} stands in the pillory on the village square. Children throw rotten fruit.`,

  // reputation (agent panel + LLM persona)
  standInjured: "injured",
  standCaught: (n: number) => `caught stealing ${n}×`,
  standPreacher: "travelling preacher",
  repWord: { high: "highly respected", good: "respected", bad: "disreputable", doubtful: "dubious" },
  repLine: (word: string, v: string) => `Reputation in the village: ${word} (${v})`,
  feudsLine: (list: string) => "at feud with " + list,

  // economy
  levyStory: (sum: number, treasury: number) => `The weekly levy brings ${coin(sum)} into the village treasury (now ${coin(treasury)}).`,
  reliefStory: (n: number, each: number) => `From the village treasury, ${n} of the poor receive ${coin(each)} and bread each.`,
  projectDone: (the: string, benefit: string) => `Done: ${the} is finished – ${benefit}.`,
  projectLabour: (a: string, b: string, labour: string) => `${a} and ${b} are toiling on the works: ${labour}.`,
  noHeirs: (dead: string, coins: number) => `${dead} leaves no heirs – ${coin(coins)} fall to the village treasury.`,
  estateSplit: (dead: string, coins: number, names: string[]) => `The estate of ${dead} (${coin(coins)}) is divided among ${listEn(names)}.`,
  inheritanceQuarrel: (x: string, y: string, dead: string | undefined, coins: number) => `Inheritance quarrel: ${x} and ${y} are squabbling ${dead ? `over the estate of ${dead}${coins ? ` (${coin(coins)})` : ""}` : "over the family farm"}. Each feels cheated.`,
  inheritanceWhy: " over the inheritance",
  boundaryStory: (a: string, b: string) => `Boundary dispute: ${a} and ${b} are quarrelling over who owns the field by the brook.`,
  boundaryWhy: " over the field by the brook",

  // fire
  firePrevented: (h: string) => `Fire in ${h}! The night watch raises the alarm in time – the flames are out before they reach the roof.`,
  fireMem: (lost: number) => `Our house has burned down. ${lost ? `${coin(lost)} went up in smoke.` : ""}`,
  fireHelpWalk: (h: string) => `rushes to the burning ${h}`,
  fireHelpDo: "hauls buckets of water to the fire",
  fireFleeWalk: "flees from the fire",
  fireFleeDo: "stares at the flames in disbelief",
  fireStory: (h: string, n: number) => `Fire! ${h} is in flames. ${n} neighbours form a bucket chain, but the house cannot be saved.`,
  fireNoHost: (h: string) => `Nobody takes in the family from the burnt-out ${h}. They find makeshift shelter at the inn.`,
  fireHostLage: (head: string, n: number, host: string, crowd: number) => `${head}'s house has burned down. The family (${n} people) is left without a roof. ${crowd} people already live in ${host}'s house.`,
  fireHostInstr: (host: string, head: string) => `Does ${host} take in ${head}'s family until the house is rebuilt?`,
  fireHostYes: "takes them in",
  fireHostNo: "declines",
  fireDeclinedMem: (host: string) => `${host} would not take us in after the fire.`,
  fireTakenMem: (host: string) => `${host} took us in after the fire.`,
  fireHosted: (host: string, head: string) => `${host} takes in ${head}'s homeless family.`,
  rebuilt: (h: string, pay: number) => `${h} has been rebuilt${pay ? ` – the village treasury chipped in ${coin(pay)}` : ""}. The family moves back into their home.`,

  // wolves
  wolvesStory: (w?: string) => `Wolves in the forest! ${w ? `${w} has seen a pack at the forest edge.` : "A pack is prowling along the forest edge."} Nobody likes fetching wood alone any more.`,
  wolvesGone: "The wolves have moved on. The forest is quiet again.",
  wolfAttackMem: "A wolf attacked me in the forest.",
  wolfAttackStory: (v: string, female: boolean) => `A wolf attacked ${v} in the forest! ${female ? "She" : "He"} made it back to the village, wounded.`,
  sheep: "In the night the wolves tore into the sheep.",
  huntWalk: "marches into the forest with spears",
  huntDo: "hunts the wolves",
  huntStory: (firsts: string[]) => `Wolf hunt: ${listEn(firsts)} head into the forest with spears and torches.`,
  huntWon: (hero: string) => `The wolf hunt was a success! ${hero} has slain the pack leader. The village celebrates its hunters.`,
  huntLost: (v: string) => `The wolf hunt has failed. ${v} was bitten, and the wolves are still out there.`,

  // flood
  millWheelMem: "The flood smashed the mill wheel.",
  floodWalk: "hurries to the river",
  floodDo: "shovels mud and stacks sandbags",
  floodRepair: " The village treasury pays 60 coins for the new mill wheel.",
  floodStory: (loss: number, repair: string) => `Flood! The river has burst its banks, fields are buried in mud, the mill wheel is smashed. ${loss} stores have spoiled.${repair}`,

  // traders
  tradersMem: (g: string, spend: number) => `Bought ${g} from the travelling traders (${coin(spend)}).`,
  tradersWalk: "hurries to the traders",
  tradersDo: "haggles with the foreign traders",
  tradersStory: (n: number, total: number, news: string) => `A band of traders halts on the village square: cloth, salt, spices and tools. ${n} people buy goods for ${coin(total)} in all. The traders tell us that ${news}.`,
  tradersEnvy: (p: string, rich: string) => `${p} watches enviously as ${rich} buys even more from the traders.`,
  tradersLeave: "The traders move on. At the inn they will talk for a long time about the news from afar.",

  // tax collector
  taxRefused: (brave?: string) => `The liege lord's tax collector arrives – but the village refuses to pay, as decided in council. ${brave ? `${brave} sends him off the village square.` : ""} He rides away empty-handed and scowling.`,
  taxCollected: (angryLord: boolean, total: number, angry?: string) => `${angryLord ? "The liege lord sends his tax collector with armed men – as punishment for the refusal, double is exacted" : "The liege lord's tax collector has arrived"}: ${coin(total)} leave the village.${angry ? ` ${angry} loudly curses the lords.` : ""}`,

  // preacher
  claims: {
    faithLow: "God does not dwell in churches of stone but in the heart of every single person",
    faithHigh: "the end of days is near and only strict faith can save us",
    sharing: "wealth is a sin and all goods belong to all",
    authority: "no lord and no priest stands between God and mankind",
    newBad: "everything new is the devil's work",
    newGood: "the world is full of wonders that we may explore",
    strangers: "all people are brothers and sisters",
  },
  preacherArrives: (p: string, claims: string[], pr?: string) => `A travelling preacher has arrived: ${p}. On the village square he proclaims that ${claims.join(", and that ")}.${pr ? ` Father ${pr} is outraged.` : ""}`,
  preacherWalk: "comes up the road as a travelling preacher",
  preacherDo: "preaches on the village square",
  preachWalk: "goes to preach",
  listenWalk: "wants to hear the travelling preacher",
  listenDo: "listens to the travelling preacher",
  preacherWhy: " over the true doctrine",
  sermonWhy: " over the sermons",
  preacherMoved: (a: string, p: string) => `${a} is deeply moved by the speeches of the travelling preacher ${p}.`,
  preacherContradicted: (f: string) => `${f} loudly contradicts the travelling preacher.`,
  preacherLeaves: (p: string) => `The travelling preacher ${p} moves on. His words remain behind in the village.`,
  departedMem: (a: string) => `${a} had to leave the village.`,

  // missing child
  lostWalk: "chases a butterfly",
  lostDo: "has got lost in the forest and is crying",
  searchWalk: (c: string) => `goes looking for ${c}`,
  searchDo: (c: string) => `calls for ${c} in the forest`,
  missingStory: (c: string, n: number) => `Uproar in the village: ${c} has not come home from playing! ${n} people are searching the forest and the riverbank.`,
  homeWalk: "is brought home",
  homeDo: "is hugged by the family",
  foundMem: (c: string) => `I found ${c} in the forest.`,
  foundWhere: ["shivering by the brook", "asleep under a fir tree", "frightened in an earth hollow", "scratched all over in a bramble thicket"],
  foundStory: (finder: string | undefined, c: string, night: boolean, where: string) => `Relief: ${finder ? `${finder} has found` : "Someone has found"} ${c} ${where}${night ? " after an anxious night" : ""}. The child is safe and sound.`,
  searchNight: (c: string, parents: string[]) => `Night is falling, and ${c} has still not been found. Torches burn all over the village, ${parents.length ? `${parents.join(" and ")} cannot sleep` : "nobody can sleep"}.`,

  // priest
  priestRetires: (n: string) => `Father ${n} has grown old and asks the bishop for a successor.`,
  priestGrumble: (g: string) => `${g} grumbles after the sermon: nobody ever heard such things under the old priest.`,
  oldPriestMem: "A new priest has taken over my parish.",
  newPriestWalk: "comes to the village as the new priest",
  newPriestDo: "takes possession of the church",
  newPriestWhy: (reason: PriestReason, old?: string) => reason === "alter" && old ? ` ${old} is retiring.` : reason === "abgesetzt" && old ? ` ${old} was removed by the village council.` : reason === "vakant" ? " The parish had been without a shepherd." : old ? ` ${old} steps down.` : "",
  newPriest: (p: string, label: string, why: string) => `A new priest has arrived: Father ${p}. He ${label}.${why}`,

  // village council
  pct: (v: number) => `${(v * 100).toLocaleString("en-GB")}%`,
  councilWalk: "goes to the council assembly",
  councilDo: "debates in the village council",
  qTax: (oldP: string, newP: string, up: boolean, treasury: number): QText => ({
    title: `Shall the weekly levy to the village treasury ${up ? "rise" : "fall"} from ${oldP} to ${newP}?`,
    yes: `The levy ${up ? "rises" : "falls"} to ${newP} a week`,
    no: `The levy stays at ${oldP}`,
    lage: `The village treasury holds ${coin(treasury)}.`,
  }),
  qReliefEnd: (treasury: number): QText => ({ title: "Shall the weekly relief for the poor be discontinued?", yes: "The relief is discontinued", no: "The relief stays", lage: `The treasury is almost empty (${coin(treasury)}).` }),
  qReliefStart: (treasury: number): QText => ({ title: "Shall the village treasury give the poorest bread and a few coins every week?", yes: "From now on there will be relief from the treasury", no: "No relief – everyone looks after themselves", lage: `Some in the village hardly have a coin. The treasury holds ${coin(treasury)}.` }),
  qStrangersBan: { title: "Shall strangers no longer be allowed to settle in the village?", yes: "Strangers will be turned away from now on", no: "Strangers may still stay", lage: "Some fear strangers, others need hands for the work." } as QText,
  qStrangersAllow: { title: "Shall strangers be allowed to settle in the village again?", yes: "Strangers may stay again", no: "Strangers remain shut out", lage: "The village is small and hands are lacking – but strangers bring strange customs." } as QText,
  qStay: (n: string | undefined, job: string | undefined): QText => ({
    title: `May ${n ?? "the stranger"} stay in the village?`,
    yes: `${n ?? "The stranger"} may stay`,
    no: `${n ?? "The stranger"} must move on`,
    lage: n ? `${n} (${job}) has just arrived and would like to settle.` : "",
  }),
  qBanish: (n: string | undefined, times: number): QText => ({
    title: `Shall ${n ?? "the thief"} be banished for repeated theft?`,
    yes: `${n ?? "The thief"} is banished`,
    no: `${n ?? "The thief"} gets another chance`,
    lage: n ? `${n} has already been caught stealing ${times} times.` : "",
  }),
  qWolfHunt: { title: "Shall the men and women of the village risk a wolf hunt?", yes: "The hunt is on tomorrow morning", no: "We wait until the wolves move on", lage: "Wolves are prowling along the forest edge; a hunt is dangerous." } as QText,
  qProject: (p: ProjectText, cost: number, treasury: number): QText => ({
    title: `Shall the village spend ${coin(cost)} from the treasury to ${p.what}?`,
    yes: `Building begins: ${p.name}`,
    no: `No money for the ${p.name}`,
    lage: `The village treasury holds ${coin(treasury)}. Benefit: ${p.benefit}.`,
  }),
  qRefuseEnd: { title: "Shall the village pay the liege lord his levy dutifully again?", yes: "We pay again", no: "We stay with the refusal", lage: "The liege lord might take revenge." } as QText,
  qRefuseStart: { title: "Shall the village refuse the levy to the tax collector next time?", yes: "Next time we refuse", no: "We pay what the lord demands", lage: "The liege lord might take by force what is due to him." } as QText,
  qExt: { title: "A petition to the village council", yes: "accepted", no: "rejected", lage: "" } as QText,
  qDepose: (n: string | undefined): QText => ({
    title: `Shall the bishop be asked to recall Father ${n ?? ""}?`,
    yes: "We ask for a new priest",
    no: "The priest stays",
    lage: n ? `Father ${n} has become the talk of the village.` : "",
  }),
  councilVoteInstr: (title: string, v: string) => `Question to the village council: ${title} Does ${v} vote in favour?`,
  councilVoteLage: (lage: string) => `Meeting of the village council. ${lage}`,
  councilVoteYes: (yes: string) => `in favour: ${yes}`,
  councilVoteNo: (no: string) => `against: ${no}`,
  councilCamps: (ly?: string, ln?: string) => ly && ln ? ` ${ly} argued mainly in favour, ${ln} against.` : ly ? ` Led by ${ly}.` : ln ? ` Led by ${ln}.` : "",
  councilResult: (title: string, pass: boolean, yes: number, no: number, camps: string, outcome: string, result: string) => `Village council: “${title}” – ${pass ? "passed" : "rejected"} by ${yes}:${no}.${camps} ${outcome}.${result ? " " + result : ""}`,
  councilVoteMem: (v: boolean, title: string) => `Voted ${v ? "for" : "against"} in the village council: ${title}`,
  councilWhy: " over the council's decision",
  projectStarts: (days: number) => `Work begins; it should be finished in about ${days} days.`,
  banished: (n: string) => `${n} is banished from the village and leaves with a bundle on their back.`,
};

const de: typeof en = {
  situation: "\nLage: ",
  list: listDe,
  priest: (n) => `Pfarrer ${n}`,
  stages: ["", "Kränkung", "Fehde", "Handgreiflichkeit", "Dorfgericht"],

  causeWolves: "von Wölfen gerissen",
  causeDrowned: "im Fluss ertrunken",

  outsideNews: [
    "im Süden sei ein neuer Herzog an der Macht, der hohe Zölle verlangt",
    "in der Stadt am Strom habe man eine Brücke ganz aus Stein gebaut",
    "jenseits der Berge sei ein Krieg ausgebrochen",
    "ein Schweifstern sei über dem Bistum gesehen worden – ein böses Omen",
    "in den Städten trage man jetzt Knöpfe statt Schnüre an den Kleidern",
    "im Nachbartal sei die Hälfte des Viehs an einer Seuche verendet",
    "der Bischof wolle alle Dorfpfarrer prüfen lassen",
    "in der Stadt lernten schon die Kinder der Handwerker das Lesen",
    "ein Müller im Westen mahle mit Windkraft statt mit Wasser",
    "auf den Märkten gebe es jetzt Pfeffer – teurer als Silber",
    "Räuber machten die Waldstraße nach Norden unsicher",
    "ein Wanderarzt heile das Fieber mit Weidenrinde",
  ],
  goods: ["ein Stück flandrisches Tuch", "einen Beutel Salz", "Pfeffer und Nelken", "ein Messer aus Stahl", "bunte Bänder", "einen Kupferkessel", "ein Gebetbuch", "Glasperlen", "einen neuen Pflug", "Wolle aus dem Süden"],
  doctrine: {
    streng: "predigt strenge Gottesfurcht, Gehorsam und Misstrauen gegen alles Neue",
    milde: "predigt Nächstenliebe, Offenheit für Fremde und Teilen mit den Armen",
    "aufgeklärt": "predigt, dass Gott auch durch Wissen und Neuerungen wirkt",
    "fleiß": "predigt Fleiß, Eigenverantwortung und Ordnung",
    armut: "predigt Armut und Demut und wettert gegen die Reichen und die Herren",
  },
  projects: {
    brunnen: { name: "neuer Brunnen", the: "Der neue Brunnen", what: "einen zweiten Brunnen graben", labour: "zweiten Brunnen graben", benefit: "sauberes Wasser – Seuchen klingen schneller ab" },
    kornspeicher: { name: "Kornspeicher", the: "Der Kornspeicher", what: "einen gemeinsamen Kornspeicher bauen", labour: "gemeinsamen Kornspeicher bauen", benefit: "weniger Verderb, Reserve bei Missernten" },
    bruecke: { name: "neue Brücke", the: "Die neue Brücke", what: "die Brücke über den Fluss neu bauen", labour: "Brücke über den Fluss neu bauen", benefit: "mehr Handel, weniger Schaden bei Hochwasser" },
    palisade: { name: "Palisade am Waldrand", the: "Die Palisade am Waldrand", what: "eine Palisade am Waldrand errichten", labour: "Palisade am Waldrand errichten", benefit: "Schutz vor Wölfen" },
  },

  strangerNotAllowed: (n) => `${n} darf nach dem Willen des Dorfrats nicht bleiben und zieht weiter.`,
  plagueOver: (pr) => `Die Seuche ist überstanden! ${pr ? `Pfarrer ${pr} hält einen Dankgottesdienst, ` : ""}das ganze Dorf atmet auf.`,
  granarySaves: "Der Kornspeicher rettet einen Teil der Vorräte – es hätte schlimmer kommen können.",

  slightStory: (x, y, why) => `${x} fühlt sich von ${y} gekränkt${why}.`,
  slightMem: (y, why) => `${y} hat mich gekränkt${why}.`,
  feudStory: (a, b, why, again) => again
    ? `Die Fehde zwischen ${a} und ${b} flammt wieder auf${why} – der Schwur vor dem Dorfgericht ist vergessen.`
    : `Zwischen ${a} und ${b} herrscht nun offene Fehde${why}. Sie gehen einander aus dem Weg.`,
  feudMem: (o) => `Ich liege in Fehde mit ${o}.`,
  brawlWalk: "stürmt wütend los",
  brawlDo: (o) => `gerät mit ${o} aneinander`,
  hurt: ["ein blaues Auge", "eine Platzwunde", "eine gebrochene Nase", "eine verstauchte Hand", "Prellungen"],
  brawlStory: (a, b, loser, hurt, tavern, why) =>
    `Handgreiflichkeit${tavern ? " vor dem " + tavern : ""}: ${a} und ${b} prügeln sich${why ? " – es ging" + why : ""}. ${loser} trägt ${hurt} davon.`,
  brawlMemLose: (win, hurt) => `${win} hat mich verprügelt (${hurt}).`,
  brawlMemWin: (lose) => `Habe mich mit ${lose} geprügelt.`,
  incidents: (y) => [`beschimpft ${y} auf offener Straße`, `spuckt vor ${y} aus`, `verbreitet üble Nachrede über ${y}`, `lässt ${y} vor allen Leuten stehen`],
  incidentStory: (x, what) => `${x} ${what}.`,
  reconLage: (hard, soft, why, mediator) => `${hard} liegt mit ${soft} in Fehde${why}.${mediator ? ` ${mediator} will vermitteln.` : ""}`,
  reconInstr: (hard, soft) => `Ist ${hard} bereit, sich mit ${soft} zu versöhnen?`,
  reconYes: "reicht die Hand",
  reconNo: "bleibt unversöhnlich",
  mediationFailed: (m, hard, soft) => `${m} versucht zwischen ${hard} und ${soft} zu vermitteln – vergeblich.`,
  reconMem: (y) => `Habe mich mit ${y} versöhnt.`,
  reconciled: (a, b, how, who) => {
    const hw = how === "time" ? "Die Zeit heilt alle Wunden:" : how === "hardship" ? "Das Unglück schweißt zusammen:" : how === "also" ? "Auch" : how === "priest" ? `Durch Vermittlung von Pfarrer ${who}` : how === "friend" ? `Auf Zureden von ${who}` : "Nach langem Groll";
    return `${hw.endsWith(":") ? `${hw} ${a} und ${b} reichen sich` : `${hw} reichen sich ${a} und ${b}`} die Hand – die Fehde ist beigelegt.`;
  },

  theftWhat: (hungry, baker, amount) => hungry ? (baker ? "Brot aus der Backstube" : "Vorräte aus der Speisekammer") : `${amount} Taler`,
  theftLage: (a, coins, hungry, v, vcoins, what) => `${a} ist arm (${coins} Taler) und ${hungry ? "hungrig" : "neidisch"}. Bei ${v} (${vcoins} Taler) liegt ${what} unbewacht herum. Es ist Abend, niemand scheint hinzusehen.`,
  theftInstr: (a, v) => `Widersteht ${a} der Versuchung, ${v} zu bestehlen?`,
  theftResist: "lässt die Finger davon",
  theftSteal: "stiehlt",
  theftResistMem: (v) => `Hätte beinahe bei ${v} gestohlen – habe es gelassen.`,
  sneakWalk: "schleicht durch die Dunkelheit",
  sneakDo: "versteckt etwas",
  caughtStory: (w, a, victim, what, wIsVictim, female) => wIsVictim
    ? `Diebstahl! ${victim} erwischt ${a} dabei, wie ${female ? "sie" : "er"} ${what} stehlen will.`
    : `Diebstahl! ${w} erwischt ${a} dabei, wie ${female ? "sie" : "er"} ${what} von ${victim} stehlen will.`,
  caughtMemVictim: (a) => `${a} wollte mich bestehlen!`,
  caughtMemThief: "Man hat mich beim Stehlen erwischt. Die Schande!",
  theftWhy: " wegen des Diebstahls",
  secretStory: (v, food, amount) => `Bei ${v} ${food ? "fehlen Vorräte" : `sind ${amount} Taler verschwunden`}. Vom Dieb fehlt jede Spur.`,
  suspectMem: (s) => `Jemand hat mich bestohlen. Ich habe ${s} im Verdacht.`,
  confession: (a, v, pr) => `${a} gesteht${pr ? ` nach einem Gespräch mit Pfarrer ${pr}` : ""}, ${v} bestohlen zu haben, und bittet um Vergebung.`,

  chair: (n, isPriest) => `Dorfgericht unter Vorsitz von ${isPriest ? "Pfarrer " : ""}${n}`,
  courtWalk: "geht zum Dorfgericht",
  courtDo: "steht vor dem Dorfgericht",
  feudVerdict: (chair, a, b, fine) => `${chair}: ${a} und ${b} müssen je ${fine} Taler Sühne in die Gemeinschaftskasse zahlen und schwören, Frieden zu halten.`,
  banishMotion: (chair, a) => `${chair}: ${a} ist nicht zum ersten Mal beim Stehlen erwischt worden. Der Dorfrat soll über eine Verbannung entscheiden.`,
  courtOpts: (fine, b) => ({
    strafe: `Buße von ${fine} Talern in die Gemeinschaftskasse`,
    pranger: "Einen Vormittag an den Pranger auf dem Dorfplatz",
    dienst: `Eine Woche Arbeitsdienst bei ${b ?? "der Gemeinde"}`,
  }) as Record<string, string>,
  verdictFine: (a, paid) => `${a} muss ${paid} Taler Buße in die Gemeinschaftskasse zahlen.`,
  verdictPillory: (a) => `${a} muss morgen einen Vormittag am Pranger stehen.`,
  verdictService: (a, b) => `${a} muss eine Woche lang ${b ? `bei ${b}` : "für die Gemeinde"} Arbeitsdienst leisten.`,
  verdictMem: (opt) => `Das Dorfgericht hat mich verurteilt: ${opt}.`,
  courtLage: (head, a, b, repeat, coins) => `${head} leitet das Dorfgericht. ${a} wurde beim Stehlen bei ${b ?? "jemandem"} erwischt (${repeat ? "wiederholtes" : "erstes"} Vergehen, besitzt ${coins} Taler).`,
  courtInstr: (head) => `Welche Strafe verhängt ${head}?`,
  pilloryWalk: "wird zum Pranger geführt",
  pilloryDo: "steht am Pranger",
  pilloryStory: (a) => `${a} steht am Pranger auf dem Dorfplatz. Kinder werfen faules Obst.`,

  standInjured: "verletzt",
  standCaught: (n) => `${n}× beim Stehlen erwischt`,
  standPreacher: "Wanderprediger",
  repWord: { high: "sehr angesehen", good: "angesehen", bad: "verrufen", doubtful: "zweifelhaft" },
  repLine: (word, v) => `Ruf im Dorf: ${word} (${v})`,
  feudsLine: (list) => "in Fehde mit " + list,

  levyStory: (sum, treasury) => `Die Wochenabgabe bringt ${sum} Taler in die Gemeinschaftskasse (jetzt ${treasury} Taler).`,
  reliefStory: (n, each) => `Aus der Gemeinschaftskasse bekommen ${n} Arme je ${each} Taler und Brot.`,
  projectDone: (the, benefit) => `Geschafft: ${the} ist fertig – ${benefit}.`,
  projectLabour: (a, b, labour) => `${a} und ${b} schuften am Bau: ${labour}.`,
  noHeirs: (dead, coins) => `${dead} hinterlässt keine Erben – ${coins} Taler fallen an die Gemeinschaftskasse.`,
  estateSplit: (dead, coins, names) => `Das Erbe von ${dead} (${coins} Taler) wird unter ${listDe(names)} aufgeteilt.`,
  inheritanceQuarrel: (x, y, dead, coins) => `Erbstreit: ${x} und ${y} streiten ${dead ? `um das Erbe von ${dead}${coins ? ` (${coins} Taler)` : ""}` : "um den Hof der Familie"}. Jeder fühlt sich übervorteilt.`,
  inheritanceWhy: " um das Erbe",
  boundaryStory: (a, b) => `Grenzstreit: ${a} und ${b} streiten, wem der Acker am Bach gehört.`,
  boundaryWhy: " um den Acker am Bach",

  firePrevented: (h) => `Feuer in ${h}! Die Nachtwache schlägt rechtzeitig Alarm – die Flammen sind gelöscht, bevor sie das Dach erreichen.`,
  fireMem: (lost) => `Unser Haus ist abgebrannt. ${lost ? `${lost} Taler sind verbrannt.` : ""}`,
  fireHelpWalk: (h) => `eilt zum brennenden ${h}`,
  fireHelpDo: "schleppt Wassereimer zum Feuer",
  fireFleeWalk: "flieht aus dem Feuer",
  fireFleeDo: "starrt fassungslos in die Flammen",
  fireStory: (h, n) => `Feuer! ${h} steht in Flammen. ${n} Nachbarn bilden eine Eimerkette, doch das Haus ist nicht zu retten.`,
  fireNoHost: (h) => `Niemand nimmt die Familie aus dem abgebrannten ${h} auf. Sie kommen notdürftig im Gasthaus unter.`,
  fireHostLage: (head, n, host, crowd) => `Das Haus von ${head} ist abgebrannt. Die Familie (${n} Personen) steht ohne Dach da. Im Haus von ${host} wohnen schon ${crowd} Leute.`,
  fireHostInstr: (host, head) => `Nimmt ${host} die Familie von ${head} bei sich auf, bis das Haus wieder steht?`,
  fireHostYes: "nimmt sie auf",
  fireHostNo: "lehnt ab",
  fireDeclinedMem: (host) => `${host} wollte uns nach dem Brand nicht aufnehmen.`,
  fireTakenMem: (host) => `${host} hat uns nach dem Brand aufgenommen.`,
  fireHosted: (host, head) => `${host} nimmt die obdachlose Familie von ${head} bei sich auf.`,
  rebuilt: (h, pay) => `${h} ist wieder aufgebaut${pay ? ` – die Gemeinschaftskasse gab ${pay} Taler dazu` : ""}. Die Familie zieht zurück in ihr Heim.`,

  wolvesStory: (w) => `Wölfe im Wald! ${w ? `${w} hat ein Rudel am Waldrand gesehen.` : "Ein Rudel streift am Waldrand umher."} Niemand geht mehr gern allein Holz holen.`,
  wolvesGone: "Die Wölfe sind weitergezogen. Im Wald ist es wieder still.",
  wolfAttackMem: "Ein Wolf hat mich im Wald angefallen.",
  wolfAttackStory: (v, female) => `Ein Wolf hat ${v} im Wald angefallen! ${female ? "Sie" : "Er"} konnte sich verletzt ins Dorf retten.`,
  sheep: "In der Nacht haben die Wölfe Schafe gerissen.",
  huntWalk: "zieht mit Spießen in den Wald",
  huntDo: "jagt die Wölfe",
  huntStory: (firsts) => `Wolfsjagd: ${listDe(firsts)} ziehen mit Spießen und Fackeln in den Wald.`,
  huntWon: (hero) => `Die Wolfsjagd war erfolgreich! ${hero} hat den Leitwolf erlegt. Das Dorf feiert seine Jäger.`,
  huntLost: (v) => `Die Wolfsjagd ist gescheitert. ${v} wurde gebissen, die Wölfe sind noch da.`,

  millWheelMem: "Das Hochwasser hat das Mühlrad zerschlagen.",
  floodWalk: "eilt zum Fluss",
  floodDo: "schaufelt Schlamm und stapelt Sandsäcke",
  floodRepair: " Die Gemeinschaftskasse zahlt 60 Taler für das neue Mühlrad.",
  floodStory: (loss, repair) => `Hochwasser! Der Fluss ist über die Ufer getreten, Felder sind verschlammt, das Mühlrad ist zerschlagen. ${loss} Vorräte sind verdorben.${repair}`,

  tradersMem: (g, spend) => `Habe beim Händlerzug ${g} gekauft (${spend} Taler).`,
  tradersWalk: "eilt zu den Händlern",
  tradersDo: "feilscht mit den fremden Händlern",
  tradersStory: (n, total, news) => `Ein Händlerzug macht auf dem Dorfplatz Halt: Tuch, Salz, Gewürze und Werkzeug. ${n} Leute kaufen für zusammen ${total} Taler ein. Die Händler erzählen, ${news}.`,
  tradersEnvy: (p, rich) => `${p} sieht neidisch zu, wie ${rich} den Händlern noch mehr abkauft.`,
  tradersLeave: "Der Händlerzug zieht weiter. Im Gasthaus wird noch lange über die Neuigkeiten aus der Fremde geredet.",

  taxRefused: (brave) => `Der Steuereintreiber des Grundherrn kommt – doch das Dorf verweigert, wie im Rat beschlossen, die Abgabe. ${brave ? `${brave} weist ihn vom Dorfplatz.` : ""} Er reitet mit leeren Händen und finsterer Miene davon.`,
  taxCollected: (angryLord, total, angry) => `${angryLord ? "Der Grundherr schickt den Steuereintreiber mit bewaffneten Knechten – zur Strafe für die Verweigerung wird doppelt eingetrieben" : "Der Steuereintreiber des Grundherrn ist da"}: ${total} Taler verlassen das Dorf.${angry ? ` ${angry} verflucht laut die Herren.` : ""}`,

  claims: {
    faithLow: "Gott wohne nicht in Kirchen aus Stein, sondern im Herzen jedes Einzelnen",
    faithHigh: "das Ende der Zeiten sei nah und nur strenger Glaube rette",
    sharing: "Reichtum sei Sünde und alles Gut gehöre allen",
    authority: "kein Herr und kein Pfarrer stehe zwischen Gott und den Menschen",
    newBad: "alles Neue sei Teufelswerk",
    newGood: "die Welt sei voller Wunder, die man erforschen dürfe",
    strangers: "alle Menschen seien Brüder und Schwestern",
  },
  preacherArrives: (p, claims, pr) => `Ein Wanderprediger ist gekommen: ${p}. Auf dem Dorfplatz verkündet er, ${claims.join(", und ")}.${pr ? ` Pfarrer ${pr} ist empört.` : ""}`,
  preacherWalk: "kommt als Wanderprediger die Straße herauf",
  preacherDo: "predigt auf dem Dorfplatz",
  preachWalk: "geht predigen",
  listenWalk: "will den Wanderprediger hören",
  listenDo: "lauscht dem Wanderprediger",
  preacherWhy: " über die rechte Lehre",
  sermonWhy: " über die Predigten",
  preacherMoved: (a, p) => `${a} ist von den Reden des Wanderpredigers ${p} tief ergriffen.`,
  preacherContradicted: (f) => `${f} widerspricht dem Wanderprediger lautstark.`,
  preacherLeaves: (p) => `Der Wanderprediger ${p} zieht weiter. Seine Worte bleiben im Dorf zurück.`,
  departedMem: (a) => `${a} musste das Dorf verlassen.`,

  lostWalk: "läuft einem Schmetterling hinterher",
  lostDo: "hat sich im Wald verirrt und weint",
  searchWalk: (c) => `sucht nach ${c}`,
  searchDo: (c) => `ruft im Wald nach ${c}`,
  missingStory: (c, n) => `Aufregung im Dorf: ${c} ist vom Spielen nicht heimgekehrt! ${n} Leute suchen Wald und Flussufer ab.`,
  homeWalk: "wird nach Hause gebracht",
  homeDo: "wird von der Familie umarmt",
  foundMem: (c) => `Habe ${c} im Wald gefunden.`,
  foundWhere: ["frierend am Bach", "schlafend unter einer Tanne", "verängstigt in einer Erdhöhle", "zerkratzt im Brombeergestrüpp"],
  foundStory: (finder, c, night, where) => `Erleichterung: ${finder ? `${finder} hat` : "Man hat"} ${c} ${night ? "nach einer bangen Nacht " : ""}${where} gefunden. Das Kind ist wohlauf.`,
  searchNight: (c, parents) => `Die Nacht bricht herein, und ${c} ist noch immer nicht gefunden. Im Dorf brennen die Fackeln, ${parents.length ? `${parents.join(" und ")} finden keinen Schlaf` : "niemand findet Schlaf"}.`,

  priestRetires: (n) => `Pfarrer ${n} ist alt geworden und bittet den Bischof um einen Nachfolger.`,
  priestGrumble: (g) => `${g} murrt nach der Predigt: Unter dem alten Pfarrer habe man so etwas nicht gehört.`,
  oldPriestMem: "Ein neuer Pfarrer hat meine Gemeinde übernommen.",
  newPriestWalk: "kommt als neuer Pfarrer ins Dorf",
  newPriestDo: "nimmt die Kirche in Besitz",
  newPriestWhy: (reason, old) => reason === "alter" && old ? ` ${old} geht in den Ruhestand.` : reason === "abgesetzt" && old ? ` ${old} wurde vom Dorfrat abgesetzt.` : reason === "vakant" ? " Die Gemeinde war ohne Hirten." : old ? ` ${old} tritt ab.` : "",
  newPriest: (p, label, why) => `Ein neuer Pfarrer ist da: ${p}. Er ${label}.${why}`,

  pct: (v) => `${(v * 100).toLocaleString("de-DE")} %`,
  councilWalk: "geht zur Ratsversammlung",
  councilDo: "debattiert im Dorfrat",
  qTax: (oldP, newP, up, treasury) => ({
    title: `Soll die Wochenabgabe an die Gemeinschaftskasse von ${oldP} auf ${newP} ${up ? "steigen" : "sinken"}?`,
    yes: `Die Abgabe ${up ? "steigt" : "sinkt"} auf ${newP} pro Woche`,
    no: `Die Abgabe bleibt bei ${oldP}`,
    lage: `In der Gemeinschaftskasse liegen ${treasury} Taler.`,
  }),
  qReliefEnd: (treasury) => ({ title: "Soll die wöchentliche Armenhilfe eingestellt werden?", yes: "Die Armenhilfe wird eingestellt", no: "Die Armenhilfe bleibt", lage: `Die Kasse ist fast leer (${treasury} Taler).` }),
  qReliefStart: (treasury) => ({ title: "Soll die Gemeinschaftskasse jede Woche den Ärmsten Brot und ein paar Taler geben?", yes: "Ab jetzt gibt es Armenhilfe aus der Kasse", no: "Keine Armenhilfe – jeder sorgt für sich", lage: `Einige im Dorf haben kaum einen Taler. In der Kasse liegen ${treasury} Taler.` }),
  qStrangersBan: { title: "Sollen Fremde sich künftig nicht mehr im Dorf niederlassen dürfen?", yes: "Fremde werden künftig abgewiesen", no: "Fremde dürfen weiterhin bleiben", lage: "Manche fürchten die Fremden, andere brauchen Hände für die Arbeit." },
  qStrangersAllow: { title: "Sollen Fremde sich wieder im Dorf niederlassen dürfen?", yes: "Fremde dürfen wieder bleiben", no: "Fremde bleiben ausgesperrt", lage: "Das Dorf ist klein, es fehlen Hände – doch Fremde bringen fremde Sitten." },
  qStay: (n, job) => ({
    title: `Darf ${n ?? "der Fremde"} im Dorf bleiben?`,
    yes: `${n ?? "Der Fremde"} darf bleiben`,
    no: `${n ?? "Der Fremde"} muss weiterziehen`,
    lage: n ? `${n} (${job}) ist neu angekommen und möchte sich niederlassen.` : "",
  }),
  qBanish: (n, times) => ({
    title: `Soll ${n ?? "der Dieb"} wegen wiederholten Diebstahls verbannt werden?`,
    yes: `${n ?? "Der Dieb"} wird verbannt`,
    no: `${n ?? "Der Dieb"} bekommt noch eine Chance`,
    lage: n ? `${n} wurde schon ${times}-mal beim Stehlen erwischt.` : "",
  }),
  qWolfHunt: { title: "Sollen die Männer und Frauen des Dorfes eine Wolfsjagd wagen?", yes: "Morgen früh wird gejagt", no: "Man wartet, bis die Wölfe weiterziehen", lage: "Wölfe streifen am Waldrand umher; eine Jagd ist gefährlich." },
  qProject: (p, cost, treasury) => ({
    title: `Soll das Dorf aus der Gemeinschaftskasse ${p.what} (${cost} Taler)?`,
    yes: `Es wird gebaut: ${p.name}`,
    no: `Kein Geld für ${p.name}`,
    lage: `In der Gemeinschaftskasse liegen ${treasury} Taler. Nutzen: ${p.benefit}.`,
  }),
  qRefuseEnd: { title: "Soll das Dorf dem Grundherrn wieder brav seine Abgabe zahlen?", yes: "Man zahlt wieder", no: "Man bleibt bei der Verweigerung", lage: "Der Grundherr könnte sich rächen." },
  qRefuseStart: { title: "Soll das Dorf dem Steuereintreiber beim nächsten Mal die Abgabe verweigern?", yes: "Beim nächsten Mal wird verweigert", no: "Man zahlt, was der Herr verlangt", lage: "Der Grundherr könnte sich mit Gewalt holen, was ihm zusteht." },
  qExt: { title: "Eine Eingabe an den Dorfrat", yes: "angenommen", no: "abgelehnt", lage: "" },
  qDepose: (n) => ({
    title: `Soll der Bischof gebeten werden, Pfarrer ${n ?? ""} abzuberufen?`,
    yes: "Man bittet um einen neuen Pfarrer",
    no: "Der Pfarrer bleibt",
    lage: n ? `Pfarrer ${n} ist ins Gerede gekommen.` : "",
  }),
  councilVoteInstr: (title, v) => `Frage an den Dorfrat: ${title} Stimmt ${v} dafür?`,
  councilVoteLage: (lage) => `Versammlung des Dorfrats. ${lage}`,
  councilVoteYes: (yes) => `dafür: ${yes}`,
  councilVoteNo: (no) => `dagegen: ${no}`,
  councilCamps: (ly, ln) => ly && ln ? ` Dafür warb vor allem ${ly}, dagegen ${ln}.` : ly ? ` Angeführt von ${ly}.` : ln ? ` Angeführt von ${ln}.` : "",
  councilResult: (title, pass, yes, no, camps, outcome, result) => `Dorfrat: „${title}“ – ${pass ? "angenommen" : "abgelehnt"} mit ${yes}:${no}.${camps} ${outcome}.${result ? " " + result : ""}`,
  councilVoteMem: (v, title) => `Im Dorfrat ${v ? "dafür" : "dagegen"} gestimmt: ${title}`,
  councilWhy: " wegen des Ratsbeschlusses",
  projectStarts: (days) => `Die Arbeit beginnt; in etwa ${days} Tagen soll es fertig sein.`,
  banished: (n) => `${n} wird aus dem Dorf verbannt und zieht mit einem Bündel auf dem Rücken davon.`,
};

export const T = tx({ en, de });
