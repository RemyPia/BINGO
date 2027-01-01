"use client";

import { Photo } from "@/components/photo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { CandidatePanelContent } from "@/components/candidate-panel";
import { JokerBadge } from "@/components/carton";
import { Jeton, JetonZombie } from "@/components/jeton";
import { Sheet } from "@/components/sheet";
import { countryName, fmtPts, type CandidateView } from "@/lib/carton-types";
import { birthShort } from "@/lib/identity";
import type { Category, ListStatus } from "@/lib/lists";
import type { CriterionProgress } from "@/lib/scoring/progress";
import { removeCandidate, setCategory, setNationality, submitList } from "./actions";
import { Bonuses, countLabel } from "./bonuses";
import { SubmitPanel } from "./submit-panel";

/** `dim` : estompé quand un bonus est sélectionné et que ce candidat n'y compte pas. */
function Cell({ c, dim, onOpen }: { c: CandidateView; dim: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={c.name}
      className={`relative flex h-[116px] flex-col items-center justify-start gap-[3px] px-1 pt-[7px] transition d:h-[160px] d:gap-1 d:pt-3 ${dim ? "opacity-25" : ""} ${c.dead ? "bg-parti" : "bg-creme hover:bg-[#F7F1E2]"}`}
    >
      {c.photo ? (
        <Photo photo={c.photo} className={`block h-[58px] w-[50px] shrink-0 d:h-[86px] d:w-[74px] ${c.dead ? "grayscale" : ""}`} style={{ borderRadius: "28px 28px 3px 3px" }} />
      ) : (
        <span className="block h-[58px] w-[50px] shrink-0 bg-[#D9CFB6] d:h-[86px] d:w-[74px]" style={{ borderRadius: "28px 28px 3px 3px" }} />
      )}
      {c.dead &&
        (c.dead.zombie ? (
          <JetonZombie seed={c.slot} className="!top-[38%] h-[58px] w-[54px] d:h-[83px] d:w-[77px]" />
        ) : (
          <Jeton index={c.deathIndex} className="!top-[38%] h-[68px] w-[64px] d:h-[100px] d:w-[92px]" />
        ))}
      {c.jokers.map((j, i) => (
        <span key={j} className="absolute right-[5px] z-[3] d:right-2" style={{ top: 3 + i * 22 }}>
          <JokerBadge type={j} size={18} />
        </span>
      ))}
      {c.isInsider && <span className="tag absolute left-1/2 top-[54px] z-[3] -translate-x-1/2 bg-acide text-[10px] text-[#0b1405] d:left-auto d:right-1.5 d:top-1.5 d:translate-x-0 d:text-xs">Initié</span>}
      <span className="w-full text-center leading-[1.15]">
        <span className="block truncate text-[10px] font-bold text-[#2A2530] d:text-[13px]">{c.name}</span>
        <span className="block whitespace-nowrap text-[9.5px] text-[#6E6878] d:text-xs">
          {c.age} ans
        </span>
        <span className="block truncate whitespace-nowrap text-[9px] text-[#6E6878] d:text-[11px]">{[birthShort(c.birthDate), c.countries[0] && countryName(c.countries[0])].filter(Boolean).join(" · ")}</span>
        <span className="block font-label text-[11px] tracking-[.04em] text-[#D3157F] d:text-sm">{fmtPts(c.potential)} PTS</span>
      </span>
    </button>
  );
}

/** Une ligne de la liste en cours : le candidat, puis sa catégorie et (s'il en a plusieurs) sa nationalité, au choix du joueur. */
function Row({
  c,
  index,
  dim,
  editable,
  pending,
  category,
  nationality,
  categories,
  onOpen,
  onCategory,
  onNationality,
}: {
  c: CandidateView;
  index: number;
  dim: boolean;
  editable: boolean;
  pending: boolean;
  category: string;
  nationality: string;
  categories: Category[];
  onOpen: () => void;
  onCategory: (id: string) => void;
  onNationality: (code: string) => void;
}) {
  const several = c.countries.length > 1;
  const missing = "!border-rose";
  return (
    <li className={`ligne flex flex-col gap-2 px-3 py-2.5 transition d:px-4 d:py-3 ${dim ? "opacity-25" : ""}`}>
      <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-center gap-3 text-left">
        <span className="w-6 shrink-0 text-center font-titre text-lg leading-none text-gris">{index}</span>
        {c.photo ? (
          <Photo photo={c.photo} className="block h-12 w-10 shrink-0" style={{ borderRadius: "20px 20px 3px 3px" }} />
        ) : (
          <span className="block h-12 w-10 shrink-0 bg-[#3A3550]" style={{ borderRadius: "20px 20px 3px 3px" }} />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-bold">{c.name}</span>
            {c.isInsider && <span className="tag shrink-0 bg-acide text-[10px] text-[#0b1405]">Initié</span>}
          </span>
          <span className="block truncate text-[13px] text-gris">
            {[`${c.age} ans`, birthShort(c.birthDate), ...(several ? [] : c.countries.map(countryName))].join(" · ")}
          </span>
        </span>
        <span className="shrink-0 font-label text-sm tracking-[.04em] text-rose">{fmtPts(c.potential)} PTS</span>
      </button>
      {editable ? (
        <div className={`grid gap-2 pl-9 ${several ? "grid-cols-2" : "grid-cols-1"}`}>
          <select
            aria-label={`Catégorie de ${c.name}`}
            className={`champ !min-h-11 text-sm ${category ? "" : missing}`}
            value={category}
            disabled={pending}
            onChange={(e) => onCategory(e.target.value)}
          >
            <option value="" disabled>
              Catégorie…
            </option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          {several && (
            <select
              aria-label={`Nationalité de ${c.name}`}
              className={`champ !min-h-11 text-sm ${nationality ? "" : missing}`}
              value={nationality}
              disabled={pending}
              onChange={(e) => onNationality(e.target.value)}
            >
              <option value="" disabled>
                Nationalité…
              </option>
              {c.countries.map((code) => (
                <option key={code} value={code}>
                  {countryName(code)}
                </option>
              ))}
            </select>
          )}
        </div>
      ) : (
        <p className="pl-9 text-[13px] text-[#C9C3B6]">
          {[categories.find((cat) => cat.id === category)?.name ?? "Sans catégorie", several ? countryName(nationality || c.countries[0]) : null].filter(Boolean).join(" · ")}
        </p>
      )}
    </li>
  );
}

export function MaListe({
  items,
  categoryOf,
  nationalityOf,
  status,
  rejectionReason,
  message,
  categories,
  selectionPoints,
  bonuses,
  late,
  editable,
  countdown,
}: {
  items: CandidateView[];
  categoryOf: Record<string, string>;
  /** Nationalité choisie, par sélection (candidats à plusieurs nationalités). */
  nationalityOf: Record<string, string>;
  status: ListStatus;
  rejectionReason: string | null;
  /** Message aux admins déjà enregistré avec la liste. */
  message: string | null;
  categories: Category[];
  selectionPoints: number;
  /** Points perdus si la liste est soumise maintenant (après la clôture), 0 sinon. */
  late: number;
  bonuses: CriterionProgress[];
  /** Encore modifiable : brouillon ou liste refusée, avant la révélation (toujours en démo). */
  editable: boolean;
  /** Compte à rebours de la clôture (ou de la révélation) des listes. */
  countdown: ReactNode;
}) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [draft, setDraft] = useState(message ?? "");
  const [pending, start] = useTransition();
  const [bonusCode, setBonusCode] = useState<string | null>(null);
  const carton = useRef<HTMLElement>(null);
  const bonus = bonuses.find((b) => b.code === bonusCode && b.ids.length > 0) ?? null;
  // Le carton n'existe qu'une fois la liste validée : les candidats y sont alors tirés au hasard
  const validated = status === "validated" || status === "locked";
  const open = items.find((c) => c.selectionId === openId) ?? null;
  const slots = Array.from({ length: 20 }, (_, i) => items.find((c) => c.slot === i + 1) ?? null);
  const ordered = [...items].sort((a, b) => a.slot - b.slot);
  const n = items.length;
  // Choix affichés tout de suite, sans attendre le rechargement de la page
  const [cats, setCats] = useState<Record<string, string>>({});
  const [nats, setNats] = useState<Record<string, string>>({});
  const categoryFor = (id: string) => cats[id] ?? categoryOf[id] ?? "";
  const nationalityFor = (id: string) => nats[id] ?? nationalityOf[id] ?? "";
  const missing = ordered.filter((c) => !categoryFor(c.selectionId) || (c.countries.length > 1 && !nationalityFor(c.selectionId))).length;

  const run = (fn: () => Promise<{ error?: string } | undefined>, close = false) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res?.error) setError(res.error);
      else if (close) {
        setOpenId(null);
        setSubmitting(false);
      }
      router.refresh();
    });

  const selectBonus = (code: string | null) => {
    setBonusCode(code);
    // Mobile : le carton est au-dessus des bonus, on y remonte pour voir les candidats concernés
    if (code && carton.current && carton.current.getBoundingClientRect().top < 0) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      carton.current.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    }
  };

  const banner =
    status === "submitted" ? (
      <div className="border border-jaune bg-[rgba(255,201,77,.1)] px-3 py-2.5 text-sm">
        <p>
          <b className="font-label uppercase tracking-[.06em] text-jaune">Liste soumise</b> — en attente de validation par un admin.
        </p>
        {message && <p className="mt-1.5 whitespace-pre-line break-words">{message}</p>}
      </div>
    ) : status === "refused" ? (
      <div className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2.5 text-sm">
        <b className="font-label uppercase tracking-[.06em] text-rose">Liste refusée</b>
        {rejectionReason && <p className="mt-1">{rejectionReason}</p>}
      </div>
    ) : status === "draft" && !editable ? (
      <div className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2.5 text-sm">
        <b className="font-label uppercase tracking-[.06em] text-rose">Listes clôturées</b>
        <p className="mt-1">Ta liste n&apos;a pas été soumise à temps.</p>
      </div>
    ) : late > 0 ? (
      <div className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2.5 text-sm">
        <b className="font-label uppercase tracking-[.06em] text-rose">Liste en retard : −{late} points</b>
        <p className="mt-1">Tu peux encore la soumettre jusqu&apos;à la révélation des listes.</p>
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
    <button type="button" className="btn btn-rose w-full" disabled={pending || n < 20 || missing > 0} onClick={() => {
        setError(null);
        setSubmitting(true);
      }}>
      Soumettre ma liste
    </button>
  );
  const missingNote = editable && n === 20 && missing > 0 && (
    <p className="text-[13px] text-rose">
      {missing === 1 ? "Encore 1 candidat" : `Encore ${missing} candidats`} sans catégorie{ordered.some((c) => c.countries.length > 1) ? " ou nationalité" : ""} : choisis-les pour soumettre.
    </p>
  );

  return (
    <>
      <div className="flex flex-col gap-2 px-5 pt-2 d:grid d:grid-cols-[minmax(0,700px)_minmax(0,1fr)] d:items-start d:gap-7 d:px-0 d:pt-0">
        <div className="flex flex-col gap-2 d:gap-4">
          <div className="d:hidden">{counter}</div>
          {banner}
          {!validated && countdown}
          {!validated && editable && n < 20 && (
            <Link href="/ma-liste/ajouter" className="btn btn-rose w-full">
              + Ajouter un candidat
            </Link>
          )}
          <section
            ref={carton}
            aria-label={validated ? "Mon carton" : "Ma liste"}
            className={`scroll-mt-2 ${validated ? "bg-creme shadow-[0_6px_0_rgba(0,0,0,.6),0_16px_26px_rgba(0,0,0,.55)] d:shadow-[0_8px_0_rgba(0,0,0,.6),0_22px_36px_rgba(0,0,0,.55)]" : "glass"}`}
          >
            {bonus && (
              <div className="flex min-h-11 items-center gap-2.5 bg-rose pl-3.5 text-[#160611]">
                <span role="status" className="min-w-0 flex-1 truncate font-titre text-base uppercase tracking-[.04em]">
                  {bonus.label} · {countLabel(bonus)}
                </span>
                <button type="button" aria-label="Revoir toute la liste" onClick={() => selectBonus(null)} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-lg font-bold">
                  ✕
                </button>
              </div>
            )}
            {validated ? (
              <div className="grid grid-cols-4 gap-px bg-anthracite">
                {slots.map((c, i) => (c ? <Cell key={i} c={c} dim={!!bonus && !bonus.ids.includes(c.selectionId)} onOpen={() => setOpenId(c.selectionId)} /> : <div key={i} className="h-[116px] bg-creme d:h-[160px]" />))}
              </div>
            ) : (
              <>
                {n === 0 ? (
                  <p className="px-3.5 py-6 text-center text-sm text-[#C9C3B6]">
                    Ta liste est vide. Ajoute tes 20 candidats, puis choisis la catégorie de chacun.
                  </p>
                ) : (
                  <ol>
                    {ordered.map((c, i) => (
                      <Row
                        key={c.selectionId}
                        c={c}
                        index={i + 1}
                        dim={!!bonus && !bonus.ids.includes(c.selectionId)}
                        editable={editable}
                        pending={pending}
                        category={categoryFor(c.selectionId)}
                        nationality={nationalityFor(c.selectionId)}
                        categories={categories}
                        onOpen={() => setOpenId(c.selectionId)}
                        onCategory={(id) => {
                          setCats((m) => ({ ...m, [c.selectionId]: id }));
                          run(() => setCategory(c.selectionId, id));
                        }}
                        onNationality={(code) => {
                          setNats((m) => ({ ...m, [c.selectionId]: code }));
                          run(() => setNationality(c.selectionId, code));
                        }}
                      />
                    ))}
                  </ol>
                )}
              </>
            )}
          </section>
          {!validated && (
            <p className="px-1 text-[13px] leading-snug text-gris">
              Ta planche de bingo sera tirée au hasard avec tes 20 candidats quand un admin aura validé ta liste.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 d:sticky d:top-6 d:row-span-2 d:gap-4">
          <div className="hidden d:block">{counter}</div>
          <section className="glass flex items-center justify-between px-3.5 py-2.5 d:px-[22px] d:py-5">
            <p className="label text-os d:font-sans d:text-[15px] d:normal-case d:tracking-normal d:text-[#C9C3B6]">Points de sélection estimés</p>
            <span className="label text-rose d:font-titre d:text-[36px] d:leading-none d:text-acide">{fmtPts(selectionPoints)} PTS</span>
          </section>
          {error && !open && !submitting && (
            <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
              {error}
            </p>
          )}
          {submit}
          {missingNote}
        </div>
        {bonuses.length > 0 && <Bonuses items={bonuses} categories={categories} active={bonus?.code ?? null} onSelect={selectBonus} />}
      </div>

      <Sheet open={submitting && editable} onClose={() => setSubmitting(false)} label="Soumettre ma liste" centered>
        <SubmitPanel
          value={draft}
          late={late}
          onChange={setDraft}
          bonuses={bonuses.filter((b) => b.state === "admin").map((b) => b.label)}
          error={error}
          pending={pending}
          onSubmit={() => run(() => submitList(draft), true)}
        />
      </Sheet>

      <Sheet open={!!open} onClose={() => setOpenId(null)} label={open?.name ?? "Candidat"}>
        {open && (
          <CandidatePanelContent
            c={open}
            hidePickers
            actions={
              editable && (
                <div className="flex flex-col gap-3.5">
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
