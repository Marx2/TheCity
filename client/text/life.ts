import { tx } from "../../shared/i18n.ts";
import type { GoalView } from "../../shared/protocol.ts";

const en = {
  /** wire values stay German ("aktiv" ...), these are the display words */
  state: { aktiv: "active", erreicht: "achieved", gescheitert: "failed", aufgegeben: "abandoned" } as Record<GoalView["state"], string>,
  noGoals: "no life goals",
};
const de: typeof en = {
  state: { aktiv: "aktiv", erreicht: "erreicht", gescheitert: "gescheitert", aufgegeben: "aufgegeben" },
  noGoals: "keine Lebensziele",
};
export const T = tx({ en, de });
