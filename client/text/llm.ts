import { tx } from "../../shared/i18n.ts";

const en = {
  tab: "LLM",
  head: (since: string, total: number) => `Since ${since} · ${total} calls`,
  none: "No LLM calls yet.",
  clients: "Clients",
  tags: "Purposes",
  recent: "Last calls",
  cols: { client: "Client", model: "Model", req: "Calls", ok: "OK", err: "Errors", p50: "p50 ms", p95: "p95 ms", wait: "Wait ms", tin: "Tokens in", tout: "Tokens out", tps: "tok/s", purpose: "Purpose", n: "Calls", t: "Time", status: "Status", ms: "ms" },
  status: { ok: "ok", error: "error", timeout: "timeout", backoff: "backoff" } as Record<string, string>,
  summary: (ok: number, err: number, to: number, bo: number) => `OK ${ok} · errors ${err} · timeouts ${to} · backoff ${bo}`,
};
const de: typeof en = {
  tab: "LLM",
  head: (since: string, total: number) => `Seit ${since} · ${total} Aufrufe`,
  none: "Noch keine LLM-Aufrufe.",
  clients: "Clients",
  tags: "Verwendung",
  recent: "Letzte Aufrufe",
  cols: { client: "Client", model: "Modell", req: "Aufrufe", ok: "OK", err: "Fehler", p50: "p50 ms", p95: "p95 ms", wait: "Wartezeit ms", tin: "Tokens ein", tout: "Tokens aus", tps: "tok/s", purpose: "Verwendung", n: "Aufrufe", t: "Zeit", status: "Status", ms: "ms" },
  status: { ok: "ok", error: "Fehler", timeout: "Timeout", backoff: "Pause" } as Record<string, string>,
  summary: (ok: number, err: number, to: number, bo: number) => `OK ${ok} · Fehler ${err} · Timeouts ${to} · Pause ${bo}`,
};
const pl: typeof en = {
  tab: "LLM",
  head: (since: string, total: number) => `Od ${since} · ${total} wywołań`,
  none: "Brak wywołań LLM.",
  clients: "Klienci",
  tags: "Zastosowania",
  recent: "Ostatnie wywołania",
  cols: { client: "Klient", model: "Model", req: "Wywołania", ok: "OK", err: "Błędy", p50: "p50 ms", p95: "p95 ms", wait: "Czekanie ms", tin: "Tokeny wej.", tout: "Tokeny wyj.", tps: "tok/s", purpose: "Zastosowanie", n: "Wywołania", t: "Czas", status: "Status", ms: "ms" },
  status: { ok: "ok", error: "błąd", timeout: "timeout", backoff: "pauza" } as Record<string, string>,
  summary: (ok: number, err: number, to: number, bo: number) => `OK ${ok} · błędy ${err} · timeouty ${to} · pauza ${bo}`,
};
export const T = tx({ en, de, pl });
