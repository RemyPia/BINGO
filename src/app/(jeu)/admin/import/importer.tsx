"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { collect } from "@/lib/collect";
import { clearViewsCache } from "@/lib/pageviews";
import { FOOTBALL_MAX, OTHER, SPORT_MAX, TARGET, mainCountryFirst } from "@/lib/selection";
import type { ImportRow, PoolRow } from "@/lib/wikidata";
import { finishImport, importRows } from "./actions";

const CHUNK = 400;
/** Part de la barre prise par la collecte ; le reste est l'enregistrement. */
const COLLECT = 0.75;
const fmt = (n: number) => n.toLocaleString("fr-FR");
const region = new Intl.DisplayNames(["fr"], { type: "region" });

const toImport = ({ wikidataId, name, birthDate, deathDate, sex, photo, photoPage, description, countries, category, views }: PoolRow): ImportRow => ({
  wikidataId,
  name,
  birthDate,
  ...(deathDate ? { deathDate } : {}),
  sex,
  photo,
  photoPage,
  description: description?.slice(0, 500) ?? null,
  countries: mainCountryFirst(countries),
  category,
  views,
});

async function save(batch: string, rows: ImportRow[]) {
  let error = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const out = await importRows(batch, rows).catch((e: Error) => ({ total: 0, error: e.message }));
    if (!out.error) return out.total;
    error = out.error;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(error);
}

export function Importer() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [share, setShare] = useState(0);
  const [saved, setSaved] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const running = state === "running";

  // Fermer l'onglet coupe l'import : le navigateur demande confirmation
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  async function run() {
    setState("running");
    setShare(0);
    setSaved(0);
    setLog([]);
    const add = (line: string) => setLog((l) => [...l, line]);
    try {
      const { rows, counts } = await collect({ log: add, progress: (p) => setShare(p * COLLECT) });
      for (const c of counts) add(`✓ ${c.country === OTHER ? "Autres nationalités" : region.of(c.country)} : ${fmt(c.got)}`);
      if (rows.length < TARGET * 0.98) throw new Error(`seulement ${fmt(rows.length)} personnalités trouvées, rien n'a été modifié`);
      const batch = crypto.randomUUID();
      for (let k = 0; k < rows.length; k += CHUNK) {
        setSaved(await save(batch, rows.slice(k, k + CHUNK).map(toImport)));
        setShare(COLLECT + (1 - COLLECT) * Math.min(1, (k + CHUNK) / rows.length) * 0.98);
      }
      const end = await finishImport(batch);
      if (end.error) throw new Error(end.error);
      add(`✓ ${fmt(end.removed)} anciennes fiches supprimées`);
      clearViewsCache();
      setShare(1);
      setState("done");
    } catch (e) {
      add(`⚠ ${(e as Error).message}`);
      setState("error");
    }
    router.refresh();
  }

  const pct = Math.floor(share * 100);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-gris">
        Refait la base avec les {fmt(TARGET)} personnalités les plus consultées sur Wikipédia en français, par quota de nationalité ({SPORT_MAX * 100} % de sportifs au maximum, dont {FOOTBALL_MAX * 100} % de footballeurs). Les fiches présentes dans une liste, créées ou corrigées à la main sont gardées, les autres sont remplacées. Compte 15 à 30 minutes, page ouverte : Wikipédia limite la vitesse de lecture. Un import interrompu reprend où il en était.
      </p>
      <button type="button" className="btn btn-acide" disabled={running} onClick={run}>
        {running ? `Import… ${pct} %` : "Importer la base"}
      </button>
      {state !== "idle" && (
        <>
          <div className="h-2 w-full bg-[rgba(120,140,220,.2)]" role="progressbar" aria-label="Import" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-acide transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="font-label text-sm uppercase tracking-[.06em]">
            {saved > 0 ? `${fmt(saved)} / ${fmt(TARGET)} personnalités` : "Recherche des plus connus…"}
          </p>
          <ul className="glass max-h-72 overflow-y-auto px-3.5 py-2 text-sm">
            {log.map((l, i) => (
              <li key={i} className={l.startsWith("⚠") ? "text-jaune" : ""}>
                {l}
              </li>
            ))}
          </ul>
        </>
      )}
      {state === "done" && <p className="text-sm text-acide">Import terminé.</p>}
      {state === "error" && <p className="text-sm text-jaune">Import interrompu : aucune ancienne fiche n&apos;a été supprimée. Tu peux le relancer.</p>}
    </div>
  );
}
