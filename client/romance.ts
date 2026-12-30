// [Romance] client side of server/naehe.ts godCourt: god-mode button for the selected person.
import type { GodEvent } from "../shared/protocol.ts";
import { T } from "./text/romance.ts";

export const GOD_ROMANZE: { ev: GodEvent; label: string; tip: string }[] = (["romance_friend", "romance_date_now", "self_tell"] as const).map((ev) => ({ ev, ...T.god[ev] }));
export const GOD_NACHT: { ev: GodEvent; label: string; tip: string }[] = (["romance_night"] as const).map((ev) => ({ ev, ...T.god[ev] }));
