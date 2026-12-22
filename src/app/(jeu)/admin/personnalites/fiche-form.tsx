"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { PaysInput, PaysListe, type PaysOption } from "@/components/pays-field";
import { searchPersons, type PersonHit } from "../deces/actions";
import { mergeInto, saveFiche } from "./actions";

export interface FicheData {
  id: string | null;
  name: string;
  birthDate: string;
  deathDate: string;
  sex: "F" | "M" | "X" | "";
  countries: string[];
  categoryId: string;
  description: string;
  photo: string;
  focusX: number;
  focusY: number;
}

const fld = "flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]";

function Preview({ photo, x, y, w, h, label }: { photo: string; x: number; y: number; w: number; h: number; label: string }) {
  return (
    <span className="flex flex-col items-center gap-1.5">
      <span className="block overflow-hidden bg-[#8E7CC3]" style={{ width: w, height: h, borderRadius: `${w / 2}px ${w / 2}px 3px 3px` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={photo} alt="" className="h-full w-full object-cover" style={{ objectPosition: `${x * 100}% ${y * 100}%` }} />}
      </span>
      <span className="text-xs text-gris">{label}</span>
    </span>
  );
}

export function FicheForm({
  data,
  categories,
  countries,
  banner,
}: {
  data: FicheData;
  categories: { id: string; name: string }[];
  countries: PaysOption[];
  banner?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState(saveFiche, undefined);
  const [photo, setPhoto] = useState(data.photo);
  const [x, setX] = useState(data.focusX);
  const [y, setY] = useState(data.focusY);
  const [merge, setMerge] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PersonHit[]>([]);
  const [mergeErr, setMergeErr] = useState<string | null>(null);
  const [merging, startMerge] = useTransition();

  return (
    <form action={action} className="flex flex-col gap-[18px] d:gap-6">
      {banner}
      <input type="hidden" name="id" value={data.id ?? ""} />
      <input type="hidden" name="focus_x" value={x} />
      <input type="hidden" name="focus_y" value={y} />
      <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[440px_minmax(0,1fr)] d:items-start d:gap-7">
        <section className="glass flex flex-col gap-4 px-4 pb-5 pt-4 d:px-6 d:pt-[22px]">
          <h2 className="titre d:text-[22px]">Photo</h2>
          <div className="flex h-[260px] items-center justify-center bg-[#3C3460] d:h-[340px]">
            <span className="block h-[200px] w-[170px] overflow-hidden border-2 border-rose bg-[#8E7CC3] d:h-[260px] d:w-[222px]" style={{ borderRadius: "111px 111px 4px 4px" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photo && <img src={photo} alt="" className="h-full w-full object-cover" style={{ objectPosition: `${x * 100}% ${y * 100}%` }} />}
            </span>
          </div>
          <div className="flex items-end justify-around">
            <Preview photo={photo} x={x} y={y} w={96} h={112} label="Panneau" />
            <Preview photo={photo} x={x} y={y} w={78} h={92} label="Carton" />
            <Preview photo={photo} x={x} y={y} w={34} h={40} label="Liste" />
          </div>
          <label className={fld}>
            Cadrage horizontal
            <input type="range" min={0} max={1} step={0.01} value={x} onChange={(e) => setX(Number(e.target.value))} className="accent-rose" />
          </label>
          <label className={fld}>
            Cadrage vertical
            <input type="range" min={0} max={1} step={0.01} value={y} onChange={(e) => setY(Number(e.target.value))} className="accent-rose" />
          </label>
          <label className={fld}>
            Adresse de la photo
            <input name="photo_path" value={photo} onChange={(e) => setPhoto(e.target.value)} placeholder="https://…" className="champ normal-case tracking-normal" />
          </label>
        </section>

        <div className="flex flex-col gap-[18px] d:gap-6">
          <section className="glass flex flex-col gap-4 px-4 pb-5 pt-4 d:px-6 d:pb-6 d:pt-[22px]">
            <h2 className="titre d:text-[22px]">Fiche</h2>
            <label className={fld}>
              Nom
              <input name="display_name" defaultValue={data.name} required className="champ normal-case tracking-normal" />
            </label>
            <div className="grid grid-cols-2 gap-2.5 d:gap-4">
              <label className={fld}>
                Naissance
                <input name="birth_date" type="date" defaultValue={data.birthDate} required className="champ normal-case tracking-normal" />
              </label>
              <label className={fld}>
                Décès
                <input name="death_date" type="date" defaultValue={data.deathDate} className="champ normal-case tracking-normal" />
              </label>
              <label className={fld}>
                Pays
                <PaysInput name="country_1" list="pays-liste" options={countries} defaultCode={data.countries[0]} />
              </label>
              <label className={fld}>
                2e pays
                <PaysInput name="country_2" list="pays-liste" options={countries} defaultCode={data.countries[1]} placeholder="Binational" />
              </label>
              <PaysListe id="pays-liste" options={countries} />
            </div>
            <label className={fld}>
              Sexe
              <select name="sex" required defaultValue={data.sex} className="champ normal-case tracking-normal">
                <option value="" disabled>
                  Choisir
                </option>
                <option value="F">Femme</option>
                <option value="M">Homme</option>
                <option value="X">Autre</option>
              </select>
            </label>
            <label className={fld}>
              Catégorie
              <select name="category_id" defaultValue={data.categoryId} className="champ normal-case tracking-normal">
                <option value="">—</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={fld}>
              Description
              <textarea name="description" defaultValue={data.description} rows={4} placeholder="Description courte" className="champ py-3 normal-case tracking-normal" />
            </label>
          </section>
          {state?.error && (
            <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
              {state.error}
            </p>
          )}
          <div className="flex flex-col-reverse items-center gap-3 d:flex-row d:justify-between">
            {data.id ? (
              <button type="button" className="text-sm text-[#C9C3B6] underline" onClick={() => setMerge((m) => !m)}>
                Fusionner avec un doublon
              </button>
            ) : (
              <span />
            )}
            <div className="grid w-full grid-cols-2 gap-2.5 d:flex d:w-auto">
              <Link href="/admin/personnalites" className="btn btn-contour">
                Annuler
              </Link>
              <button type="submit" className="btn btn-acide" disabled={pending}>
                {pending ? "…" : "Enregistrer"}
              </button>
            </div>
          </div>
          {merge && data.id && (
            <section className="glass flex flex-col gap-2.5 p-4">
              <p className="text-sm">Choisis la fiche à garder : les listes et décès de celle-ci y seront déplacés.</p>
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  if (e.target.value.trim().length >= 2) searchPersons(e.target.value).then((h) => setHits(h.filter((p) => p.id !== data.id)));
                }}
                placeholder="Rechercher le doublon"
                className="champ"
              />
              {hits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  disabled={merging}
                  onClick={() => startMerge(async () => setMergeErr((await mergeInto(data.id!, h.id))?.error ?? null))}
                  className="ligne ligne-lien flex items-center justify-between px-2 py-2 text-left text-sm"
                >
                  <span>
                    <b>{h.name}</b> · {h.birthDate}
                  </span>
                  <span className="font-label text-xs uppercase text-acide">Garder celle-ci</span>
                </button>
              ))}
              {mergeErr && <p className="text-sm text-rose">{mergeErr}</p>}
            </section>
          )}
        </div>
      </div>
    </form>
  );
}
