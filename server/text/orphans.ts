// Texts of server/orphans.ts (children without an adult): council motion, chronicle and memory lines, per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  motion: {
    title: (kids: string, who: string) => `Should ${who} take in ${kids}?`,
    yes: (who: string) => `Yes, ${who} takes them in`,
    no: "No, someone else",
    lage: (n: number) => `${n === 1 ? "One child" : `${n} children`} with no parent and no adult in the house.`,
  },
  placed: (who: string, kids: string) => `${who} takes in ${kids}.`,
  tookMem: (kids: string) => `I took in ${kids}.`,
  tookInMem: (who: string) => `${who} took me in.`,
  backMem: (who: string) => `I live with ${who} again.`,
  inn: (kids: string) => `No one would take in ${kids}. They went to the inn.`,
  rejectedNext: (who: string) => `The council did not want ${who}. Another name is put forward.`,
};

const de: typeof en = {
  motion: {
    title: (kids, who) => `Soll ${who} ${kids} aufnehmen?`,
    yes: (who) => `Ja, ${who} nimmt sie auf`,
    no: "Nein, jemand anderes",
    lage: (n) => `${n === 1 ? "Ein Kind" : `${n} Kinder`} ohne Eltern und ohne Erwachsenen im Haus.`,
  },
  placed: (who, kids) => `${who} nimmt ${kids} auf.`,
  tookMem: (kids) => `Ich habe ${kids} aufgenommen.`,
  tookInMem: (who) => `${who} hat mich aufgenommen.`,
  backMem: (who) => `Ich wohne wieder bei ${who}.`,
  inn: (kids) => `Niemand wollte ${kids} aufnehmen. Sie zogen ins Wirtshaus.`,
  rejectedNext: (who) => `Der Dorfrat wollte ${who} nicht. Ein anderer Name wird vorgeschlagen.`,
};

const pl: typeof en = {
  motion: {
    title: (kids, who) => `Czy ${who} ma przyjąć ${kids}?`,
    yes: (who) => `Tak, ${who} przyjmuje dzieci`,
    no: "Nie, ktoś inny",
    lage: (n) => `${n === 1 ? "Jedno dziecko" : `${n} dzieci`} bez rodziców i bez dorosłego w domu.`,
  },
  placed: (who, kids) => `${who} przyjmuje ${kids}.`,
  tookMem: (kids) => `Mam pod dachem: ${kids}.`,
  tookInMem: (who) => `Mieszkam teraz u: ${who}.`,
  backMem: (who) => `Mieszkam teraz u: ${who}.`,
  inn: (kids) => `Nikt nie chciał przyjąć: ${kids}. Trafiły do karczmy.`,
  rejectedNext: (who) => `Rada nie chciała: ${who}. Zgłoszono kolejne nazwisko.`,
};

export const T = tx({ en, de, pl });
