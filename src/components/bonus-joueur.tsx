import { fmtPts } from "@/lib/carton-types";
import type { ObtainedBonus } from "@/lib/lists";

const signed = (n: number) => `${n > 0 ? "+" : ""}${fmtPts(n)}`;

/** Bonus et malus de sélection acquis par un joueur, sur son profil, entre le carton et les succès. */
export function BonusJoueur({ items, total, cap }: { items: ObtainedBonus[]; total: number; cap: number | null }) {
  return (
    <section className="flex flex-col gap-2 pt-2 d:gap-3 d:pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="titre">Bonus de sélection</h2>
        {items.length > 0 && (
          <span className="shrink-0 whitespace-nowrap font-label text-[13px] uppercase tracking-[.06em] text-gris">
            {cap !== null && `Max ${fmtPts(cap)} · `}
            <span className={total < 0 ? "text-rose" : "text-acide"}>{signed(total)} pts</span>
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="glass px-3.5 py-3 text-sm text-gris">Aucun bonus de sélection.</p>
      ) : (
        <ul className="glass">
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
      )}
    </section>
  );
}
