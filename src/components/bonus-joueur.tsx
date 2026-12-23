import { fmtPts } from "@/lib/carton-types";
import type { ObtainedBonus } from "@/lib/lists";

const signed = (n: number) => `${n > 0 ? "+" : ""}${fmtPts(n)}`;

/**
 * Bonus et malus de sélection acquis par un joueur, sur son profil, entre le carton et les succès.
 * Encadré replié par défaut (titre et total) : un tap déroule la liste.
 */
export function BonusJoueur({ items, total }: { items: ObtainedBonus[]; total: number }) {
  if (items.length === 0) {
    return (
      <section className="glass mt-2 flex min-h-[60px] items-center gap-3 px-3.5 py-2.5 d:mt-3 d:px-4">
        <h2 className="titre min-w-0 flex-1 whitespace-nowrap">Bonus de sélection</h2>
        <span className="shrink-0 font-titre text-lg leading-tight text-gris d:text-xl">0</span>
      </section>
    );
  }
  return (
    <details className="glass group mt-2 d:mt-3">
      <summary className="ligne-lien flex min-h-[60px] cursor-pointer list-none items-center gap-3 px-3.5 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose d:px-4 [&::-webkit-details-marker]:hidden">
        <h2 className="titre min-w-0 flex-1 whitespace-nowrap">Bonus de sélection</h2>
        <span className={`shrink-0 whitespace-nowrap font-titre text-lg leading-tight d:text-xl ${total < 0 ? "text-rose" : "text-acide"}`}>{signed(total)}</span>
        <span aria-hidden="true" className="mx-1 h-2.5 w-2.5 shrink-0 -translate-y-0.5 rotate-45 border-b-2 border-r-2 border-os transition-transform group-open:translate-y-0.5 group-open:-rotate-[135deg]" />
      </summary>
      <ul className="border-t border-[rgba(120,140,220,.25)]">
        {items.map((b) => (
          <li key={b.code} className="ligne flex min-h-12 items-center gap-3 px-3.5 py-2 d:px-4">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold d:text-[15px]">{b.label}</span>
              {b.description && <span className="block text-xs leading-tight text-gris d:text-[13px]">{b.description}</span>}
              {b.detail && <span className="mt-0.5 block text-xs font-semibold leading-tight d:text-[13px]">{b.detail}</span>}
            </span>
            <span className={`shrink-0 whitespace-nowrap font-titre text-lg leading-tight d:text-xl ${b.points < 0 ? "text-rose" : "text-acide"}`}>{signed(b.points)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
