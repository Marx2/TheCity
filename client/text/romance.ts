import { tx } from "../../shared/i18n.ts";

const en = {
  pairs: { married: "Married", dating: "Dating", affairs: "Affairs", none: "none" },
  god: {
    romance_friend: { label: "Court a friend", tip: "The selected person starts a courtship with their best-fitting friend (only if one fits)" },
    romance_date_now: { label: "Date now", tip: "The selected person and their partner drop their work and meet now (test)" },
    self_tell: { label: "Tell me about you", tip: "The selected person stops and tells everybody around about themselves: five statements, and the people nearby listen (needs an LLM for the best text)" },
    romance_night: { label: "Night of love", tip: "Tonight at 22:00 every couple meets, every married couple shares a night, and everybody without a partner looks for one" },
  },
};
const de: typeof en = {
  pairs: { married: "Verheiratet", dating: "Verabredet", affairs: "Affären", none: "keine" },
  god: {
    romance_friend: { label: "Freund umwerben", tip: "Die gewählte Person beginnt eine Werbung bei ihrem passendsten Freund (nur wenn einer passt)" },
    romance_date_now: { label: "Jetzt verabreden", tip: "Die gewählte Person und ihr Partner lassen die Arbeit liegen und treffen sich jetzt (Test)" },
    self_tell: { label: "Erzähl mir von dir", tip: "Die gewählte Person bleibt stehen und erzählt allen ringsum von sich: fünf Aussagen, die Leute in der Nähe hören zu (der beste Text braucht ein LLM)" },
    romance_night: { label: "Nacht der Liebe", tip: "Heute um 22 Uhr treffen sich alle Paare, jedes Ehepaar verbringt eine Nacht zusammen, und jeder ohne Partner sucht einen" },
  },
};
const pl: typeof en = {
  pairs: { married: "Małżeństwa", dating: "Pary w zalotach", affairs: "Romanse", none: "brak" },
  god: {
    romance_friend: { label: "Zaloty do przyjaciela", tip: "Wybrana osoba zaczyna zaloty u najlepiej pasującego przyjaciela (tylko jeśli ktoś pasuje)" },
    romance_date_now: { label: "Randka teraz", tip: "Wybrana osoba i jej partner rzucają pracę i spotykają się teraz (test)" },
    self_tell: { label: "Opowiedz o sobie", tip: "Wybrana osoba zatrzymuje się i opowiada wszystkim wokół o sobie: pięć wypowiedzi, ludzie w pobliżu słuchają (najlepszy tekst wymaga LLM)" },
    romance_night: { label: "Noc miłości", tip: "Dziś o 22:00 spotyka się każda para, każde małżeństwo spędza noc razem, a każdy bez partnera szuka kogoś" },
  },
};

export const T = tx({ en, de, pl });
