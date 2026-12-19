import Link from "next/link";
import { SuccesGrid } from "@/components/succes-grid";
import { TOUS_LES_SUCCES, type SuccesCode } from "@/lib/succes";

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
        <SuccesGrid items={list.map((s) => ({ s, date: unlocked.get(s.code) }))} />
      )}
    </section>
  );
}
