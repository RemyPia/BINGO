import Link from "next/link";
import { TOUS_LES_SUCCES, type SuccesCode, type SuccesDef } from "@/lib/succes";

const fmtDay = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Un succès : emoji sur une case crème du carton, nom, condition. `date` absente : pas encore débloqué, estompé. */
export function SuccesCard({ s, date }: { s: SuccesDef; date?: string }) {
  return (
    <li className={`glass flex min-h-[68px] items-center gap-3 px-3 py-2.5 ${date ? "" : "border-[rgba(120,140,220,.14)]"}`}>
      <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center bg-creme text-[26px] leading-none ${date ? "" : "opacity-35 grayscale"}`}>
        {s.emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-bold leading-tight d:text-[15px] ${date ? "" : "text-gris"}`}>{s.nom}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-gris">{s.condition}</span>
        {date ? <span className="mt-1 block font-label text-xs uppercase tracking-[.06em] text-acide">Débloqué le {fmtDay(date)}</span> : <span className="sr-only">Pas encore débloqué</span>}
      </span>
    </li>
  );
}

/** Succès débloqués par un joueur, sur son profil. */
export function SuccesJoueur({ unlocked, me }: { unlocked: Map<SuccesCode, string>; me: boolean }) {
  const list = TOUS_LES_SUCCES.filter((s) => unlocked.has(s.code));
  return (
    <section className="flex flex-col gap-2 pt-2 d:gap-3 d:pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="titre">
          Succès <span className="text-gris">{`${list.length} / ${TOUS_LES_SUCCES.length}`}</span>
        </h2>
        {me && (
          <Link href="/succes" className="font-label text-[13px] uppercase tracking-[.06em] text-gris hover:text-os">
            Tout voir →
          </Link>
        )}
      </div>
      {list.length === 0 ? (
        <p className="glass px-3.5 py-3 text-sm text-gris">Aucun succès pour le moment.</p>
      ) : (
        <ul className="grid gap-2 d:grid-cols-2">
          {list.map((s) => (
            <SuccesCard key={s.code} s={s} date={unlocked.get(s.code)} />
          ))}
        </ul>
      )}
    </section>
  );
}
