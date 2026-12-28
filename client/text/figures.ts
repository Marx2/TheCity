import { tx } from "../../shared/i18n.ts";
import type { GodEvent } from "../../shared/protocol.ts";

const en = {
  god: [
    { ev: "fig_chaot", label: "Juggler", tip: "The troublemaker comes to the village now (Veit Haberkorn) – if he is already here, nothing happens" },
    { ev: "fig_philosoph", label: "Philosopher", tip: "The philosopher comes to the village now (Severin Hagedorn)" },
    { ev: "fig_mathematiker", label: "Master of reckoning", tip: "The mathematician comes to the village now (Konrad Eichler)" },
    { ev: "fig_esoteriker", label: "Stargazer", tip: "The mystic comes to the village now (Selma Wendrich)" },
  ] as { ev: GodEvent; label: string; tip: string }[],
  badgeTitle: "Special figure",
  camp: (fans: number, foes: number) => `Followers: ${fans} · Opponents: ${foes}`,
};
const de: typeof en = {
  god: [
    { ev: "fig_chaot", label: "Gaukler", tip: "Der Chaot kommt jetzt ins Dorf (Veit Haberkorn) – falls er schon da ist, passiert nichts" },
    { ev: "fig_philosoph", label: "Philosoph", tip: "Der Philosoph kommt jetzt ins Dorf (Severin Hagedorn)" },
    { ev: "fig_mathematiker", label: "Rechenmeister", tip: "Der Mathematiker kommt jetzt ins Dorf (Konrad Eichler)" },
    { ev: "fig_esoteriker", label: "Sterndeuterin", tip: "Die Esoterikerin kommt jetzt ins Dorf (Selma Wendrich)" },
  ],
  badgeTitle: "Besondere Figur",
  camp: (fans, foes) => `Anhänger: ${fans} · Gegner: ${foes}`,
};
const pl: typeof en = {
  god: [
    { ev: "fig_chaot", label: "Żongler", tip: "Awanturnik przybywa teraz do wsi (Veit Haberkorn) – jeśli już tu jest, nic się nie dzieje" },
    { ev: "fig_philosoph", label: "Filozof", tip: "Filozof przybywa teraz do wsi (Severin Hagedorn)" },
    { ev: "fig_mathematiker", label: "Mistrz rachunku", tip: "Matematyk przybywa teraz do wsi (Konrad Eichler)" },
    { ev: "fig_esoteriker", label: "Gwiazdoznawczyni", tip: "Mistyczka przybywa teraz do wsi (Selma Wendrich)" },
  ],
  badgeTitle: "Szczególna postać",
  camp: (fans, foes) => `Zwolennicy: ${fans} · Przeciwnicy: ${foes}`,
};
export const T = tx({ en, de, pl });
