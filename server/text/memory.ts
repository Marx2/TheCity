import { tx } from "../../shared/i18n.ts";

// Prompts of the nightly forgetting (server/memory.ts). The machine-readable key "vergessen" (list of numbers) stays German on purpose.

const en = {
  system: "You decide which memories a villager forgets during the night. Each memory has an importance: 1 crucial, 2 important, 3 medium, 4 not important. Choose only memories that are really not worth keeping, the least important ones: none at all if all of them still matter, at most five. Answer only with JSON.",
  user: (name: string, age: number, lines: string[]) =>
    `${name} (age ${age}) is going to sleep. These are the oldest memories, numbered:\n${lines.join("\n")}\nWhich of them (0 to 5) does ${name} forget? Answer only with JSON: {"vergessen":[numbers]} (an empty list if nothing is forgotten)`,
};

const de: typeof en = {
  system: "Du entscheidest, welche Erinnerungen ein Dorfbewohner in der Nacht vergisst. Jede Erinnerung hat eine Wichtigkeit: 1 entscheidend, 2 wichtig, 3 mittel, 4 unwichtig. Wähle nur Erinnerungen, die wirklich nicht aufhebenswert sind, die unwichtigsten: gar keine, wenn alle noch zählen, höchstens fünf. Antworte nur mit JSON.",
  user: (name, age, lines) =>
    `${name} (${age} Jahre) geht schlafen. Das sind die ältesten Erinnerungen, nummeriert:\n${lines.join("\n")}\nWelche davon (0 bis 5) vergisst ${name}? Antworte nur mit JSON: {"vergessen":[Zahlen]} (leere Liste, wenn nichts vergessen wird)`,
};

const pl: typeof en = {
  system: "Decydujesz, o czym wieśniak zapomina w nocy. Każde wspomnienie ma ważność: 1 kluczowe, 2 ważne, 3 średnie, 4 mało ważne. Wybieraj tylko wspomnienia, których naprawdę nie warto zachować, te najmniej ważne: żadnych, jeśli wszystkie jeszcze się liczą, najwyżej pięć. Odpowiedz tylko JSON-em.",
  user: (name, age, lines) =>
    `${name} (${age} lat) idzie spać. To są najstarsze wspomnienia, ponumerowane:\n${lines.join("\n")}\nKtóre z nich (od 0 do 5) ${name} zapomina? Odpowiedz tylko JSON-em: {"vergessen":[liczby]} (pusta lista, jeśli nic nie jest zapominane)`,
};

export const T = tx({ en, de, pl });
