"use client";

import Link from "next/link";
import { useState } from "react";
import type { PlayerJoker } from "@/lib/carton";
import { JOKER_LABEL, type JokerType } from "@/lib/carton-types";
import { JokerBadge } from "./carton";
import { Icon } from "./icons";
import { Sheet } from "./sheet";

const fmtDate = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export interface JokersLock {
  /** « le 10 janv. à 23h59 » : échéance des premiers jokers, si connue */
  deadline: string | null;
  todo: { type: JokerType; done: number; total: number }[];
}

/**
 * Bouton SES JOKERS (MES JOKERS sur son profil), au-dessus du carton à droite : ouvre par le bas les jokers posés par le joueur.
 * Remplace la page « Les jokers » (retirée le 19 déc.). Tant qu'on n'a pas posé ses premiers jokers (et avant leur échéance),
 * ceux des autres restent cachés : le panneau affiche ce qu'il reste à poser.
 * Le Jeand'O n'apparaît qu'au décès du candidat (filtré par la page).
 */
export function PlayerJokersButton({
  pseudo,
  me,
  viewerId,
  jokers,
  lock,
}: {
  pseudo: string;
  me: boolean;
  viewerId: string;
  jokers: PlayerJoker[];
  lock: JokersLock | null;
}) {
  const [open, setOpen] = useState(false);
  const title = me ? "Mes jokers" : "Ses jokers";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex h-[30px] items-center gap-1.5 border border-rose bg-[rgba(255,63,164,.12)] px-3 font-titre text-base uppercase leading-none tracking-[.04em] text-rose transition-colors hover:bg-rose hover:text-[#160611] d:h-9 d:px-4"
      >
        <Icon name="lesJokers" size={16} />
        {title}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label={me ? "Mes jokers" : `Jokers de ${pseudo}`}>
        <h2 className="titre mb-4 pr-10 text-xl">{me ? "Mes jokers" : `Jokers de ${pseudo}`}</h2>

        {lock ? (
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-rose text-rose">
                <Icon name="cadenas" size={22} />
              </span>
              <h3 className="titre">Pose tes jokers d&apos;abord</h3>
            </div>
            <p className="text-sm text-gris">Les jokers des autres s&apos;affichent une fois les tiens posés{lock.deadline ? `, ou le ${lock.deadline}` : ""}.</p>
            <ul className="flex flex-col border-t border-[rgba(120,140,220,.2)]">
              {lock.todo.map((t) => (
                <li key={t.type} className="flex min-h-12 items-center gap-3 border-b border-[rgba(120,140,220,.2)]">
                  <JokerBadge type={t.type} size={20} />
                  <span className="flex-1 text-sm">{JOKER_LABEL[t.type]}</span>
                  {t.done >= t.total ? (
                    <span className="font-label text-xs uppercase tracking-[.08em] text-acide">Posé ✓</span>
                  ) : (
                    <span className="font-label text-xs uppercase tracking-[.08em] text-gris">{t.total > 1 ? `${t.done} / ${t.total}` : "À poser"}</span>
                  )}
                </li>
              ))}
            </ul>
            <Link href="/jokers" className="btn btn-rose">
              Poser mes jokers
            </Link>
          </section>
        ) : jokers.length === 0 ? (
          <p className="glass px-4 py-3 text-sm text-gris">Aucun joker posé.</p>
        ) : (
          <ul className="flex flex-col border-t border-[rgba(120,140,220,.2)]">
            {jokers.map((j) => {
              const toMe = !me && j.targetPlayerId === viewerId;
              return (
                <li key={j.id} className="flex min-h-14 items-center gap-3.5 border-b border-[rgba(120,140,220,.2)] py-2">
                  <span className="w-[26px] shrink-0 text-center">
                    <JokerBadge type={j.type} size={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="label">{JOKER_LABEL[j.type]}</span>
                    <span className={`truncate text-sm font-bold ${j.deathDate ? "text-gris" : ""}`}>
                      {j.name}
                      {j.deathDate && <span className="font-label text-[11px] font-normal uppercase tracking-[.08em]"> · mort le {fmtDate(j.deathDate)}</span>}
                    </span>
                  </span>
                  <span className={`shrink-0 text-right text-[13px] ${toMe ? "text-rose" : "text-gris"}`}>
                    {j.type === "countdown" && j.predictedDate ? fmtDate(j.predictedDate) : null}
                    {j.targetPlayer ? (toMe ? "Chez toi" : `Chez ${j.targetPlayer}`) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {me && !lock && (
          <Link href="/jokers" className="btn btn-contour mt-5 w-full">
            Gérer mes jokers
          </Link>
        )}
      </Sheet>
    </>
  );
}
