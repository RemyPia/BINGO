"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adressePhoto, avecCadrage, bornerCadrage, lireCadrage } from "@/lib/cadrage";
import { countryCode } from "@/lib/countries";
import { getCurrentProfile, getOpenSeasons } from "@/lib/data";
import { parisDay } from "@/lib/dates";
import { normalizeName } from "@/lib/names";
import { recalculateSeason } from "@/lib/recalculate";
import { createClient } from "@/lib/supabase/server";

export type FicheState = { error?: string } | undefined;

async function admin() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  return { profile, supabase: await createClient() };
}

/** Création ou correction d'une fiche (nom, naissance, sexe, pays, catégorie, description, photo et cadrage). */
export async function saveFiche(_: FicheState, form: FormData): Promise<FicheState> {
  const { profile, supabase } = await admin();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("display_name") ?? "").trim();
  const birth = String(form.get("birth_date") ?? "");
  if (name.length < 2) return { error: "Indique le nom." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return { error: "Indique la date de naissance." };
  const sex = String(form.get("sex") ?? "");
  if (sex !== "F" && sex !== "M" && sex !== "X") return { error: "Choisis le sexe." };
  const death = String(form.get("death_date") ?? "") || null;
  if (death && (!/^\d{4}-\d{2}-\d{2}$/.test(death) || death < birth || death > parisDay())) return { error: "La date du décès est invalide." };
  const { data: old } = id ? await supabase.from("personalities").select("death_date, sex").eq("id", id).maybeSingle() : { data: null };
  const deathChanged = death !== (old?.death_date ?? null);
  const sexChanged = sex !== (old?.sex ?? null);
  const seasons = await getOpenSeasons();
  // Un mort de la saison rapporte des points : il se saisit avec ses circonstances, pas ici
  if (death && deathChanged && seasons.length && death >= parisDay(seasons[0].starts_at)) return { error: "Mort pendant la saison : passe par « Ajouter un décès »." };
  const codes: string[] = [];
  for (const field of ["country_1", "country_2"]) {
    const typed = String(form.get(field) ?? "").trim();
    if (!typed) continue;
    const code = countryCode(typed);
    if (!code) return { error: `Pays inconnu : « ${typed} ». Choisis-le dans la liste.` };
    if (!codes.includes(code)) codes.push(code);
  }
  const cadrage = bornerCadrage({ x: Number(form.get("focus_x") ?? 0.5), y: Number(form.get("focus_y") ?? 0.2), zoom: Number(form.get("zoom") ?? 1) });
  const photoSaisie = String(form.get("photo_path") ?? "").trim();
  const row = {
    display_name: name,
    name_normalized: normalizeName(name),
    birth_date: birth,
    death_date: death,
    sex,
    category_id: String(form.get("category_id") ?? "") || null,
    description: String(form.get("description") ?? "").trim() || null,
    photo_path: photoSaisie ? avecCadrage(photoSaisie, cadrage) : null,
    photo_focus_x: cadrage.x,
    photo_focus_y: cadrage.y,
    photo_needs_review: false,
    last_verified_at: new Date().toISOString(),
  };
  let pid = id;
  if (id) {
    const { error } = await supabase.from("personalities").update(row).eq("id", id);
    if (error) return { error: "Enregistrement impossible." };
  } else {
    const { data, error } = await supabase.from("personalities").insert({ ...row, created_by: profile.id }).select("id").single();
    if (error) return { error: "Création impossible (doublon ?)." };
    pid = data.id;
  }
  await supabase.from("personality_nationalities").delete().eq("personality_id", pid);
  for (const c of codes) await supabase.from("personality_nationalities").insert({ personality_id: pid, country_code: c });
  // Zombie ou plus, Girl power, Boys band : les points des listes validées où elle figure changent
  if (id && (deathChanged || sexChanged)) {
    const { data: sels } = await supabase.from("selections").select("season_id").eq("personality_id", id).in("season_id", seasons.map((s) => s.id));
    for (const s of seasons) if (sels?.some((x) => x.season_id === s.id)) await recalculateSeason(s);
    revalidatePath("/", "layout");
  }
  revalidatePath("/admin/personnalites");
  redirect("/admin/personnalites");
}

/** Photos ajoutées depuis l'onglet « Sans photo ». La fiche garde son état « à vérifier » : seule la photo est validée ici. */
export async function savePhotos(items: { id: string; photo: string }[]): Promise<{ saved: string[]; error?: string }> {
  const { supabase } = await admin();
  const saved: string[] = [];
  let erreur = false;
  for (const { id, photo } of items.slice(0, 100)) {
    const src = adressePhoto(photo);
    if (!src) {
      erreur = true;
      continue;
    }
    const cadrage = lireCadrage(photo).cadrage ?? { x: 0.5, y: 0.2, zoom: 1 };
    const commons = src.match(/^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?#]+)/);
    // Une photo ajoutée entre-temps par un autre admin n'est pas écrasée
    const { data, error } = await supabase
      .from("personalities")
      .update({
        photo_path: avecCadrage(src, cadrage),
        photo_focus_x: cadrage.x,
        photo_focus_y: cadrage.y,
        photo_needs_review: false,
        ...(commons ? { photo_credit: "Wikimedia Commons", photo_source_url: `https://commons.wikimedia.org/wiki/File:${commons[1]}` } : {}),
      })
      .eq("id", id)
      .is("photo_path", null)
      .select("id");
    if (error || !data?.length) erreur = true;
    else saved.push(id);
  }
  if (saved.length) revalidatePath("/", "layout");
  return { saved, ...(erreur ? { error: "Certaines photos n'ont pas été enregistrées. Recharge la page et réessaie." } : {}) };
}

const ERREURS_FUSION: Record<string, string> = {
  merge_same_list: "Fusion impossible : un joueur a les deux fiches dans sa liste.",
  merge_two_deaths: "Fusion impossible : un décès est enregistré sur chaque fiche. Supprime d'abord celui en trop.",
  merge_inactive: "Une des deux fiches a déjà été retirée. Recharge la page.",
};

/** Fusion : les listes et décès de cette fiche passent sur la fiche gardée, puis elle est désactivée. */
export async function fusionner(fromId: string, intoId: string): Promise<{ error?: string }> {
  const { supabase } = await admin();
  if (!intoId || fromId === intoId) return { error: "Choisis la fiche à garder." };
  const { error } = await supabase.rpc("merge_personalities", { p_from: fromId, p_into: intoId });
  if (error) return { error: Object.entries(ERREURS_FUSION).find(([code]) => error.message.includes(code))?.[1] ?? "Fusion impossible." };
  // Âge, pays, sexe ou décès peuvent différer d'une fiche à l'autre : les points des listes concernées changent
  const seasons = await getOpenSeasons();
  const { data: sels } = await supabase.from("selections").select("season_id").eq("personality_id", intoId).in("season_id", seasons.map((s) => s.id));
  for (const s of seasons) if (sels?.some((x) => x.season_id === s.id)) await recalculateSeason(s);
  revalidatePath("/", "layout");
  return {};
}

export async function mergeInto(fromId: string, intoId: string) {
  const res = await fusionner(fromId, intoId);
  if (res.error) return res;
  redirect(`/admin/personnalites/${intoId}`);
}

/** « Pas un doublon » : la paire n'est plus proposée (ou l'est de nouveau). Pas de rechargement, pour pouvoir annuler. */
export async function ecarterDoublon(id1: string, id2: string, ecarter: boolean): Promise<{ error?: string }> {
  const { supabase } = await admin();
  const [a_id, b_id] = [id1, id2].sort();
  const table = supabase.from("personality_not_duplicates");
  const { error } = ecarter ? await table.upsert({ a_id, b_id }) : await table.delete().eq("a_id", a_id).eq("b_id", b_id);
  return error ? { error: "Enregistrement impossible. Réessaie." } : {};
}

export async function saveCategory(id: string | null, name: string, active: boolean) {
  const { supabase } = await admin();
  const n = name.trim();
  if (n.length < 2) return { error: "Nom trop court." };
  const { error } = id ? await supabase.from("categories").update({ name: n, is_active: active }).eq("id", id) : await supabase.from("categories").insert({ name: n, is_active: true, sort_order: 99 });
  if (error) return { error: error.code === "23505" ? "Cette catégorie existe déjà." : "Enregistrement impossible." };
  revalidatePath("/admin/personnalites");
  return {};
}
