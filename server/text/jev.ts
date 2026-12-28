import { tx } from "../../shared/i18n.ts";

// Prompt of the letter-readout fallback (ai/jev.ts → viaLlm): the chat LLM plays the decision model.

const en = {
  system: "You are a decision model. Apply the criterion to the person and situation described. " +
    "Answer only with the letter of the option that applies.",
  question: "Question",
  answer: "Answer (the letter only):",
};

const de: typeof en = {
  system: "Du bist ein Entscheidungsmodell. Wende das Kriterium auf die beschriebene Person und Lage an. " +
    "Antworte ausschließlich mit dem Buchstaben der zutreffenden Option.",
  question: "Frage",
  answer: "Antwort (nur der Buchstabe):",
};

const pl: typeof en = {
  system: "Jesteś modelem decyzyjnym. Zastosuj kryterium do opisanej osoby i sytuacji. " +
    "Odpowiadaj wyłącznie literą właściwej opcji.",
  question: "Pytanie",
  answer: "Odpowiedź (tylko litera):",
};

export const T = tx({ en, de, pl });
