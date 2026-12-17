"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/data";
import { normalizeName } from "@/lib/names";
import { TARGET } from "@/lib/selection";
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
  views: z.number().int().nonnegative(),
});

/** Enregistre un paquet de personnalités (création ou mise à jour). `total` : fiches de cet import déjà en base. */
export async function importRows(batch: string, rows: unknown[]): Promise<{ total: number; error?: string }> {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") return { total: 0, error: "Réservé aux admins." };
  if (!Array.isArray(rows) || rows.length > 1000 || !z.uuid().safeParse(batch).success) return { total: 0, error: "Données invalides." };
  // Une fiche Wikidata mal remplie est écartée seule, sans bloquer le paquet
  const valid = rows.flatMap((r) => {
    const one = rowSchema.safeParse(r);
    return one.success && !(one.data.deathDate && one.data.deathDate < one.data.birthDate) ? [one.data] : [];
  });
  const supabase = await createClient();
  const { data: cats } = await supabase.from("categories").select("id, name");
  const catId = new Map((cats ?? []).map((c) => [c.name, c.id as string]));

  const records = valid.map((r) => {
    const parts = r.name.split(" ");
    return {
      wikidata_id: r.wikidataId,
      display_name: r.name,
      first_name: parts.length > 1 ? parts.slice(0, -1).join(" ") : null,
      last_name: parts[parts.length - 1],
      name_normalized: normalizeName(r.name),
      birth_date: r.birthDate,
      death_date: r.deathDate ?? null,
      sex: r.sex,
      category_id: r.category ? (catId.get(r.category) ?? null) : null,
      description: r.description ? r.description.charAt(0).toUpperCase() + r.description.slice(1) : null,
      photo_path: r.photo,
      photo_source_url: r.photoPage,
      notoriety: r.views,
      countries: r.countries,
    };
  });
  const { data, error } = await supabase.rpc("import_personalities", { p_batch: batch, p_rows: records });
  if (error) return { total: 0, error: error.message };
  return { total: data as number };
}

/** Fin d'import : supprime les anciennes fiches non retenues (jamais celles d'une liste, d'un décès, d'un joueur ou d'un admin). */
export async function finishImport(batch: string): Promise<{ removed: number; error?: string }> {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") return { removed: 0, error: "Réservé aux admins." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finish_import", { p_batch: batch, p_expected: TARGET });
  if (error) return { removed: 0, error: error.message.includes("import_incomplete") ? "import incomplet, les anciennes fiches sont gardées" : error.message };
  revalidatePath("/", "layout");
  return { removed: data as number };
}
