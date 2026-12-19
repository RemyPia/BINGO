"use client";

import { useActionState } from "react";
import { PaysInput, PaysListe, type PaysOption } from "@/components/pays-field";
import type { Category } from "@/lib/lists";
import { createCandidate } from "../actions";

const label = "flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]";

export function CreerForm({
  categories,
  countries,
  replace,
  insiderName,
}: {
  categories: Category[];
  countries: PaysOption[];
  replace: string;
  insiderName?: string;
}) {
  const [state, action, pending] = useActionState(createCandidate, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {replace && <input type="hidden" name="replace" value={replace} />}
      <div className="grid grid-cols-2 gap-2.5">
        <label className={label}>
          Prénom
          <input name="first_name" className="champ normal-case tracking-normal" autoComplete="off" />
        </label>
        <label className={label}>
          Nom
          <input name="last_name" required className="champ normal-case tracking-normal" autoComplete="off" />
        </label>
      </div>
      <label className={label}>
        Date de naissance
        <input name="birth_date" type="date" required className="champ normal-case tracking-normal" />
      </label>
      <label className={label}>
        Sexe
        <select name="sex" className="champ normal-case tracking-normal" defaultValue="F">
          <option value="F">Femme</option>
          <option value="M">Homme</option>
          <option value="X">Autre</option>
        </select>
      </label>
      <label className={label}>
        Pays
        <PaysInput name="country" list="pays-liste" options={countries} required />
        <PaysListe id="pays-liste" options={countries} />
      </label>
      <label className={label}>
        Catégorie
        <select name="category_id" required className="champ normal-case tracking-normal" defaultValue="">
          <option value="" disabled>
            Choisir
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Description
        <textarea
          name="description"
          required
          rows={3}
          maxLength={300}
          placeholder="Qui est-ce ? Ex. : chanteur de variété, ancienne ministre, mon voisin…"
          className="champ py-3 normal-case tracking-normal"
        />
      </label>
      <label className="flex items-center justify-between gap-3">
        <span className="text-sm">
          <b className="font-label uppercase tracking-[.06em]">Délit d&apos;initié</b>
          <span className="block text-xs text-gris">{insiderName ? `Déjà utilisé pour ${insiderName}.` : "Je connais cette personne personnellement. Un seul par liste."}</span>
        </span>
        <input type="checkbox" name="is_insider" className="interrupteur disabled:cursor-not-allowed disabled:opacity-40" defaultChecked={state?.insider ?? false} disabled={!!insiderName} />
      </label>
      {state?.error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn-rose" disabled={pending}>
        {pending ? "…" : "Créer et ajouter"}
      </button>
    </form>
  );
}
