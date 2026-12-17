"use server";

import { z } from "zod";
import { getCurrentProfile } from "@/lib/data";
import { normalizeName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";

const rowSchema = z.object({
  wikidataId: z.string().regex(/^Q\d+$/),
  name: z.string().min(1).max(200),
  birthDate: z.iso.date(),
  deathDate: z.iso.date().optional(),
  sex: z.enum(["F", "M", "X"]).nullable(),
  photo: z.url(),
  photoPage: z.url(),
  description: z.string().max(500).nullable(),
  countries: z.array(z.string().regex(/^[A-Z]{2}$/)),
  category: z.string().nullable(),
  sitelinks: z.number(),
});

/** Enregistre un paquet de personnalités Wikidata (création ou mise à jour par identifiant Wikidata). */
export async function importRows(rows: unknown[], primaryIso?: string): Promise<{ saved: number; error?: string }> {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") return { saved: 0, error: "Réservé aux admins." };
  const parsed = z.array(rowSchema).safeParse(rows);
  if (!parsed.success) return { saved: 0, error: "Données invalides." };
  const supabase = await createClient();
  const { data: cats } = await supabase.from("categories").select("id, name");
  const catId = new Map((cats ?? []).map((c) => [c.name, c.id as string]));

  // Une même personne (nom + date de naissance) ne doit apparaître qu'une fois
  const seen = new Set<string>();
  const items = parsed.data.filter((r) => {
    const key = `${normalizeName(r.name)}|${r.birthDate}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const records = items.map((r) => {
    const parts = r.name.split(" ");
    return {
      wikidata_id: r.wikidataId,
      display_name: r.name,
      first_name: parts.length > 1 ? parts.slice(0, -1).join(" ") : null,
      last_name: parts[parts.length - 1],
      name_normalized: normalizeName(r.name),
      birth_date: r.birthDate,
      // Vivants : colonne non envoyée, une date saisie par un admin reste en place
      ...(r.deathDate ? { death_date: r.deathDate } : {}),
      sex: r.sex,
      category_id: r.category ? (catId.get(r.category) ?? null) : null,
      description: r.description ? r.description.charAt(0).toUpperCase() + r.description.slice(1) : null,
      photo_path: r.photo,
      photo_source_url: r.photoPage,
      photo_credit: "Wikimedia Commons",
      notoriety: r.sitelinks,
      is_active: true,
    };
  });

  let saved: { id: string; wikidata_id: string }[] = [];
  const bulk = await supabase.from("personalities").upsert(records, { onConflict: "wikidata_id" }).select("id, wikidata_id");
  if (bulk.error) {
    // Un doublon bloque tout le paquet : on enregistre alors une par une
    for (const rec of records) {
      const one = await supabase.from("personalities").upsert(rec, { onConflict: "wikidata_id" }).select("id, wikidata_id");
      if (one.data) saved.push(...one.data);
    }
  } else {
    saved = bulk.data ?? [];
  }

  // Nationalités (2 au plus), seulement pour les fiches qui n'en ont pas encore
  const ids = saved.map((s) => s.id);
  if (ids.length) {
    const { data: existing } = await supabase.from("personality_nationalities").select("personality_id").in("personality_id", ids);
    const has = new Set((existing ?? []).map((e) => e.personality_id));
    const byQid = new Map(items.map((r) => [r.wikidataId, r]));
    const nats = saved
      .filter((s) => !has.has(s.id))
      .flatMap((s) => {
        const row = byQid.get(s.wikidata_id);
        if (!row) return [];
        const list = [...row.countries].sort((a, b) => (a === primaryIso ? -1 : b === primaryIso ? 1 : 0)).slice(0, 2);
        return list.map((c) => ({ personality_id: s.id, country_code: c }));
      });
    if (nats.length) await supabase.from("personality_nationalities").insert(nats);
  }
  return { saved: saved.length };
}
