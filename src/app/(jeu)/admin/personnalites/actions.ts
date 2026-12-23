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

/** Fusion : les listes et décès de cette fiche passent sur le doublon gardé, puis la fiche est désactivée. */
export async function mergeInto(fromId: string, intoId: string) {
  const { supabase } = await admin();
  if (!intoId || fromId === intoId) return { error: "Choisis la fiche à garder." };
  const { data: sels } = await supabase.from("selections").select("id, season_id, user_id").eq("personality_id", fromId);
  for (const s of sels ?? []) {
    const { data: dup } = await supabase.from("selections").select("id").eq("season_id", s.season_id).eq("user_id", s.user_id).eq("personality_id", intoId).maybeSingle();
    if (dup) await supabase.from("selections").delete().eq("id", s.id);
    else await supabase.from("selections").update({ personality_id: intoId }).eq("id", s.id);
  }
  await supabase.from("events").update({ personality_id: intoId }).eq("personality_id", fromId);
  const { error } = await supabase.from("personalities").update({ is_active: false }).eq("id", fromId);
  if (error) return { error: "Fusion impossible." };
  revalidatePath("/admin/personnalites");
  redirect(`/admin/personnalites/${intoId}`);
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
