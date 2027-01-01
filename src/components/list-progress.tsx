import Link from "next/link";
import { isLateDraft, MALUS_RETARD, type SeasonDates } from "@/lib/calendar";
import { parisLabel, parisMoment } from "@/lib/dates";
import type { ListProgress } from "@/lib/lists";

const LIST_SIZE = 20;

/**
 * Accueil pendant la composition de la liste : où en est la sélection, et un bouton vers « Ma liste ».
 * Remplace le carton, qui n'apparaît qu'une fois la liste validée (candidats placés au hasard).
 */
export function ListProgressCard({ year, progress, season }: { year: number; progress: ListProgress; season: SeasonDates }) {
  const deadline = season.submission_deadline;
  const { status, count, rejectionReason } = progress;
  const n = Math.min(count, LIST_SIZE);
  const full = n >= LIST_SIZE;

  const state =
    status === "submitted"
      ? { badge: "En attente de validation", tone: "text-jaune", text: "Ta liste est soumise. Un admin va la vérifier, puis ta planche de bingo sera tirée au hasard." }
      : status === "refused"
        ? { badge: "Refusée, à corriger", tone: "text-rose", text: rejectionReason ?? "Un admin a refusé ta liste : corrige-la puis soumets-la à nouveau." }
        : full
          ? { badge: "Prête à soumettre", tone: "text-acide", text: "Tes 20 candidats sont choisis. Vérifie leurs catégories, puis soumets ta liste aux admins." }
          : {
              badge: "En cours",
              tone: "text-gris",
              text: `Encore ${LIST_SIZE - n} candidat${LIST_SIZE - n > 1 ? "s" : ""} à choisir. Ta planche de bingo sera tirée au hasard une fois ta liste validée.`,
            };

  const cta = status === "submitted" ? "Voir ma liste" : status === "refused" ? "Corriger ma liste" : n === 0 ? "Composer ma liste" : full ? "Soumettre ma liste" : "Continuer ma liste";

  return (
    <section className="glass flex flex-col gap-3 px-3.5 py-3.5 d:gap-4 d:px-6 d:py-6" aria-label={`Ma liste ${year}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-label text-[13px] uppercase tracking-[.06em] text-gris d:text-sm">Ma liste {year}</h2>
        <span className={`font-label text-[13px] uppercase tracking-[.06em] d:text-sm ${state.tone}`}>{state.badge}</span>
      </div>
      <p className="font-titre text-[56px] leading-none d:text-[80px]">
        {n}
        <span className="text-2xl text-gris d:text-[36px]"> / {LIST_SIZE}</span>
        <span className="sr-only"> candidats choisis</span>
      </p>
      <div className="h-2 bg-[rgba(236,230,214,.15)]" role="progressbar" aria-valuemin={0} aria-valuemax={LIST_SIZE} aria-valuenow={n} aria-label="Candidats choisis">
        <div className="h-full bg-rose transition-[width]" style={{ width: `${(n / LIST_SIZE) * 100}%` }} />
      </div>
      <p className="text-sm leading-snug text-[#C9C3B6]">{state.text}</p>
      {isLateDraft(status, season) ? (
        <p className="text-[13px] text-rose">En retard : −{MALUS_RETARD} points, jusqu&apos;au {parisMoment(season.reveal_at!)}</p>
      ) : (
        deadline && status !== "submitted" && <p className="text-[13px] text-gris">À rendre avant le {parisLabel(deadline)}</p>
      )}
      <Link href="/ma-liste" className="btn btn-rose">
        {cta}
      </Link>
    </section>
  );
}
