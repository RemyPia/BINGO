"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";
import { Avatar } from "@/components/avatar";
import { PinInput } from "@/components/pin-input";
import { Sheet } from "@/components/sheet";
import { exportAvatar } from "@/lib/avatar-image";
import { changePin, deleteAccount, saveAvatar, saveIdentity } from "./actions";

/** Recadre en carré et convertit en WebP, ou en JPEG sur iPhone (192 px), dans le navigateur. */
async function toAvatar(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const size = 192;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  return exportAvatar(canvas);
}

const field = "flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]";

export function CompteForm({
  pseudo,
  firstName,
  lastName,
  fullName,
  avatar,
  birthDate,
  birthDateLockedUntil,
}: {
  pseudo: string;
  firstName: string;
  lastName: string;
  fullName: string;
  avatar: string | null;
  /** AAAA-MM-JJ, ou "" si inconnue. */
  birthDate: string;
  /** Date (en toutes lettres) à partir de laquelle elle redevient modifiable ; null : modifiable. */
  birthDateLockedUntil: string | null;
}) {
  const router = useRouter();
  const [state, action, saving] = useActionState(saveIdentity, undefined);
  const [pinState, pinAction, pinSaving] = useActionState(changePin, undefined);
  const [pinOpen, setPinOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(avatar);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPreview(await toAvatar(f));
      setErr(null);
    } catch {
      setErr("Image illisible.");
    }
  };
  const validate = () =>
    start(async () => {
      const res = await saveAvatar(preview);
      if (res.error) setErr(res.error);
      else {
        setOpen(false);
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col gap-3.5 d:grid d:grid-cols-[320px_minmax(0,1fr)] d:items-start d:gap-7">
      <section className="flex flex-col gap-3.5 d:glass d:items-center d:gap-2.5 d:px-6 d:py-7 d:text-center">
        <div className="flex items-center gap-4 d:flex-col d:gap-2.5">
          <span className="d:hidden">
            <Avatar pseudo={pseudo} url={avatar} size={72} />
          </span>
          <span className="hidden d:block">
            <Avatar pseudo={pseudo} url={avatar} size={96} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-titre text-[28px] uppercase leading-none [overflow-wrap:anywhere] d:mt-1.5 d:text-[34px]">{pseudo}</span>
            {fullName && <span className="mt-1 text-[13px] text-gris d:mt-2.5 d:text-sm">{fullName}</span>}
          </span>
        </div>
        <button type="button" className="btn btn-contour w-full d:mt-3 d:w-auto" onClick={() => (setPreview(avatar), setOpen(true))}>
          Changer d&apos;avatar
        </button>
      </section>

      <div className="flex flex-col gap-3.5 d:gap-6">
        <form action={action} className="flex flex-col gap-3.5 d:glass d:gap-4 d:px-6 d:pb-6 d:pt-[22px]">
          <h2 className="titre d:text-[22px]">Identité</h2>
          <div className="flex flex-col gap-3.5 d:grid d:grid-cols-2 d:gap-4">
            <label className={field}>
              Pseudo
              <input name="pseudo" defaultValue={pseudo} required minLength={2} maxLength={28} className="champ normal-case tracking-normal" />
            </label>
            <div className="grid grid-cols-2 gap-2.5 d:contents">
              <label className={field}>
                Prénom
                <input name="first_name" defaultValue={firstName} className="champ normal-case tracking-normal" />
              </label>
              <label className={field}>
                Nom
                <input name="last_name" defaultValue={lastName} className="champ normal-case tracking-normal" />
              </label>
            </div>
            <label className={field}>
              Date de naissance
              <input
                name="birth_date"
                type="date"
                defaultValue={birthDate}
                min="1900-01-01"
                max={new Date().toISOString().slice(0, 10)}
                disabled={!!birthDateLockedUntil}
                className="champ normal-case tracking-normal disabled:opacity-60"
              />
              <span className="font-sans text-xs normal-case tracking-normal text-gris">
                {birthDateLockedUntil ? `Modifiable à nouveau le ${birthDateLockedUntil}.` : "Modifiable une fois par an."}
              </span>
            </label>
          </div>
          {state?.error && (
            <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
              {state.error}
            </p>
          )}
          {state?.ok && (
            <p role="status" className="border border-acide bg-[rgba(108,255,79,.1)] px-3 py-2 text-sm">
              {state.ok}
            </p>
          )}
          <button type="submit" className="btn btn-rose d:self-end" disabled={saving}>
            {saving ? "…" : "Enregistrer"}
          </button>
        </form>

        <section className="flex flex-col gap-3.5 d:glass d:gap-4 d:px-6 d:pb-6 d:pt-[22px]">
          <h2 className="titre hidden d:block d:text-[22px]">Sécurité</h2>
          <div className="flex flex-col items-center gap-5 d:flex-row d:justify-between">
            <button type="button" className="btn btn-contour w-full d:w-auto" onClick={() => setPinOpen(true)}>
              Changer mon code
            </button>
            {confirmDelete ? (
              <span className="flex flex-wrap items-center justify-center gap-2 text-sm">
                Supprimer définitivement ton compte ?
                <button type="button" className="btn btn-danger min-h-10 px-4" disabled={pending} onClick={() => start(async () => setErr((await deleteAccount())?.error ?? null))}>
                  Oui, supprimer
                </button>
                <button type="button" className="text-gris underline" onClick={() => setConfirmDelete(false)}>
                  Annuler
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="font-label text-sm uppercase tracking-[.06em] text-rose d:font-sans d:normal-case d:tracking-normal d:underline">
                Supprimer mon compte
              </button>
            )}
          </div>
          {err && !open && <p className="text-sm text-rose">{err}</p>}
        </section>
      </div>

      <Sheet open={pinOpen} onClose={() => setPinOpen(false)} label="Changer mon code" centered>
        <form action={pinAction} className="flex flex-col gap-4 d:gap-5">
          <h2 className="titre pr-10 d:text-[22px]">Changer mon code</h2>
          <label className={field}>
            Code actuel
            <PinInput name="current" />
          </label>
          <label className={field}>
            Nouveau code
            <PinInput name="next" visible />
          </label>
          <p className="-mt-2 text-xs text-gris">Les admins voient ce code : ne mets pas celui de ta carte ou de ton téléphone.</p>
          {pinState?.error && (
            <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
              {pinState.error}
            </p>
          )}
          {pinState?.ok && (
            <p role="status" className="border border-acide bg-[rgba(108,255,79,.1)] px-3 py-2 text-sm">
              {pinState.ok}
            </p>
          )}
          <button type="submit" className="btn btn-rose" disabled={pinSaving}>
            {pinSaving ? "…" : "Valider"}
          </button>
        </form>
      </Sheet>

      <Sheet open={open} onClose={() => setOpen(false)} label="Changer d'avatar" centered>
        <div className="flex flex-col gap-4 d:gap-5">
          <h2 className="titre pr-10 d:text-[22px]">Changer d&apos;avatar</h2>
          <div className="flex items-center gap-4">
            <Avatar pseudo={pseudo} url={preview} size={96} />
            <div className="flex flex-1 flex-col gap-2">
              <button type="button" className="btn btn-contour min-h-11 px-2" onClick={() => file.current?.click()}>
                Importer une photo
              </button>
              <button type="button" className="btn btn-contour min-h-11 px-2" onClick={() => setPreview(null)}>
                Mes initiales
              </button>
              <input ref={file} type="file" accept="image/*" className="sr-only" onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = ""; // permet de reprendre la même photo
                }} />
            </div>
          </div>
          {err && <p className="text-sm text-rose">{err}</p>}
          <button type="button" className="btn btn-rose" disabled={pending} onClick={validate}>
            Valider
          </button>
        </div>
      </Sheet>
    </div>
  );
}
