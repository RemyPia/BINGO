"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readDeathDetail } from "@/app/(jeu)/_actions/deces";
import { fmtPts, fmtX, type DeathDetail, type DeathLine } from "@/lib/carton-types";
import { Avatar } from "./avatar";
import { ChehVote } from "./cheh-vote";

/** Étiquettes : tranche d'âge et circonstances (malus en rose). */
export function DeathTags({ tags }: { tags: DeathDetail["tags"] }) {
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {tags.map(({ code, label, x }) => (
        <span key={code} className={`whitespace-nowrap border px-2 py-1 font-label text-xs uppercase tracking-[.06em] d:text-[13px] ${x < 1 ? "border-[rgba(255,63,164,.6)] text-rose" : "border-[rgba(236,230,214,.45)] text-os"}`}>
          {label} ×{fmtX(x)}
        </span>
      ))}
    </div>
  );
}

/** Page du décès, une ligne par joueur : calcul et points gagnés, lien vers son profil. */
export function DeathLines({ lines }: { lines: DeathLine[] }) {
  return lines.map((l) => (
    <Link
      key={l.userId}
      href={`/joueur/${l.userId}`}
      prefetch={false}
      className={`ligne ligne-lien flex min-h-12 items-center gap-3 px-3 d:min-h-[65px] d:px-4 ${l.me ? "bg-[rgba(255,63,164,.16)] d:bg-[rgba(255,63,164,.32)] d:shadow-[inset_4px_0_0_#FF3FA4]" : ""}`}
    >
      <Avatar pseudo={l.pseudo} url={l.avatar} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold d:text-[15px]">
          {l.pseudo}
          {l.me && " · toi"}
        </span>
        <span className="block truncate text-xs text-gris d:text-[13px]">{l.formula}</span>
      </span>
      <span className={`whitespace-nowrap font-titre text-lg uppercase d:text-2xl ${l.points > 0 ? "text-acide" : "text-gris"}`}>{l.points > 0 ? `+${fmtPts(l.points)}` : "0"}</span>
    </Link>
  ));
}

/** Détail du décès dans la fiche, lu à l'ouverture. À monter avec `key={eventId}`. */
export function DeathDetailBlock({ eventId, name }: { eventId: string; name: string }) {
  const [detail, setDetail] = useState<DeathDetail | null | "attente">("attente");
  useEffect(() => {
    let ferme = false;
    readDeathDetail(eventId).then(
      (d) => !ferme && setDetail(d),
      () => !ferme && setDetail(null),
    );
    return () => {
      ferme = true;
    };
  }, [eventId]);

  if (detail === "attente") return <p role="status" className="py-2 text-center text-sm text-gris">Chargement du détail…</p>;
  if (!detail) return <p role="status" className="py-2 text-center text-sm text-gris">Détail indisponible. Ferme la fiche et rouvre-la.</p>;
  return (
    <>
      <DeathTags tags={detail.tags} />
      {detail.earned !== null && (
        <div className="glass flex items-center justify-between gap-3 px-3.5 py-3">
          <span className="label text-[13px]">Points rapportés</span>
          <span className="font-titre text-[30px] uppercase leading-none text-acide">+{fmtPts(detail.earned)}</span>
        </div>
      )}
      {detail.cheh && <ChehVote eventId={eventId} name={name} {...detail.cheh} />}
    </>
  );
}
