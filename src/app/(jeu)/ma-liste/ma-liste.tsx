"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Sheet } from "@/components/sheet";
import { Stele } from "@/components/stele";
import { birthLong, birthShort, countries } from "@/lib/identity";
import type { Candidate, Category, ListStatus } from "@/lib/lists";
import { removeCandidate, setCategory, submitList, toggleInsider } from "./actions";

const fmt = (n: number) => String(n).replace(".", ",");
const mult = (m: number | null) => (m === null ? "×?" : `×${fmt(m)}`);

export function MaListe({
  candidates,
  status,
  rejectionReason,
  categories,
  selectionPoints,
}: {
  candidates: Candidate[];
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
  const open = candidates.find((c) => c.selectionId === openId) ?? null;
  const slots = Array.from({ length: 20 }, (_, i) => candidates.find((c) => c.slot === i + 1) ?? null);

  const run = (fn: () => Promise<{ error?: string } | undefined>, close = false) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res?.error) setError(res.error);
      else if (close) setOpenId(null);
      router.refresh();
    });

  return (
    <>
      {status === "submitted" && (
        <p className="mx-5 mb-4 border border-jaune bg-[rgba(255,201,77,.1)] px-3 py-2.5 text-sm">
          <b className="font-label uppercase tracking-[.06em] text-jaune">Liste soumise</b> — en attente de validation par un admin.
        </p>
      )}
      {status === "refused" && (
        <div className="mx-5 mb-4 border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2.5 text-sm">
          <b className="font-label uppercase tracking-[.06em] text-rose">Liste refusée</b>
          {rejectionReason && <p className="mt-1">{rejectionReason}</p>}
        </div>
      )}
      {(status === "validated" || status === "locked") && (
        <p className="mx-5 mb-4 border border-acide bg-[rgba(108,255,79,.1)] px-3 py-2.5 text-sm">
          <b className="font-label uppercase tracking-[.06em] text-acide">Liste validée ✓</b>
        </p>
      )}

      <div className="mx-5 grid grid-cols-4 gap-px bg-anthracite shadow-[0_8px_24px_rgba(0,0,0,.45)]" role="list" aria-label="Ma liste">
        {slots.map((c, i) =>
          c ? (
            <button
              key={i}
              type="button"
              role="listitem"
              onClick={() => setOpenId(c.selectionId)}
              className={`relative flex flex-col items-center gap-0.5 px-0.5 pb-1.5 pt-2 text-center ${c.deathDate ? "bg-parti" : "bg-creme"}`}
            >
              <Stele photo={c.photo} name={c.name} dead={!!c.deathDate} w={50} h={60} />
              {c.isInsider && <span className="tag absolute left-0.5 top-0.5 bg-acide text-[9px] text-[#0b1405]">Initié</span>}
              <span className="line-clamp-2 w-full text-[10px] font-bold leading-tight text-anthracite">{c.name}</span>
              <span className="text-[9px] leading-tight text-[#5f5a50]">
                {c.age} ans · {mult(c.multiplier)}
              </span>
              <span className="text-[9px] leading-tight text-[#5f5a50]">
                {[birthShort(c.birthDate), c.nationalities[0]].filter(Boolean).join(" · ")}
              </span>
              <span className="font-label text-[10px] leading-tight text-anthracite">{fmt(c.points)} PTS</span>
            </button>
          ) : editable ? (
            <Link
              key={i}
              href="/ma-liste/ajouter"
              role="listitem"
              aria-label={`Case ${i + 1} : ajouter un candidat`}
              className="flex min-h-[130px] items-center justify-center bg-creme text-3xl font-light text-[#9C9483]"
            >
              +
            </Link>
          ) : (
            <div key={i} role="listitem" className="min-h-[130px] bg-creme" />
          ),
        )}
      </div>

      <div className="mx-5 mt-4 flex flex-col gap-3">
        <div className="glass flex items-center justify-between px-4 py-3">
          <span className="label">Points de sélection estimés</span>
          <span className="font-titre text-xl">{fmt(selectionPoints)} PTS</span>
        </div>
        {error && !open && (
          <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
            {error}
          </p>
        )}
        {editable && (
          <button
            type="button"
            className="btn btn-rose"
            disabled={pending || candidates.length < 20}
            onClick={() => run(() => submitList())}
          >
            {candidates.length < 20 ? `Soumettre ma liste (${candidates.length} / 20)` : "Soumettre ma liste"}
          </button>
        )}
      </div>

      <Sheet open={!!open} onClose={() => setOpenId(null)} label={open?.name ?? "Candidat"}>
        {open && (
          <div className="flex flex-col gap-4">
            <div className="flex items-end gap-4 pr-10">
              <Stele photo={open.photo} name={open.name} dead={!!open.deathDate} w={84} h={100} />
              <div className="min-w-0 pb-1">
                <h2 className="font-titre text-2xl uppercase leading-none">{open.name}</h2>
                {open.categoryName && <p className="mt-1 text-sm text-gris">{open.categoryName}</p>}
                <p className="mt-0.5 text-sm text-gris">
                  {[birthLong(open.birthDate, open.sex), countries(open.nationalities)].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                ["Âge", `${open.age} ans`],
                ["Mult.", mult(open.multiplier)],
                ["Pts pot.", fmt(open.points)],
              ].map(([k, v]) => (
                <div key={k} className="glass px-2 py-2 text-center">
                  <p className="label">{k}</p>
                  <p className="font-titre text-xl">{v}</p>
                </div>
              ))}
            </div>
            {open.description && <p className="text-sm text-gris">{open.description}</p>}
            {open.deathDate && (
              <p className="tag self-start bg-parti text-anthracite">Décédé le {new Date(open.deathDate).toLocaleDateString("fr-FR")}</p>
            )}
            {editable && (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="label">Catégorie</span>
                  <select
                    className="champ"
                    value={open.categoryId ?? ""}
                    disabled={pending}
                    onChange={(e) => run(() => setCategory(open.selectionId!, e.target.value))}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className={`btn border-2 ${open.isInsider ? "border-acide bg-acide text-[#0b1405]" : "border-[rgba(120,140,220,.4)] text-os"}`}
                  disabled={pending}
                  onClick={() => run(() => toggleInsider(open.selectionId!))}
                >
                  {open.isInsider ? "Délit d'initié ✓" : "Délit d'initié"}
                </button>
                {error && (
                  <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
                    {error}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <Link href={`/ma-liste/ajouter?remplacer=${open.selectionId}`} className="btn btn-contour">
                    Remplacer
                  </Link>
                  <button
                    type="button"
                    className="btn bg-[rgba(255,63,164,.14)] text-rose"
                    disabled={pending}
                    onClick={() => run(() => removeCandidate(open.selectionId!), true)}
                  >
                    Retirer
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
