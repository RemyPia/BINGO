import { birthShort, countryName, monthName } from "./identity";
import type { Category } from "./lists";
import type { CriterionProgress } from "./scoring/progress";

/** Ce qui réunit les candidats qui comptent, ou ce qu'il manque. */
export function bonusDetail(b: CriterionProgress, categories: Category[]): string | null {
  const key = b.keys[0];
  switch (b.code) {
    case "millesime":
      return b.done > 1 ? `Année ${key}` : null;
    case "bonne_etoile":
      return b.done > 1 ? birthShort(key) : null;
    case "astrologie":
      return key ? `Mois de ${monthName(Number(key))}`.replace(/de (?=[ao])/, "d'") : null;
    case "cas_k":
      return b.done > 1 ? `Lettre ${key.toUpperCase()}` : null;
    case "nationalisme":
      return key ? countryName(key) : null;
    case "panel": {
      const missing = categories.filter((c) => !b.keys.includes(c.id)).map((c) => c.name);
      return b.done > 0 && missing.length ? `Manque : ${missing.join(", ")}` : null;
    }
    default:
      return b.state === "admin" ? "Décidé par un admin" : b.state === "listes" ? "Dépend des autres listes" : null;
  }
}
