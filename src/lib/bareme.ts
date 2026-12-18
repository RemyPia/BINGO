import "server-only";
import type { BaremeData } from "./bareme-data";
import { getRuleSet } from "./data";
import { getCategories } from "./lists";

/** Barème de la saison, prêt pour l'affichage. */
export async function getBaremeData(ruleSetId: string): Promise<BaremeData | null> {
  const [res, categories] = await Promise.all([getRuleSet(ruleSetId), getCategories()]);
  if (!res) return null;
  const { rules } = res;
  return {
    basePoints: rules.basePoints,
    selectionCap: rules.selectionCap,
    countdownPoints: rules.countdownPoints,
    creveBonus: rules.creveBonus,
    creveMalus: rules.creveMalus,
    complicitePerPlayer: rules.complicitePerPlayer,
    jeandoMaxPerList: rules.jeandoMaxPerList,
    categories: categories.map((c) => c.name),
    brackets: rules.ageBrackets.map((b) => ({
      id: (b as typeof b & { id: string }).id,
      label: b.label,
      minAge: b.minAge,
      maxAge: b.maxAge,
      multiplier: b.multiplier,
    })),
    modifiers: rules.modifiers.map((m) => {
      const x = m as typeof m & { id: string; description: string | null };
      return { id: x.id, code: m.code, label: m.label, description: x.description, multiplier: m.multiplier, source: m.source, params: m.params ?? {} };
    }),
    criteria: rules.criteria.map((c) => {
      const x = c as typeof c & { id: string; description: string | null };
      return { id: x.id, code: c.code, label: c.label, description: x.description, points: c.points, evaluation: c.evaluation, params: c.params ?? {} };
    }),
    specials: rules.specialEvents.map((e) => {
      const x = e as typeof e & { id: string; description: string | null; emoji: string | null };
      return { id: x.id, code: e.code, label: e.label, description: x.description, emoji: x.emoji, points: e.points };
    }),
  };
}
