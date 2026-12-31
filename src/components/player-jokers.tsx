"use client";

import Link from "next/link";
import { useState } from "react";
import type { PlayerJoker } from "@/lib/carton";
import { JOKER_LABEL } from "@/lib/carton-types";
import { JokerBadge } from "./carton";
import { Icon } from "./icons";
import { JokerPoints, JokersTotal } from "./joker-points";
import { Sheet } from "./sheet";

const fmtDate = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Bouton SES JOKERS (MES JOKERS sur son profil), au-dessus du carton à droite : ouvre par le bas les jokers posés par le joueur.
 * Remplace la page « Les jokers » (retirée le 19 déc.). Jusqu'à l'échéance des premiers jokers, ceux des autres
 * sont cachés à tout le monde, admins compris : on peut encore modifier les siens (décidé par Rémy le 27 déc.).
 * Le Jeand'O n'apparaît qu'au décès du candidat (filtré par la page).
 */
export function PlayerJokersButton({
  pseudo,
  me,
  viewerId,
  jokers,
  hiddenUntil,
}: {
  pseudo: string;
  me: boolean;
  viewerId: string;
  jokers: PlayerJoker[];
  /** « 10 janvier à 23h59 » tant que les jokers de ce joueur sont cachés. */
  hiddenUntil: string | null;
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

        {hiddenUntil ? (
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-rose text-rose">
                <Icon name="cadenas" size={22} />
              </span>
              <h3 className="titre">Jokers cachés</h3>
            </div>
            <p className="text-sm text-gris">Chacun ne voit que les siens jusqu&apos;au {hiddenUntil}.</p>
            <Link href="/jokers" className="btn btn-rose">
              Mes jokers
            </Link>
          </section>
        ) : jokers.length === 0 ? (
          <p className="glass px-4 py-3 text-sm text-gris">Aucun joker posé.</p>
        ) : (
          <>
            <JokersTotal jokers={jokers} className="mb-4" />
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
                      <span className={`truncate text-sm font-bold ${j.deathDate ? "text-gris" : ""}`}>{j.name}</span>
                      {j.deathDate && <span className="font-label text-[11px] uppercase tracking-[.08em] text-gris">Mort le {fmtDate(j.deathDate)}</span>}
                    </span>
                    <span className={`flex shrink-0 flex-col items-end gap-1 text-right text-[13px] ${toMe ? "text-rose" : "text-gris"}`}>
                      {j.points !== null && <JokerPoints points={j.points} />}
                      {j.type === "countdown" && j.predictedDate ? fmtDate(j.predictedDate) : null}
                      {j.targetPlayer ? (toMe ? "Chez toi" : `Chez ${j.targetPlayer}`) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {me && (
          <Link href="/jokers" className="btn btn-contour mt-5 w-full">
            Gérer mes jokers
          </Link>
        )}
      </Sheet>
    </>
  );
}
