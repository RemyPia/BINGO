import { fmtPts } from "@/lib/carton-types";
import { jokersTotal } from "@/lib/joker-points";

/** Points d'un joker joué : gagnés en vert, perdus en rose, 0 en gris. */
export function JokerPoints({ points, className = "text-xl" }: { points: number; className?: string }) {
  return (
    <span className={`shrink-0 whitespace-nowrap font-titre leading-none ${points > 0 ? "text-acide" : points < 0 ? "text-rose" : "text-gris"} ${className}`}>
      {points > 0 ? "+" : points < 0 ? "−" : ""}
      {fmtPts(Math.abs(points))}
      <span className="sr-only"> points</span>
    </span>
  );
}

/** Total des jokers déjà joués ; rien tant qu'aucun ne l'est. */
export function JokersTotal({ jokers, className = "" }: { jokers: { points: number | null }[]; className?: string }) {
  const total = jokersTotal(jokers);
  if (total === null) return null;
  return (
    <div className={`glass flex items-center justify-between gap-3 px-3.5 py-3 ${className}`}>
      <span className="label text-[13px]">Points des jokers</span>
      <JokerPoints points={total} className="text-[30px]" />
    </div>
  );
}
