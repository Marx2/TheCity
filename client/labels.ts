// UI labels (language of the world, see text/labels.ts).
import type { Activity, AgentState, ChronicleEntry, Emotion, GodEvent, Job, Season } from "../shared/protocol.ts";
import { L } from "./text/labels.ts";

export const SEASON: Record<Season, string> = L.season;

export const EMOTION: Record<Emotion, string> = L.emotion;

export const ACTIVITY: Record<Activity, string> = L.activity;

export const job = (j: Job, sex: "f" | "m") => (sex === "f" ? L.jobF[j] : undefined) ?? L.jobM[j];

export const CARRY: Record<NonNullable<AgentState["carrying"]>, string> = L.carry;

export const GOD: { ev: GodEvent; label: string; tip: string }[] = L.god;

export const KIND_COLOR: Record<ChronicleEntry["kind"], string> = {
  birth: "#8fd08a", death: "#a0a0b8", event: "#e0c070", discovery: "#60d0e0", conflict: "#e06a5a",
  festival: "#f0a0d0", arrival: "#c0a0f0", misc: "#d0c0a0",
  wesen: "#f4e2a0", // [Being]
  love: "#f07aa8", // [Romance]
};
export const KIND_LABEL: Record<ChronicleEntry["kind"], string> = L.kind;
