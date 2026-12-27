// Housing texts (server/wohnen.ts), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  /** name of each housing level (1..4) */
  stufe: { 1: "hut", 2: "timber-frame house", 3: "burgher house", 4: "town house" } as Record<number, string>,
  /** supply needs of the higher levels */
  needs: {
    brot: "Bread & a varied diet", kirche: "Church nearby",
    markt: "Market with a merchant", schule: "School with a teacher", tuch: "Clothing (cloth)", wirtshaus: "Tavern",
    brunnen: "Well nearby", heiler: "Healer", ordnung: "Order (night watch)",
  } as Record<string, string>,
  /** building materials */
  goods: { holz: "Wood", bretter: "Planks", stein: "Stones", naegel: "Nails", ziegel: "Bricks", kalk: "Lime", glas: "Glass", eisen: "Iron" } as Record<string, string>,
  siteName: (name: string) => `${name} building site`,
  siteGoes: (name: string) => `goes to the building site of ${name}`,
  siteOwn: "goes to the family's own building site",
  siteHelp: (owner: string) => `helps ${owner} with the building`,
  siteCarpenter: (name: string) => `does carpentry at the building site of ${name}`,
  siteDo: (verb: string, name: string) => `${verb} (${name})`,
  buildVerbs: {
    foundation: "digs out the foundation", frame: "raises the timber frame", roof: "lays the roof", finish: "fits windows and doors",
    upperStorey: "lays bricks for the new storey", extension: "carpents on the extension", repair: "repairs walls and roof",
  },
  siteHelpStory: (name: string, site: string) => `${name} lends a hand at the building site of ${site}.`,
  waitingFor: (goods: string) => `waiting for ${goods.toLowerCase()}`,

  moveInStory: (names: string, multi: boolean, house: string) => `${names} ${multi ? "move" : "moves"} into the vacant ${house}.`,
  roomMem: (house: string) => `Moved into a room in ${house}.`,
  namesPair: (a: string, b: string) => `${a} and ${b}`,
  namesFamily: (first: string, sur: string, sex: string) => `${first} ${sur} and ${sex === "f" ? "her" : "his"} family`,
  downgrade: (name: string, st: number, needs: string[]) => `${name} has run down: the ${en.stufe[st]} has become a ${en.stufe[st - 1]} again${needs.length ? ` – it lacks ${needs.join(", ").toLowerCase()}` : ""}.`,
  logDown: (st: number) => `Downgraded to a ${en.stufe[st]}`,
  logBuilt: (st: number) => `built as a ${en.stufe[st]}`,
  logExtended: (st: number) => `extended to a ${en.stufe[st]}`,
  logRepaired: "repaired",
  quarrelMem: (other: string, house: string) => `Quarrel with ${other} – it is far too cramped in ${house}.`,
  quarrelWhat: ["over the place by the hearth", "over the sleeping places", "over the last blanket", "because of the children's noise", "over the place at the table"],
  quarrelStory: (house: string, n: number, cap: number, a: string, o: string, what: string) => `In overcrowded ${house} (${n} people in ${cap} places), ${a} and ${o} are quarrelling ${what}.`,

  optHut: (cost: number, cap: number) => `Build a simple hut (${cost} coins, quick to finish, ${cap} places)`,
  optHouse: (cost: number, cap: number) => `Build a timber-frame house (${cost} coins, ${cap} places)`,
  optCouncil: "Ask the village council for help with the building",
  optWait: "Wait a while longer and squeeze together",
  optLeave: "Leave the village and start anew elsewhere",
  waitMem: "We are squeezing together – for a house of our own it is not enough yet.",
  askWhy: (kind: "gast" | "erwachsen" | "eng", from: string, multi: boolean) =>
    kind === "gast" ? `lives without a home of their own in ${from}`
      : kind === "erwachsen" ? `is grown up and still lives in the overcrowded parental home, ${from}`
        : `lives cramped in ${from} with ${multi ? "the family" : "others"}`,
  askPrompt: (name: string, why: string, n: number, coins: number, sex: string) => `${name} ${why} (${n} ${n > 1 ? "people" : "person"}, ${coins} coins in savings). What does ${sex === "f" ? "she" : "he"} do?`,
  councilYes: (names: string) => `The village council grants money from the common purse: a hut is being built for ${names}. Neighbours want to lend a hand.`,
  councilNo: "The village council did not help us with building our house.",
  leaveWhy: ["to look for work in the town", "to clear land in the neighbouring valley", "to stay with relatives in the south", "to settle where there is still room"],
  leaveOne: (name: string, why: string) => `${name} cannot find a place to live in the village and moves away ${why}.`,
  leaveMany: (names: string, big: boolean, why: string) => `${names} ${big ? "load their belongings onto a cart and move away" : "move away"} ${why} – there is no room left for them in the village.`,
  leaveMem: "I am leaving the village, there is no room here.",
  leftMem: (name: string) => `${name} has moved away.`,
  leaveWalk: "moves away with bag and baggage – there is no room in the village",
  leaveDo: "waves one last time",

  startStory: (names: string, multi: boolean, ziel: number) => `${names} ${multi ? "begin" : "begins"} building ${ziel === 1 ? "a hut" : "a timber-frame house"}. The first stakes are in the ground.`,
  startMem: (ziel: number) => `We are building ${ziel === 1 ? "a hut" : "a house of our own"}!`,

  optRenovate: (cost: number) => `Repair the dilapidated house (${cost} coins)`,
  optExtend: (st: number, cost: number, cap: number) => `Extend it to a ${en.stufe[st]} (${cost} coins, then ${cap} places)`,
  optNothing: "Rather save up and do nothing",
  upPrompt: (head: string, house: string, st: number, n: number, cap: number, cond: number, coins: number) => `${head} lives in ${house} (${en.stufe[st]}, ${n} residents in ${cap} places, condition ${cond} %). The household has ${coins} coins. What does the family do?`,
  extendStory: (house: string, head: string, st: number, council: boolean) => `Scaffolding stands at ${house}: ${head} is having it extended to a ${en.stufe[st]}${council ? " – the village council contributes money" : ""}.`,
  renovateStory: (house: string) => `The dilapidated ${house} is being repaired.`,
  buyOutside: (newBuild: boolean, name: string, goods: string) => `${goods.charAt(0).toUpperCase()}${goods.slice(1).toLowerCase()} ${goods.includes(",") ? "are" : "is"} being bought at a high price from merchants in the surrounding country for ${newBuild ? "the building of" : "the extension of"} ${name}.`,
  abandoned: (name: string) => `Work on ${name} is abandoned – there is a lack of material.`,

  toppingOut: (name: string, ziel: number, moving: boolean, owner?: string) => `Topping-out feast! ${name} is finished${ziel === 1 ? " – a plain hut, but a roof of their own" : ""}. ${moving ? `${owner ?? "The family"} moves in.` : ""}`,
  movedInMem: (st: number) => `We have moved into our new ${en.stufe[st]}!`,
  nowMem: (st: number) => `Our house is now a ${en.stufe[st]}.`,
  nowStory: (name: string, st: number, cap: number) => `${name} is now a ${en.stufe[st]} with room for ${cap} people.`,

  detailNoHome: (house: string) => `without a home of their own (${house})`,
  detail: (st: number, n: number, cap: number, site?: { name: string; pct: number }) => `${en.stufe[st]!.replace(/^./, (c) => c.toUpperCase())} · ${n}/${cap} places${n > cap ? " · overcrowded" : ""}${site ? ` · building ${site.name} (${site.pct} %)` : ""}`,
};

const de: typeof en = {
  stufe: { 1: "Hütte", 2: "Fachwerkhaus", 3: "Bürgerhaus", 4: "Stadthaus" },
  needs: {
    brot: "Brot & abwechslungsreiche Kost", kirche: "Kirche in der Nähe",
    markt: "Markt mit Händler", schule: "Schule mit Lehrer", tuch: "Kleidung (Tuch)", wirtshaus: "Wirtshaus",
    brunnen: "Brunnen in der Nähe", heiler: "Heiler(in)", ordnung: "Ordnung (Nachtwache)",
  },
  goods: { holz: "Holz", bretter: "Bretter", stein: "Steine", naegel: "Nägel", ziegel: "Ziegel", kalk: "Kalk", glas: "Glas", eisen: "Eisen" },
  siteName: (name) => `Baustelle ${name}`,
  siteGoes: (name) => `geht zur Baustelle ${name}`,
  siteOwn: "geht zur eigenen Baustelle",
  siteHelp: (owner) => `hilft ${owner} beim Bauen`,
  siteCarpenter: (name) => `zimmert auf der Baustelle ${name}`,
  siteDo: (verb, name) => `${verb} (${name})`,
  buildVerbs: {
    foundation: "hebt das Fundament aus", frame: "richtet das Fachwerk auf", roof: "deckt das Dach", finish: "setzt Fenster und Tür ein",
    upperStorey: "mauert am neuen Stockwerk", extension: "zimmert am Ausbau", repair: "bessert Wände und Dach aus",
  },
  siteHelpStory: (name, site) => `${name} packt auf der Baustelle von ${site} mit an.`,
  waitingFor: (goods) => `wartet auf ${goods}`,

  moveInStory: (names, multi, house) => `${names} ${multi ? "ziehen" : "zieht"} ins leerstehende ${house}.`,
  roomMem: (house) => `Habe eine Kammer im ${house} bezogen.`,
  namesPair: (a, b) => `${a} und ${b}`,
  namesFamily: (first, sur, sex) => `${first} ${sur} und ${sex === "f" ? "ihr" : "sein"}e Familie`,
  downgrade: (name, st, needs) => `${name} ist heruntergekommen: aus dem ${de.stufe[st]} ist wieder ein${st - 1 === 1 ? "e" : ""} ${de.stufe[st - 1]} geworden${needs.length ? ` – es fehlt an ${needs.join(", ")}` : ""}.`,
  logDown: (st) => `Abstieg zum ${de.stufe[st]}`,
  logBuilt: (st) => `als ${de.stufe[st]} erbaut`,
  logExtended: (st) => `zum ${de.stufe[st]} ausgebaut`,
  logRepaired: "instand gesetzt",
  quarrelMem: (other, house) => `Streit mit ${other} – im ${house} ist es viel zu eng.`,
  quarrelWhat: ["um den Platz am Herd", "um die Schlafstellen", "um die letzte Decke", "wegen des Lärms der Kinder", "um den Platz am Tisch"],
  quarrelStory: (house, n, cap, a, o, what) => `Im überfüllten ${house} (${n} Leute auf ${cap} Plätzen) streiten ${a} und ${o} ${what}.`,

  optHut: (cost, cap) => `Eine einfache Hütte bauen (${cost} Taler, schnell fertig, ${cap} Plätze)`,
  optHouse: (cost, cap) => `Ein Fachwerkhaus bauen (${cost} Taler, ${cap} Plätze)`,
  optCouncil: "Den Dorfrat um Hilfe beim Bau bitten",
  optWait: "Noch abwarten und eng zusammenrücken",
  optLeave: "Das Dorf verlassen und anderswo neu anfangen",
  waitMem: "Wir rücken zusammen – für ein eigenes Haus reicht es noch nicht.",
  askWhy: (kind, from, multi) =>
    kind === "gast" ? `wohnt ohne eigenes Zuhause im ${from}`
      : kind === "erwachsen" ? `ist erwachsen und wohnt noch im überfüllten Elternhaus ${from}`
        : `lebt mit ${multi ? "der Familie" : "anderen"} beengt im ${from}`,
  askPrompt: (name, why, n, coins, sex) => `${name} ${why} (${n} Person${n > 1 ? "en" : ""}, ${coins} Taler Erspartes). Was tut ${sex === "f" ? "sie" : "er"}?`,
  councilYes: (names) => `Der Dorfrat bewilligt Geld aus der Gemeindekasse: Für ${names} wird eine Hütte gebaut. Nachbarn wollen mit anpacken.`,
  councilNo: "Der Dorfrat hat uns beim Hausbau nicht geholfen.",
  leaveWhy: ["in der Stadt Arbeit zu suchen", "im Nachbartal Land zu roden", "bei Verwandten im Süden unterzukommen", "dort zu siedeln, wo es noch Platz gibt"],
  leaveOne: (name, why) => `${name} findet im Dorf keinen Platz zum Wohnen und zieht fort, um ${why}.`,
  leaveMany: (names, big, why) => `${names} ${big ? "packen ihre Habe auf einen Karren und ziehen fort" : "ziehen fort"}, um ${why} – im Dorf ist kein Platz mehr für sie.`,
  leaveMem: "Ich verlasse das Dorf, hier ist kein Platz.",
  leftMem: (name) => `${name} ist fortgezogen.`,
  leaveWalk: "zieht mit Sack und Pack fort – im Dorf ist kein Platz",
  leaveDo: "winkt ein letztes Mal",

  startStory: (names, multi, ziel) => `${names} ${multi ? "beginnen" : "beginnt"} mit dem Bau ${ziel === 1 ? "einer Hütte" : "eines Fachwerkhauses"}. Die ersten Pflöcke stecken im Boden.`,
  startMem: (ziel) => `Wir bauen ${ziel === 1 ? "eine Hütte" : "ein eigenes Haus"}!`,

  optRenovate: (cost) => `Das baufällige Haus instand setzen (${cost} Taler)`,
  optExtend: (st, cost, cap) => `Zum ${de.stufe[st]} ausbauen (${cost} Taler, dann ${cap} Plätze)`,
  optNothing: "Lieber sparen und nichts tun",
  upPrompt: (head, house, st, n, cap, cond, coins) => `${head} wohnt im ${house} (${de.stufe[st]}, ${n} Bewohner auf ${cap} Plätzen, Zustand ${cond} %). Der Haushalt hat ${coins} Taler. Was tut die Familie?`,
  extendStory: (house, head, st, council) => `Am ${house} steht ein Gerüst: ${head} lässt es zum ${de.stufe[st]} ausbauen${council ? " – der Dorfrat gibt Geld dazu" : ""}.`,
  renovateStory: (house) => `Das baufällige ${house} wird instand gesetzt.`,
  buyOutside: (newBuild, name, goods) => `Für ${newBuild ? "die Baustelle " + name : "den Ausbau von " + name} wird ${goods} teuer bei Händlern aus dem Umland gekauft.`,
  abandoned: (name) => `Die Arbeiten an ${name} werden aufgegeben – es fehlt an Material.`,

  toppingOut: (name, ziel, moving, owner) => `Richtfest! ${name} ist fertig${ziel === 1 ? " – eine schlichte Hütte, aber ein eigenes Dach" : ""}. ${moving ? `${owner ?? "Die Familie"} zieht ein.` : ""}`,
  movedInMem: (st) => `Wir sind in unser neues ${de.stufe[st]} gezogen!`,
  nowMem: (st) => `Unser Haus ist jetzt ein ${de.stufe[st]}.`,
  nowStory: (name, st, cap) => `${name} ist jetzt ein ${de.stufe[st]} mit Platz für ${cap} Leute.`,

  detailNoHome: (house) => `ohne eigenes Zuhause (${house})`,
  detail: (st, n, cap, site) => `${de.stufe[st]} · ${n}/${cap} Plätze${n > cap ? " · überfüllt" : ""}${site ? ` · baut an ${site.name} (${site.pct} %)` : ""}`,
};

export const T = tx({ en, de });
