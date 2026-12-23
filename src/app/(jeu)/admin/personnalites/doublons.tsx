"use client";

import { useState } from "react";
import Link from "next/link";
import { Stele } from "@/components/stele";
import { ecarterDoublon, fusionner } from "./actions";

export interface FicheDoublon {
  id: string;
  name: string;
  photo: string | null;
  dead: boolean;
  /** Date de naissance en toutes lettres. */
  naissance: string;
  infos: string;
  /** Créée par un joueur ou un admin, par opposition à la base importée. */
  ajoutee: boolean;
  listes: number;
}

export interface PaireDoublon {
  motif: string;
  a: FicheDoublon;
  b: FicheDoublon;
  /** Joueurs qui ont les deux fiches dans leur liste : fusion impossible. */
  joueurs: string[];
}

type Etat = { garder?: FicheDoublon; envoi?: boolean; fait?: "ecarte"; erreur?: string };

/** Onglet « Doublons » : garder une des deux fiches, ou dire que ce sont deux personnes différentes. */
export function Doublons({ paires }: { paires: PaireDoublon[] }) {
  const [etats, setEtats] = useState<Record<string, Etat>>({});

  const lancer = async (cle: string, avant: Etat, action: () => Promise<{ error?: string }>, apres: Etat) => {
    setEtats((e) => ({ ...e, [cle]: { ...avant, envoi: true, erreur: undefined } }));
    const { error } = await action().catch(() => ({ error: "Enregistrement impossible. Réessaie." }));
    setEtats((e) => ({ ...e, [cle]: error ? { ...avant, envoi: false, erreur: error } : apres }));
  };

  return (
    <ul>
      {paires.map(({ a, b, motif, joueurs }) => {
        const cle = `${a.id}:${b.id}`;
        const etat = etats[cle] ?? {};
        const { garder } = etat;
        const retiree = garder && (garder.id === a.id ? b : a);
        if (etat.fait) {
          return (
            <li key={cle} className="ligne flex min-h-14 flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm text-gris">
              <span>
                {a.name} et {b.name} : deux personnes différentes.
              </span>
              <button type="button" disabled={etat.envoi} className="min-h-10 px-2 font-label uppercase text-os underline" onClick={() => lancer(cle, etat, () => ecarterDoublon(a.id, b.id, false), {})}>
                Annuler
              </button>
            </li>
          );
        }
        return (
          <li key={cle} className="ligne flex flex-col gap-3 px-4 py-4">
            <span className="tag self-start bg-jaune text-[#1a1405]">{motif}</span>
            <div className="grid gap-2.5 d:grid-cols-2">
              {[a, b].map((f) => (
                <div key={f.id} className={`flex flex-col gap-3 border p-3 ${garder?.id === f.id ? "border-acide" : "border-[rgba(120,140,220,.25)]"}`}>
                  <div className="flex gap-3">
                    <Stele photo={f.photo} name={f.name} dead={f.dead} w={48} h={56} />
                    <div className="min-w-0 flex-1 text-xs text-gris">
                      <Link href={`/admin/personnalites/${f.id}`} className="block text-sm font-bold text-os hover:underline">
                        {f.name}
                      </Link>
                      <span className="block text-[#C9C3B6]">{f.naissance}</span>
                      <span className="block">{f.infos}</span>
                      <span className="block">
                        {f.ajoutee ? "Fiche ajoutée à la main" : "Base Wikidata"} · {f.listes} liste{f.listes > 1 ? "s" : ""}
                      </span>
                    </div>
                  </div>
                  {!garder && !joueurs.length && (
                    <button type="button" className="btn btn-acide mt-auto min-h-10" aria-label={`Garder la fiche ${f.name}`} disabled={etat.envoi} onClick={() => setEtats((e) => ({ ...e, [cle]: { garder: f } }))}>
                      Garder celle-ci
                    </button>
                  )}
                </div>
              ))}
            </div>
            {joueurs.length > 0 && (
              <p className="text-sm text-jaune">
                Fusion impossible : {joueurs.join(", ")} {joueurs.length > 1 ? "ont les deux dans leur liste" : "a les deux dans sa liste"}.
              </p>
            )}
            {garder && retiree && (
              <p className="text-sm">
                La fiche « {retiree.name} » sera retirée
                {retiree.listes ? `, et ${retiree.listes > 1 ? `les ${retiree.listes} listes qui l'ont passeront` : "la liste qui l'a passera"} sur « ${garder.name} »` : ""}.
              </p>
            )}
            {etat.erreur && (
              <p role="alert" className="text-sm text-rose">
                {etat.erreur}
              </p>
            )}
            {garder && retiree ? (
              <div className="grid grid-cols-2 gap-2.5 d:flex d:justify-end">
                <button type="button" className="btn btn-contour" disabled={etat.envoi} onClick={() => setEtats((e) => ({ ...e, [cle]: {} }))}>
                  Annuler
                </button>
                <button type="button" className="btn btn-acide" disabled={etat.envoi} onClick={() => lancer(cle, etat, () => fusionner(retiree.id, garder.id), {})}>
                  {etat.envoi ? "…" : "Fusionner"}
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-contour min-h-10 d:self-end" disabled={etat.envoi} onClick={() => lancer(cle, {}, () => ecarterDoublon(a.id, b.id, true), { fait: "ecarte" })}>
                {etat.envoi ? "…" : "Pas un doublon"}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
