"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { parisDay, parisLabel } from "@/lib/dates";
import { archiveSeason, createNextSeason, deletePlayer, newAccessCode, resetPin, setRegistrations, setRole, setSeasonDate } from "./actions";

export function AccessCode({ registrationsOpen, hasCode, initialCode }: { registrationsOpen: boolean; hasCode: boolean; initialCode: string | null }) {
  const [code, setCode] = useState<string | null>(initialCode);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(registrationsOpen);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="glass flex flex-col gap-3 px-3.5 py-3.5 d:border-0 d:bg-transparent d:p-0">
      <div className="flex gap-2.5">
        <span className="champ flex flex-1 items-center font-titre text-[26px] tracking-[.04em] d:text-[30px]">{code ?? (hasCode ? "••••" : "Aucun code")}</span>
        {code && (
          <button
            type="button"
            aria-label="Copier le code"
            onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true))}
            className="flex w-12 items-center justify-center border border-[rgba(120,140,220,.4)] hover:bg-[rgba(120,140,220,.14)]"
          >
            {copied ? "✓" : "⧉"}
          </button>
        )}
      </div>
      {!code && hasCode && <p className="text-xs text-gris">Code créé avant l&apos;affichage permanent : fais NOUVEAU CODE pour le voir.</p>}
      <button
        type="button"
        className="btn btn-contour"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await newAccessCode();
            if (res.error) setErr(res.error);
            else {
              setCode(res.code!);
              setCopied(false);
            }
          })
        }
      >
        Nouveau code
      </button>
      {err && <p className="text-sm text-rose">{err}</p>}
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-[15px]">
        Inscriptions ouvertes
        <input type="checkbox" className="interrupteur" checked={open} onChange={(e) => (setOpen(e.target.checked), start(() => setRegistrations(e.target.checked)))} />
      </label>
    </div>
  );
}

export function DateRow({ seasonId, field, label, value, past }: { seasonId: string; field: string; label: string; value: string | null; past: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(value ? parisDay(value) : "");
  const [pending, start] = useTransition();
  const shown = value ? parisLabel(value, "short") : "[JJ/MM]";
  return (
    <div className="ligne flex min-h-[52px] items-center gap-2.5 px-3.5 d:min-h-[55px] d:px-0">
      <span className="flex-1 text-[15px]">
        {label}
        {past && <span className="tag ml-2 border border-[rgba(236,230,214,.3)] text-gris">Passé</span>}
      </span>
      {edit ? (
        <>
          <input type="date" value={v} onChange={(e) => setV(e.target.value)} className="champ h-10 min-h-0 w-auto px-2" />
          <button
            type="button"
            disabled={pending}
            className="btn btn-acide min-h-10 px-3 text-sm"
            onClick={() =>
              start(async () => {
                const res = await setSeasonDate(seasonId, field, v);
                if (!res.error) {
                  setEdit(false);
                  router.refresh();
                }
              })
            }
          >
            OK
          </button>
        </>
      ) : (
        <>
          <span className={`font-titre text-xl d:text-2xl ${value ? "" : "text-gris"}`}>{shown}</span>
          <button type="button" aria-label={`Modifier ${label}`} onClick={() => setEdit(true)} className="flex h-10 w-10 items-center justify-center border border-[rgba(120,140,220,.25)] hover:bg-[rgba(120,140,220,.14)]">
            ✎
          </button>
        </>
      )}
    </div>
  );
}

export function PlayerMenu({ userId, pseudo, role, me }: { userId: string; pseudo: string; role: string; me: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [pin, setPin] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  // En bas de l'écran, le menu s'ouvre vers le haut pour ne pas passer sous la barre d'onglets.
  const [up, setUp] = useState(false);
  return (
    <span className="relative">
      <button type="button" aria-label={`Gérer ${pseudo}`} aria-expanded={open} onClick={(e) => (setUp(e.currentTarget.getBoundingClientRect().bottom > window.innerHeight - 320), setPin(null), setErr(null), setConfirm(false), setOpen((o) => !o))} className="flex h-10 w-10 items-center justify-center border border-[rgba(120,140,220,.25)] hover:bg-[rgba(120,140,220,.14)]">
        ⋯
      </button>
      {open && confirm && (
        <span role="alertdialog" aria-label={`Supprimer ${pseudo}`} className={`absolute right-0 z-20 flex w-72 flex-col gap-3 border border-[rgba(255,63,164,.6)] bg-[#0B0E26] p-3.5 text-left text-sm shadow-[0_12px_30px_rgba(0,0,0,.5)] ${up ? "bottom-11" : "top-11"}`}>
          <span>
            <b className="break-words">Supprimer {pseudo} ?</b>
            <span className="mt-1 block text-gris">Compte, liste, jokers et points effacés définitivement.</span>
          </span>
          <span className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
            <button type="button" className="btn btn-contour min-h-11 px-2" disabled={pending} onClick={() => setConfirm(false)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn btn-danger min-h-11 px-2"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await deletePlayer(userId);
                  if (res.error) setErr(res.error);
                  else router.refresh();
                })
              }
            >
              {pending ? "…" : "Supprimer"}
            </button>
          </span>
          {err && <span role="alert" className="text-xs text-rose">{err}</span>}
        </span>
      )}
      {open && !confirm && (
        <span className={`absolute right-0 z-20 flex w-56 flex-col border border-[rgba(120,140,220,.35)] bg-[#0B0E26] py-1 shadow-[0_12px_30px_rgba(0,0,0,.5)] ${up ? "bottom-11" : "top-11"}`}>
          <Link href={`/joueur/${userId}`} className="ligne-lien px-3.5 py-2.5 text-sm">
            Voir son profil
          </Link>
          <Link href={`/admin/listes/${userId}`} className="ligne-lien px-3.5 py-2.5 text-sm">
            Voir sa liste
          </Link>
          {!me &&
            (pin ? (
              <span role="status" className="flex items-baseline justify-between gap-3 px-3.5 py-2 text-sm">
                Nouveau code
                <b className="font-titre text-2xl tracking-[.08em] text-acide">{pin}</b>
              </span>
            ) : (
              <button
                type="button"
                disabled={pending}
                className="ligne-lien px-3.5 py-2.5 text-left text-sm text-acide"
                onClick={() =>
                  start(async () => {
                    const res = await resetPin(userId);
                    setErr(res.error ?? null);
                    setPin(res.pin ?? null);
                  })
                }
              >
                Donner un nouveau code
              </button>
            ))}
          {!me && (
            <button
              type="button"
              disabled={pending}
              className="ligne-lien px-3.5 py-2.5 text-left text-sm text-acide"
              onClick={() =>
                start(async () => {
                  const res = await setRole(userId, role === "admin" ? "user" : "admin");
                  if (res.error) setErr(res.error);
                  else {
                    setOpen(false);
                    router.refresh();
                  }
                })
              }
            >
              {role === "admin" ? "Retirer le rôle Admin" : "Passer Admin"}
            </button>
          )}
          {!me && (
            <button type="button" disabled={pending} className="ligne-lien px-3.5 py-2.5 text-left text-sm text-rose" onClick={() => (setErr(null), setConfirm(true))}>
              Supprimer le joueur
            </button>
          )}
          {err && <span className="px-3.5 py-2 text-xs text-rose">{err}</span>}
        </span>
      )}
    </span>
  );
}

export function ArchiveButton({ year, ended }: { year: number; ended: boolean }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return confirm ? (
    <div className="flex flex-col gap-2.5">
      <p className="text-sm">{!ended && <b className="text-jaune">La saison {year} n&apos;est pas finie. </b>}Archiver la saison {year} ? Le podium entre au palmarès et la saison passe en lecture seule.</p>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" className="btn btn-contour" onClick={() => setConfirm(false)}>
          Annuler
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await archiveSeason();
              if (res.error) setErr(res.error);
              else router.refresh();
            })
          }
        >
          Archiver
        </button>
      </div>
      {err && <p className="text-sm text-rose">{err}</p>}
    </div>
  ) : (
    <button type="button" className="btn btn-danger w-full" onClick={() => setConfirm(true)}>
      Clôturer et archiver la saison {year}
    </button>
  );
}

/** `preparing` : la saison en cours continue, les joueurs composent déjà la liste suivante. */
export function CreateSeason({ year, preparing = false }: { year: number; preparing?: boolean }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const create = () =>
    start(async () => {
      const r = await createNextSeason(year);
      if (r.error) setErr(r.error);
      else router.refresh();
    });
  return (
    <div className="flex flex-col gap-2.5">
      {confirm ? (
        <>
          <p className="text-sm">
            Ouvrir les listes {year} à tous les joueurs ? La saison {year - 1} continue. Les règles et le calendrier sont repris de {year - 1} : vérifie les dates ensuite.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" className="btn btn-contour" onClick={() => setConfirm(false)}>
              Annuler
            </button>
            <button type="button" className="btn btn-acide" disabled={pending} onClick={create}>
              Ouvrir
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="btn btn-acide" disabled={pending} onClick={() => (preparing ? setConfirm(true) : create())}>
          {preparing ? `Préparer la saison ${year}` : `Créer la saison ${year}`}
        </button>
      )}
      {err && <p className="text-sm text-rose">{err}</p>}
    </div>
  );
}
