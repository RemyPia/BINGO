"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BATCHES, DEAD_YEARS, ENDPOINTS, buildQuery, deathRange, parseResults } from "@/lib/wikidata";
import { importRows } from "./actions";

const CHUNK = 150;
/** Chaque pays passe deux fois : les vivants, puis les morts récents. */
const STEPS = [...BATCHES.map((batch) => ({ batch, dead: false })), ...BATCHES.map((batch) => ({ batch, dead: true }))];

async function fetchBatch(query: string) {
  let last = "";
  for (const endpoint of ENDPOINTS) {
    try {
      const res = await fetch(`${endpoint}?format=json&query=${encodeURIComponent(query)}`, {
        headers: { Accept: "application/sparql-results+json" },
      });
      if (res.ok) return await res.json();
      last = `${new URL(endpoint).host} ${res.status}`;
    } catch (e) {
      last = `${new URL(endpoint).host} : ${(e as Error).message}`;
    }
  }
  throw new Error(last);
}

export function Importer() {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [saved, setSaved] = useState(0);
  const [log, setLog] = useState<string[]>([]);

  async function run() {
    setRunning(true);
    setDone(0);
    setSaved(0);
    setLog([]);
    let total = 0;
    const range = deathRange(new Date().toISOString().slice(0, 10));
    for (const [i, { batch, dead }] of STEPS.entries()) {
      const label = dead ? `${batch.label}, décédés` : batch.label;
      try {
        const json = await fetchBatch(buildQuery(batch, dead ? range : undefined));
        const rows = parseResults(json.results.bindings);
        let batchSaved = 0;
        for (let k = 0; k < rows.length; k += CHUNK) {
          const out = await importRows(rows.slice(k, k + CHUNK), batch.iso);
          if (out.error) throw new Error(out.error);
          batchSaved += out.saved;
        }
        total += batchSaved;
        setSaved(total);
        setLog((l) => [...l, `✓ ${label} : ${batchSaved}`]);
      } catch (e) {
        setLog((l) => [...l, `⚠ ${label} : ${(e as Error).message}`]);
      }
      setDone(i + 1);
    }
    setRunning(false);
    router.refresh();
  }

  const pct = Math.round((done / STEPS.length) * 100);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-gris">
        Personnalités connues, avec photo : les vivants, puis les morts des {DEAD_YEARS} dernières années (Zombie : −1 par candidat déjà mort). L&apos;import se relance sans créer de doublons : les fiches existantes sont mises à jour.
      </p>
      <button type="button" className="btn btn-acide" disabled={running} onClick={run}>
        {running ? `Import… ${pct} %` : "Importer la base"}
      </button>
      {(running || done > 0) && (
        <>
          <div className="h-2 w-full bg-[rgba(120,140,220,.2)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-acide transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="font-label text-sm uppercase tracking-[.06em]">
            {done} / {STEPS.length} paquets · {saved} personnalités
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
      {!running && done === STEPS.length && <p className="text-sm text-acide">Import terminé. Tu peux relancer si un paquet a échoué.</p>}
    </div>
  );
}
