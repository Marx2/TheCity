import { tx } from "../../shared/i18n.ts";

const en = {
  god: {
    romance_friend: { label: "Court a friend", tip: "The selected person starts a courtship with their best-fitting friend (only if one fits)" },
  },
};
const de: typeof en = {
  god: {
    romance_friend: { label: "Freund umwerben", tip: "Die gewählte Person beginnt eine Werbung bei ihrem passendsten Freund (nur wenn einer passt)" },
  },
};
const pl: typeof en = {
  god: {
    romance_friend: { label: "Zaloty do przyjaciela", tip: "Wybrana osoba zaczyna zaloty u najlepiej pasującego przyjaciela (tylko jeśli ktoś pasuje)" },
  },
};

export const T = tx({ en, de, pl });
