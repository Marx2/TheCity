// [Romance] talk seeds: what a romantic or body-related talk is about. The texts (angle for the dialogue model,
// speech lines for the templates, a memory) live per language in text/romance.ts under the same id.
// Heat 0 = tender and discreet, 1 = frank and earthy, 2 = explicit (plain words, adults in private).
// Adult-only gating is done by the heat level (heat ≥ 1 needs both to be ROMANCE_ADULT_AGE or older).

export type Heat = 0 | 1 | 2;
export type Cat = "pregnancy" | "birth" | "ageing" | "looks" | "agegap" | "technique" | "customs" | "consent" | "health" | "matching" | "modesty";
/** a condition on the speaker (age, sex, life situation) */
export type Who = "any" | "fertileWoman" | "woman45" | "man50" | "newMother" | "widow" | "stranger";
/** how the two stand to each other: any, romantic (incl. a spark), bonded (married, sweetheart, lover), or one bond */
export type Bond = "any" | "romantic" | "bonded" | "spouse" | "lover";

export interface Seed { id: SeedId; cat: Cat; heat: Heat; who: Who; bond: Bond; w: number; /** the age gap of the pair has to be 15 years or more */ gap?: boolean }

export const SEEDS: Seed[] = [
  // pregnancy and heirs
  { id: "preg_suspect", cat: "pregnancy", heat: 0, who: "fertileWoman", bond: "romantic", w: 1 },
  { id: "preg_lover", cat: "pregnancy", heat: 1, who: "fertileWoman", bond: "lover", w: 1 },
  { id: "heir_wish", cat: "pregnancy", heat: 1, who: "any", bond: "spouse", w: 1 },
  { id: "baby_too_many", cat: "pregnancy", heat: 0, who: "fertileWoman", bond: "spouse", w: 0.8 },
  // after the birth
  { id: "birth_body", cat: "birth", heat: 1, who: "newMother", bond: "spouse", w: 1 },
  { id: "birth_husband_away", cat: "birth", heat: 1, who: "newMother", bond: "spouse", w: 1 },
  { id: "birth_desire_back", cat: "birth", heat: 2, who: "newMother", bond: "spouse", w: 0.8 },
  // ageing, menopause, desire
  { id: "meno_hot", cat: "ageing", heat: 0, who: "woman45", bond: "any", w: 1 },
  { id: "meno_no_desire", cat: "ageing", heat: 1, who: "woman45", bond: "spouse", w: 1 },
  { id: "old_potency", cat: "ageing", heat: 1, who: "man50", bond: "spouse", w: 1 },
  { id: "desire_mismatch", cat: "ageing", heat: 1, who: "any", bond: "spouse", w: 1.2 },
  { id: "widow_again", cat: "ageing", heat: 0, who: "widow", bond: "any", w: 1 },
  // looks, body image
  { id: "looks_admire", cat: "looks", heat: 0, who: "any", bond: "romantic", w: 1 },
  { id: "looks_compare", cat: "looks", heat: 1, who: "any", bond: "romantic", w: 0.8 },
  { id: "looks_ash_vanity", cat: "looks", heat: 0, who: "any", bond: "any", w: 0.7 },
  { id: "looks_undress_gaze", cat: "looks", heat: 1, who: "any", bond: "romantic", w: 0.8 },
  // age difference
  { id: "gap_old_husband", cat: "agegap", heat: 0, who: "any", bond: "spouse", w: 1, gap: true },
  { id: "gap_widow_younger", cat: "agegap", heat: 1, who: "any", bond: "bonded", w: 0.8, gap: true },
  { id: "gap_gossip", cat: "agegap", heat: 0, who: "any", bond: "any", w: 0.8, gap: true },
  // technique (how-to, positions, performance)
  { id: "tech_bed_talk", cat: "technique", heat: 2, who: "any", bond: "bonded", w: 1 },
  { id: "tech_oral", cat: "technique", heat: 2, who: "any", bond: "bonded", w: 0.8 },
  { id: "tech_positions", cat: "technique", heat: 2, who: "any", bond: "spouse", w: 0.8 },
  { id: "tech_early_finish", cat: "technique", heat: 1, who: "any", bond: "spouse", w: 0.8 },
  // unusual customs
  { id: "cust_wedding_night", cat: "customs", heat: 0, who: "any", bond: "any", w: 1 },
  { id: "cust_spring_rite", cat: "customs", heat: 1, who: "any", bond: "any", w: 0.8 },
  { id: "cust_handfast", cat: "customs", heat: 0, who: "any", bond: "any", w: 0.6 },
  { id: "cust_stranger_ways", cat: "customs", heat: 1, who: "stranger", bond: "any", w: 1 },
  // consent and power
  { id: "cons_steward", cat: "consent", heat: 0, who: "any", bond: "any", w: 0.8 },
  { id: "cons_refuse", cat: "consent", heat: 1, who: "any", bond: "spouse", w: 1 },
  { id: "cons_drunk_fair", cat: "consent", heat: 0, who: "any", bond: "any", w: 0.7 },
  { id: "cons_master", cat: "consent", heat: 0, who: "any", bond: "any", w: 0.7 },
  // health: STIs, remedies, itch, sores
  { id: "health_itch", cat: "health", heat: 1, who: "any", bond: "bonded", w: 0.7 },
  { id: "health_sti", cat: "health", heat: 1, who: "any", bond: "bonded", w: 0.8 },
  { id: "health_remedy", cat: "health", heat: 1, who: "fertileWoman", bond: "any", w: 0.7 },
  // courtship, matchmaking, compatibility
  { id: "match_suggest", cat: "matching", heat: 0, who: "any", bond: "any", w: 1 },
  { id: "match_compat", cat: "matching", heat: 0, who: "any", bond: "any", w: 0.8 },
  { id: "match_dowry", cat: "matching", heat: 0, who: "any", bond: "any", w: 1 },
  { id: "match_flirt", cat: "matching", heat: 1, who: "any", bond: "romantic", w: 1 },
  // modesty, norms, reputation
  { id: "mod_bathing", cat: "modesty", heat: 0, who: "any", bond: "any", w: 0.8 },
  { id: "mod_linen", cat: "modesty", heat: 1, who: "any", bond: "any", w: 0.6 },
  { id: "mod_church_shame", cat: "modesty", heat: 0, who: "any", bond: "any", w: 0.8 },
  { id: "mod_reputation", cat: "modesty", heat: 0, who: "any", bond: "romantic", w: 1 },
];

export type SeedId =
  | "preg_suspect" | "preg_lover" | "heir_wish" | "baby_too_many"
  | "birth_body" | "birth_husband_away" | "birth_desire_back"
  | "meno_hot" | "meno_no_desire" | "old_potency" | "desire_mismatch" | "widow_again"
  | "looks_admire" | "looks_compare" | "looks_ash_vanity" | "looks_undress_gaze"
  | "gap_old_husband" | "gap_widow_younger" | "gap_gossip"
  | "tech_bed_talk" | "tech_oral" | "tech_positions" | "tech_early_finish"
  | "cust_wedding_night" | "cust_spring_rite" | "cust_handfast" | "cust_stranger_ways"
  | "cons_steward" | "cons_refuse" | "cons_drunk_fair" | "cons_master"
  | "health_itch" | "health_sti" | "health_remedy"
  | "match_suggest" | "match_compat" | "match_dowry" | "match_flirt"
  | "mod_bathing" | "mod_linen" | "mod_church_shame" | "mod_reputation";
