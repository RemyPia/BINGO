import "server-only";
import type { BaremeData } from "@/components/bareme";
import { getRuleSet } from "./data";

/** Barème de la saison, prêt pour l'affichage. */
export async function getBaremeData(ruleSetId: string): Promise<BaremeData | null> {
  const res = await getRuleSet(ruleSetId);
  if (!res) return null;
  const { row, rules } = res;
  return {
    ruleSetId: row.id,
    status: row.status,
    basePoints: rules.basePoints,
    combineMode: rules.combineMode,
    selectionCap: rules.selectionCap,
    countdownPoints: rules.countdownPoints,
    countdownAddsToDeath: rules.countdownAddsToDeath,
    creveBonus: rules.creveBonus,
    creveMalus: rules.creveMalus,
    complicitePerPlayer: rules.complicitePerPlayer,
    jeandoMaxPerList: rules.jeandoMaxPerList,
    chehThreshold: rules.chehThreshold,
    chehBase: rules.chehBase,
    chehBonusIncludesHolder: rules.chehBonusIncludesHolder,
    brackets: rules.ageBrackets.map((b) => ({
      id: (b as typeof b & { id: string }).id,
      label: b.label,
      minAge: b.minAge,
      maxAge: b.maxAge,
      multiplier: b.multiplier,
    })),
    modifiers: rules.modifiers.map((m) => {
      const x = m as typeof m & { id: string; description: string | null };
      return { id: x.id, code: m.code, label: m.label, description: x.description, multiplier: m.multiplier, source: m.source };
    }),
    criteria: rules.criteria.map((c) => {
      const x = c as typeof c & { id: string; description: string | null };
      return { id: x.id, label: c.label, description: x.description, points: c.points, evaluation: c.evaluation };
    }),
    specials: rules.specialEvents.map((e) => {
      const x = e as typeof e & { id: string; description: string | null; emoji: string | null };
      return { id: x.id, label: e.label, description: x.description, emoji: x.emoji, points: e.points };
    }),
  };
}
