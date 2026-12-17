"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { CandidatePanelContent } from "@/components/candidate-panel";
import { Icon } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { Stele } from "@/components/stele";
import { fmtPts, type CandidateView } from "@/lib/carton-types";
import { birthShort, countries } from "@/lib/identity";
import type { Category } from "@/lib/lists";
import { addCandidate } from "../actions";

const selectCls =
  "min-h-8 cursor-pointer appearance-none border border-[rgba(236,230,214,.45)] bg-[rgba(8,11,32,.62)] px-2.5 pr-6 font-label text-[13px] uppercase tracking-[.06em] text-os d:min-h-[42px] d:w-[150px] d:border-[rgba(120,140,220,.4)] d:px-3.5 d:font-sans d:text-sm d:normal-case d:tracking-normal";
const arrow = { backgroundImage: "linear-gradient(45deg,transparent 50%,#ECE6D6 50%),linear-gradient(135deg,#ECE6D6 50%,transparent 50%)", backgroundPosition: "calc(100% - 14px) 50%, calc(100% - 9px) 50%", backgroundSize: "5px 5px", backgroundRepeat: "no-repeat" };

/** Recherche + filtres (Catégorie, Âge, Nationalité, Tri). Se relance à chaque changement. */
export function Filters({ categories, values, replace }: { categories: Category[]; values: Record<string, string>; replace?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const submit = () => form.current?.requestSubmit();
  const sel = (name: string, label: string, opts: [string, string][]) => (
    <select name={name} defaultValue={values[name]} aria-label={label} onChange={submit} className={selectCls} style={arrow}>
      <option value="">{label}</option>
      {opts.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
  return (
    <form ref={form} role="search" className="flex flex-col gap-2.5 d:gap-4">
      {replace && <input type="hidden" name="remplacer" value={replace} />}
      <label className="relative block">
        <span className="sr-only">Rechercher une personnalité</span>
        <span className="pointer-events-none absolute left-4 top-1/2 hidden -translate-y-1/2 text-gris d:block">
          <Icon name="recherche" size={18} />
        </span>
        <input name="q" type="search" defaultValue={values.q} placeholder="Rechercher une personnalité" autoComplete="off" className="champ d:min-h-[52px] d:pl-12" />
      </label>
      <div className="flex flex-wrap gap-1.5 d:gap-2">
        {sel("cat", "Catégorie", categories.map((c) => [c.id, c.name]))}
        {sel("age", "Âge", [
          ["0-39", "Moins de 40 ans"],
          ["40-59", "40-59 ans"],
          ["60-79", "60-79 ans"],
          ["80-89", "80-89 ans"],
          ["90+", "90 ans et plus"],
        ])}
        {sel("nat", "Nationalité", [
          ["FR", "France"],
          ["etranger", "Étranger"],
        ])}
        <select name="tri" defaultValue={values.tri} aria-label="Tri" onChange={submit} className={selectCls} style={arrow}>
          <option value="">Plus connus</option>
          <option value="az">Tri A→Z</option>
          <option value="age">Plus âgés</option>
          <option value="jeunes">Plus jeunes</option>
          <option value="points">Plus de points</option>
        </select>
      </div>
    </form>
  );
}

function AddButton({ personalityId, replace, onDone }: { personalityId: string; replace?: string; onDone?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        className="btn btn-rose min-h-9 px-3 text-sm d:min-h-[38px] d:w-[119px] d:text-lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await addCandidate(personalityId, replace);
            if (res.error) setError(res.error);
            else {
              onDone?.();
              if (replace) router.push("/ma-liste");
              else router.refresh();
            }
          })
        }
      >
        {pending ? "…" : "Ajouter"}
      </button>
      {error && (
        <span role="alert" className="max-w-[140px] text-right text-[11px] text-rose">
          {error}
        </span>
      )}
    </span>
  );
}

const InList = () => <span className="whitespace-nowrap font-label text-[13px] tracking-[.06em] text-gris d:border d:border-acide d:px-2 d:py-1 d:text-acide">✓ DANS TA LISTE</span>;

export function Results({ items, inList, replace }: { items: CandidateView[]; inList: string[]; replace?: string }) {
  const [open, setOpen] = useState<CandidateView | null>(null);
  const has = new Set(inList);
  return (
    <>
      <section className="glass px-3.5 py-1 d:p-0">
        {items.length === 0 && <p className="py-4 text-sm text-gris d:px-4">Aucune personnalité trouvée.</p>}
        {items.map((r) => (
          <div key={r.personalityId} className="ligne flex items-center gap-3 py-2 d:ligne-lien d:min-h-[65px] d:gap-3.5 d:px-4 d:py-0">
            <Stele photo={r.photo} name={r.name} dead={!!r.dead} w={40} h={46} />
            <button type="button" onClick={() => setOpen(r)} className="min-w-0 flex-1 text-left d:grid d:grid-cols-[minmax(0,1fr)_200px] d:items-center d:gap-4">
              <span className="block min-w-0">
                <span className="block truncate text-[15px] font-bold">{r.name}</span>
                {r.categoryName && <span className="block truncate text-[13px] text-gris">{r.categoryName}</span>}
                <span className="block truncate text-[13px] text-gris">{[`${birthShort(r.birthDate)} (${r.age} ans)`, countries(r.countries)].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="mt-0.5 block font-label text-[13px] tracking-[.06em] text-rose d:mt-0 d:text-sm">{fmtPts(r.potential)} PTS POTENTIELS</span>
            </button>
            {has.has(r.personalityId) ? <InList /> : !r.dead && <AddButton personalityId={r.personalityId} replace={replace} />}
          </div>
        ))}
      </section>
      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.name ?? "Candidat"}>
        {open && (
          <CandidatePanelContent
            c={open}
            hidePickers
            actions={has.has(open.personalityId) ? <InList /> : !open.dead && <AddButton personalityId={open.personalityId} replace={replace} onDone={() => setOpen(null)} />}
          />
        )}
      </Sheet>
    </>
  );
}
