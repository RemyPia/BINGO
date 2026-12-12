"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CandidatePanelContent } from "@/components/candidate-panel";
import { JokerBadge } from "@/components/carton";
import { Jeton } from "@/components/jeton";
import { Sheet } from "@/components/sheet";
import { fmtMult, fmtPts, type CandidateView } from "@/lib/carton-types";
import { birthShort } from "@/lib/identity";
import type { Category, ListStatus } from "@/lib/lists";
import { removeCandidate, setCategory, submitList, toggleInsider } from "./actions";

function Cell({ c, onOpen }: { c: CandidateView; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={c.name}
      className={`relative flex h-[116px] flex-col items-center justify-start gap-[3px] px-1 pt-[7px] transition-colors d:h-[160px] d:gap-1 d:pt-3 ${c.dead ? "bg-parti" : "bg-creme hover:bg-[#F7F1E2]"}`}
    >
      {c.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.photo} alt="" className={`block h-[58px] w-[50px] shrink-0 object-cover object-top d:h-[86px] d:w-[74px] ${c.dead ? "grayscale" : ""}`} style={{ borderRadius: "28px 28px 3px 3px" }} />
      ) : (
        <span className="block h-[58px] w-[50px] shrink-0 bg-[#D9CFB6] d:h-[86px] d:w-[74px]" style={{ borderRadius: "28px 28px 3px 3px" }} />
      )}
      {c.dead && <Jeton index={c.deathIndex} className="!top-[38%] h-[68px] w-[64px] d:h-[100px] d:w-[92px]" />}
      {c.jokers.map((j, i) => (
        <span key={j} className="absolute right-[5px] z-[3] d:right-2" style={{ top: 3 + i * 22 }}>
          <JokerBadge type={j} size={18} />
        </span>
      ))}
      {c.isInsider && <span className="tag absolute left-1/2 top-[54px] z-[3] -translate-x-1/2 bg-acide text-[10px] text-[#0b1405] d:left-auto d:right-1.5 d:top-1.5 d:translate-x-0 d:text-xs">Initié</span>}
      <span className="w-full text-center leading-[1.15]">
        <span className="block truncate text-[10px] font-bold text-[#2A2530] d:text-[13px]">{c.name}</span>
        <span className="block whitespace-nowrap text-[9.5px] text-[#6E6878] d:text-xs">
          {c.age} ans · {fmtMult(c.multiplier)}
        </span>
        <span className="block whitespace-nowrap text-[9px] text-[#6E6878] d:text-[11px]">{[birthShort(c.birthDate), c.countries[0]].filter(Boolean).join(" · ")}</span>
        <span className="block font-label text-[11px] tracking-[.04em] text-[#D3157F] d:text-sm">{fmtPts(c.potential)} PTS</span>
      </span>
    </button>
  );
}

function AddCell({ slot, editable }: { slot: number; editable: boolean }) {
  const inner = (
    <span
      className="flex h-[58px] w-[50px] items-center justify-center border-2 border-dashed border-[#8F8A9E] font-titre text-[26px] text-[#6E6878] d:h-[86px] d:w-[74px] d:border-[#B5AA90] d:text-[30px]"
      style={{ borderRadius: "28px 28px 3px 3px" }}
    >
      +
    </span>
  );
  return editable ? (
    <Link href="/ma-liste/ajouter" aria-label={`Ajouter un candidat, place ${slot}`} className="flex h-[116px] items-center justify-center bg-creme hover:bg-[#F7F1E2] d:h-[160px] d:bg-[#E9DFC6]">
      {inner}
    </Link>
  ) : (
    <div className="h-[116px] bg-creme d:h-[160px]" />
  );
}

export function MaListe({
  items,
  categoryOf,
  status,
  rejectionReason,
  categories,
  selectionPoints,
}: {
  items: CandidateView[];
  categoryOf: Record<string, string>;
  status: ListStatus;
  rejectionReason: string | null;
  categories: Category[];
  selectionPoints: number;
}) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const editable = status === "draft" || status === "refused";
  const open = items.find((c) => c.selectionId === openId) ?? null;
  const slots = Array.from({ length: 20 }, (_, i) => items.find((c) => c.slot === i + 1) ?? null);
  const n = items.length;

  const run = (fn: () => Promise<{ error?: string } | undefined>, close = false) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res?.error) setError(res.error);
      else if (close) setOpenId(null);
      router.refresh();
    });

  const banner =
    status === "submitted" ? (
      <p className="border border-jaune bg-[rgba(255,201,77,.1)] px-3 py-2.5 text-sm">
        <b className="font-label uppercase tracking-[.06em] text-jaune">Liste soumise</b> — en attente de validation par un admin.
      </p>
    ) : status === "refused" ? (
      <div className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2.5 text-sm">
        <b className="font-label uppercase tracking-[.06em] text-rose">Liste refusée</b>
        {rejectionReason && <p className="mt-1">{rejectionReason}</p>}
      </div>
    ) : status === "validated" || status === "locked" ? (
      <p className="border border-acide bg-[rgba(108,255,79,.1)] px-3 py-2.5 text-sm">
        <b className="font-label uppercase tracking-[.06em] text-acide">Liste validée ✓</b>
      </p>
    ) : null;

  const counter = (
    <section className="glass flex flex-col gap-2 px-3.5 py-2.5 d:gap-3 d:px-[22px] d:py-5">
      <span className="label hidden text-[13px] d:block">Candidats</span>
      <span className="font-titre text-[38px] leading-none d:text-[64px]">
        {n}
        <span className="text-xl text-gris d:text-[32px]"> / 20</span>
      </span>
      <div className="h-1.5 bg-[rgba(236,230,214,.15)] d:h-2">
        <div className="h-full bg-rose" style={{ width: `${(n / 20) * 100}%` }} />
      </div>
    </section>
  );
  const submit = editable && (
    <button type="button" className="btn btn-rose w-full" disabled={pending || n < 20} onClick={() => run(() => submitList())}>
      Soumettre ma liste
    </button>
  );

  return (
    <>
      <div className="flex flex-col gap-2 px-5 pt-2 d:grid d:grid-cols-[minmax(0,700px)_minmax(0,1fr)] d:items-start d:gap-7 d:px-0 d:pt-0">
        <div className="flex flex-col gap-2 d:gap-4">
          <div className="d:hidden">{counter}</div>
          {banner}
          <section aria-label="Ma liste" className="bg-creme shadow-[0_6px_0_rgba(0,0,0,.6),0_16px_26px_rgba(0,0,0,.55)] d:shadow-[0_8px_0_rgba(0,0,0,.6),0_22px_36px_rgba(0,0,0,.55)]">
            <div className="grid grid-cols-4 gap-px bg-anthracite">
              {slots.map((c, i) => (c ? <Cell key={i} c={c} onOpen={() => setOpenId(c.selectionId)} /> : <AddCell key={i} slot={i + 1} editable={editable} />))}
            </div>
          </section>
        </div>
        <div className="flex flex-col gap-2 d:sticky d:top-6 d:gap-4">
          <div className="hidden d:block">{counter}</div>
          <section className="glass flex items-center justify-between px-3.5 py-2.5 d:px-[22px] d:py-5">
            <p className="label text-os d:font-sans d:text-[15px] d:normal-case d:tracking-normal d:text-[#C9C3B6]">Points de sélection estimés</p>
            <span className="label text-rose d:font-titre d:text-[36px] d:leading-none d:text-acide">{fmtPts(selectionPoints)} PTS</span>
          </section>
          {error && !open && (
            <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
              {error}
            </p>
          )}
          {editable && n < 20 && (
            <Link href="/ma-liste/ajouter" className="btn btn-contour hidden d:flex">
              + Ajouter un candidat
            </Link>
          )}
          {submit}
        </div>
      </div>

      <Sheet open={!!open} onClose={() => setOpenId(null)} label={open?.name ?? "Candidat"}>
        {open && (
          <CandidatePanelContent
            c={open}
            hidePickers
            actions={
              editable && (
                <div className="flex flex-col gap-3.5">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-sm uppercase tracking-[.08em]">Catégorie</span>
                    <select className="champ" value={categoryOf[open.selectionId] ?? ""} disabled={pending} onChange={(e) => run(() => setCategory(open.selectionId, e.target.value))}>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center justify-between gap-3">
                    <span className="text-sm">
                      <b className="font-label uppercase tracking-[.06em]">Délit d&apos;initié</b>
                      <span className="block text-xs text-gris">Un seul par liste.</span>
                    </span>
                    <input type="checkbox" className="interrupteur" checked={open.isInsider} disabled={pending} onChange={() => run(() => toggleInsider(open.selectionId))} />
                  </label>
                  {error && (
                    <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
                      {error}
                    </p>
                  )}
                  <Link href={`/ma-liste/ajouter?remplacer=${open.selectionId}`} className="btn btn-rose">
                    Remplacer
                  </Link>
                  <button type="button" className="btn btn-contour" disabled={pending} onClick={() => run(() => removeCandidate(open.selectionId), true)}>
                    Retirer de ma liste
                  </button>
                </div>
              )
            }
          />
        )}
      </Sheet>
    </>
  );
}
