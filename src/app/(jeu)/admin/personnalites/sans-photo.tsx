"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CadrageSliders } from "@/components/cadrage-sliders";
import { adressePhoto, avecCadrage, CADRAGE_DEPART, styleCadrage, type Cadrage } from "@/lib/cadrage";
import { chercherPhoto } from "@/lib/photos-wikidata";
import { savePhotos } from "./actions";

export interface FicheSansPhoto {
  id: string;
  name: string;
  birthDate: string;
  infos: string;
  /** Personne privée ou mineure : pas de recherche automatique. */
  recherche: boolean;
}

interface Saisie {
  url: string;
  cadrage: Cadrage;
  etat: "charge" | "ok" | "erreur";
  /** Photo proposée par Wikidata : qui c'est, et si la date de naissance correspond au jour près. */
  proposee?: { qui: string; sure: boolean };
}

/** Onglet « Sans photo » : copier le nom, coller le lien, cadrer et enregistrer sans quitter la liste. */
export function SansPhoto({ fiches }: { fiches: FicheSansPhoto[] }) {
  const [saisies, setSaisies] = useState<Record<string, Saisie>>({});
  const [copie, setCopie] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [avance, setAvance] = useState<{ fait: number; total: number } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const saisiesRef = useRef(saisies);

  const changer = (id: string, s: Saisie | ((avant: Saisie) => Saisie) | null) => {
    const suite = { ...saisiesRef.current };
    const nouveau = typeof s === "function" ? (suite[id] ? s(suite[id]) : null) : s;
    if (nouveau) suite[id] = nouveau;
    else delete suite[id];
    saisiesRef.current = suite;
    setSaisies(suite);
  };

  const copier = async (f: FicheSansPhoto) => {
    try {
      await navigator.clipboard.writeText(f.name);
      setCopie(f.id);
      setTimeout(() => setCopie((c) => (c === f.id ? null : c)), 1500);
    } catch {
      setMessage("Copie impossible sur ce navigateur : sélectionne le nom à la main.");
    }
  };

  const aChercher = fiches.filter((f) => f.recherche && !saisies[f.id]?.url);
  const proposer = async () => {
    setMessage(null);
    let trouvees = 0;
    let echecs = 0;
    const cibles = aChercher;
    setAvance({ fait: 0, total: cibles.length });
    for (const [i, f] of cibles.entries()) {
      try {
        const p = await chercherPhoto(f);
        // Un lien collé pendant la recherche passe avant la proposition
        if (p && !saisiesRef.current[f.id]?.url) {
          trouvees++;
          changer(f.id, { url: p.photo, cadrage: CADRAGE_DEPART, etat: "charge", proposee: { qui: p.qui, sure: p.sure } });
        }
      } catch {
        echecs++;
      }
      setAvance({ fait: i + 1, total: cibles.length });
    }
    setAvance(null);
    setMessage(`${trouvees} photo${trouvees > 1 ? "s" : ""} trouvée${trouvees > 1 ? "s" : ""} sur ${cibles.length}. Vérifie avant d'enregistrer.${echecs ? ` ${echecs} recherche${echecs > 1 ? "s" : ""} en échec : relance.` : ""}`);
  };

  const enregistrer = async (ids: string[]) => {
    setEnvoi(true);
    setMessage(null);
    try {
      const res = await savePhotos(ids.map((id) => ({ id, photo: avecCadrage(saisiesRef.current[id].url, saisiesRef.current[id].cadrage) })));
      if (res.error) setMessage(res.error);
      for (const id of res.saved) changer(id, null);
    } catch {
      setMessage("Enregistrement impossible. Réessaie.");
    }
    setEnvoi(false);
  };

  const pretes = fiches.filter((f) => saisies[f.id]?.etat === "ok" && saisies[f.id].proposee?.sure).map((f) => f.id);

  return (
    <>
      <div className="flex flex-col gap-2.5 px-4 pb-3 pt-2 d:flex-row d:items-center">
        <button type="button" className="btn btn-rose" disabled={avance !== null || aChercher.length === 0} onClick={proposer}>
          {avance === null ? "Chercher les photos" : `Recherche ${avance.fait} / ${avance.total}`}
        </button>
        {pretes.length > 0 && avance === null && (
          <button type="button" className="btn btn-acide" disabled={envoi} onClick={() => enregistrer(pretes)}>
            {pretes.length > 1 ? `Enregistrer les ${pretes.length} sûres` : "Enregistrer la photo sûre"}
          </button>
        )}
        <p role="status" className="text-sm text-[#C9C3B6]">
          {message}
        </p>
      </div>
      {fiches.map((f) => {
        const s = saisies[f.id];
        const lien = s ? adressePhoto(s.url) : null;
        return (
          <div key={f.id} className="flex flex-col gap-3 border-t border-[rgba(120,140,220,.14)] px-4 py-3.5">
            <div className="flex flex-col gap-2.5 d:grid d:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] d:items-center d:gap-5">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <Link href={`/admin/personnalites/${f.id}`} className="block select-text text-sm font-bold hover:underline">
                    {f.name}
                  </Link>
                  <span className="block truncate text-xs text-gris">{f.infos}</span>
                </span>
                <button type="button" onClick={() => copier(f)} aria-label={`Copier le nom ${f.name}`} className={`btn min-h-11 shrink-0 px-3 text-sm ${copie === f.id ? "btn-acide" : "btn-contour"}`}>
                  {copie === f.id ? "Copié ✓" : "Copier le nom"}
                </button>
              </div>
              <input
                type="url"
                value={s?.url ?? ""}
                onChange={(e) => changer(f.id, e.target.value ? { url: e.target.value, cadrage: CADRAGE_DEPART, etat: "charge" } : null)}
                onFocus={(e) => e.target.select()}
                placeholder="Coller le lien de la photo"
                aria-label={`Lien de la photo de ${f.name}`}
                className="champ"
              />
            </div>
            {s && !lien && <p className="text-sm text-rose">Le lien doit commencer par https://</p>}
            {s && lien && s.etat === "erreur" && <p className="text-sm text-rose">Aucune image à cette adresse. Copie l’adresse de l’image, pas celle de la page.</p>}
            {s && lien && s.etat !== "erreur" && (
              <div className="flex flex-col gap-4 d:flex-row d:items-center d:gap-6">
                <span className="mx-auto block h-[200px] w-[170px] shrink-0 overflow-hidden border-2 border-rose bg-[#3C3460] d:mx-0" style={{ borderRadius: "85px 85px 4px 4px" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={lien}
                    src={lien}
                    alt={`Aperçu de ${f.name}`}
                    onLoad={() => changer(f.id, (a) => ({ ...a, etat: "ok" }))}
                    onError={() => changer(f.id, (a) => ({ ...a, etat: "erreur" }))}
                    className="block h-full w-full object-cover"
                    style={styleCadrage(s.cadrage)}
                  />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  {s.proposee && (
                    <p className="text-sm text-[#C9C3B6]">
                      {!s.proposee.sure && <span className="tag mr-2 bg-jaune text-[#1a1405]">À vérifier</span>}
                      {s.proposee.qui}
                    </p>
                  )}
                  <CadrageSliders value={s.cadrage} onChange={(cadrage) => changer(f.id, (a) => ({ ...a, cadrage }))} />
                  <div className="grid grid-cols-2 gap-2.5 d:flex">
                    <button type="button" className="btn btn-contour" onClick={() => changer(f.id, null)}>
                      Retirer
                    </button>
                    <button type="button" className="btn btn-acide" disabled={envoi || s.etat !== "ok"} onClick={() => enregistrer([f.id])}>
                      Enregistrer
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
