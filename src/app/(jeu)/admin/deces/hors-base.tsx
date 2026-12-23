"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addWatched, dismissWatched } from "./actions";

export interface HorsBaseItem {
  id: string;
  name: string;
  description: string | null;
  meta: string;
  source: string;
  /** Sans date de naissance, la fiche se crée à la main. */
  complete: boolean;
}

/** Morts connus, absents de la base : AJOUTER crée la fiche et ouvre le décès à compléter. */
export function HorsBase({ items }: { items: HorsBaseItem[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-2 d:gap-3">
      <h2 className="titre">Hors base</h2>
      {error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <div className="glass">
        {items.map((m) => (
          <div key={m.id} className="ligne flex flex-col gap-2.5 px-3.5 py-3 d:flex-row d:items-center d:gap-4 d:px-4">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold d:text-[15px]">{m.name}</span>
              {m.description && <span className="block text-xs text-[#C9C3B6] d:text-[13px]">{m.description}</span>}
              <span className="block text-xs text-gris d:text-[13px]">
                {m.meta} ·{" "}
                <a href={m.source} target="_blank" rel="noreferrer" className="underline">
                  Wikipédia
                </a>
              </span>
            </span>
            <span className="grid grid-cols-2 gap-2.5 d:flex">
              <button type="button" className="btn btn-contour" disabled={pending} aria-label={`Ignorer ${m.name}`} onClick={() => start(async () => setError((await dismissWatched(m.id))?.error ?? null))}>
                Ignorer
              </button>
              {m.complete ? (
                <button type="button" className="btn btn-acide" disabled={pending} aria-label={`Ajouter ${m.name}`} onClick={() => start(async () => setError((await addWatched(m.id))?.error ?? null))}>
                  Ajouter
                </button>
              ) : (
                <Link href="/admin/personnalites/nouvelle" className="btn btn-acide">
                  Créer la fiche
                </Link>
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
