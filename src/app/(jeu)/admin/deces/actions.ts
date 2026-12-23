"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getPickers } from "@/lib/carton";
import type { PlayerChip } from "@/lib/carton-types";
import { getCurrentProfile, getOpenSeasons, type Season } from "@/lib/data";
import { normalizeName } from "@/lib/names";
import { parisDay } from "@/lib/dates";
import { recalculateSeason } from "@/lib/recalculate";
import { createClient } from "@/lib/supabase/server";

async function admin() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  const seasons = await getOpenSeasons();
  if (!seasons.length) throw new Error("no_season");
  return { profile, seasons, supabase: await createClient() };
}

/** Recalcule la saison en cours, et la suivante si un de ses décès vient de changer. */
async function recalculateFor(seasons: Season[], touched: (string | undefined)[]) {
  let error: string | undefined;
  for (const [i, s] of seasons.entries()) {
    if (i === 0 || touched.includes(s.id)) error = (await recalculateSeason(s)).error ?? error;
  }
  return { error };
}

export interface PersonHit {
  id: string;
  name: string;
  birthDate: string;
  photo: string | null;
  sex: "F" | "M" | "X" | null;
  /** Joueurs qui l'ont dans leur liste, par saison ouverte. */
  pickers: Record<string, PlayerChip[]>;
}

/** Recherche d'une personnalité (avec les joueurs qui l'ont dans leur liste). */
export async function searchPersons(q: string): Promise<PersonHit[]> {
  const { seasons, supabase } = await admin();
  const norm = normalizeName(q);
  if (norm.length < 2) return [];
  const { data } = await supabase
    .from("personalities")
    .select("id, display_name, birth_date, photo_path, sex")
    .ilike("name_normalized", `%${norm.replace(/\s+/g, "%")}%`)
    .order("display_name")
    .limit(12);
  const pickers = await getPickers(
    seasons.map((s) => s.id),
    (data ?? []).map((p) => p.id),
  );
  return (data ?? []).map((p) => ({ id: p.id, name: p.display_name, birthDate: p.birth_date, photo: p.photo_path, sex: p.sex, pickers: pickers.get(p.id) ?? {} }));
}

export interface DeathOption {
  id: string;
  name: string;
  date: string;
}

/** Enregistre (brouillon) ou confirme un décès, puis recalcule les points de tous les joueurs. */
export async function saveDeath(input: { id?: string; personalityId: string; date: string; announced: string; relativeId: string; modifiers: string[]; cheh: boolean; confirm: boolean }) {
  const { profile, seasons, supabase } = await admin();
  if (!input.personalityId) return { error: "Choisis la personnalité." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Indique la date du décès." };
  if (input.announced && !/^\d{4}-\d{2}-\d{2}$/.test(input.announced)) return { error: "La date de l'annonce est invalide." };
  if (input.announced && input.announced < input.date) return { error: "L'annonce ne peut pas précéder le décès." };
  // La date décide de la saison : après la fin de la saison en cours, c'est un décès de la suivante
  const season = seasons.find((s) => input.date <= parisDay(s.ends_at)) ?? seasons[seasons.length - 1];
  let before: string | undefined;
  const family = input.modifiers.includes("en_famille");
  if (family && !input.relativeId) return { error: "En famille : choisis le proche mort avant." };
  const { data: s } = await supabase.from("seasons").select("cheh_vote_hours").eq("id", season.id).single();
  // Cheh : la case lance le vote des joueurs, ouvert à la confirmation du décès. Sans elle, pas de vote.
  const voteEnd = () => new Date(Date.now() + (s?.cheh_vote_hours ?? 24) * 3_600_000).toISOString();
  let id = input.id;
  const base = {
    personality_id: input.personalityId,
    death_date: input.date,
    announced_on: input.announced || null,
    relative_event_id: family ? input.relativeId : null,
    cheh_admin_checked: input.cheh,
  };
  if (id) {
    const { data: cur } = await supabase.from("events").select("status, season_id, cheh_closes_at").eq("id", id).single();
    before = cur?.season_id;
    const confirmNow = input.confirm && cur?.status !== "confirmed";
    const confirmed = confirmNow || cur?.status === "confirmed";
    const { error } = await supabase
      .from("events")
      .update({
        ...base,
        // Un décès d'une saison archivée y reste
        ...(seasons.some((s) => s.id === before) ? { season_id: season.id } : {}),
        // Un vote déjà lancé garde sa fin ; décocher la case l'annule
        cheh_closes_at: confirmed && input.cheh ? (cur?.cheh_closes_at ?? voteEnd()) : null,
        ...(confirmNow ? { status: "confirmed", validated_by: profile.id, validated_at: new Date().toISOString() } : {}),
      })
      .eq("id", id);
    if (error) return { error: "Enregistrement impossible." };
  } else {
    const { data, error } = await supabase
      .from("events")
      .insert({
        ...base,
        season_id: season.id,
        created_by: profile.id,
        status: input.confirm ? "confirmed" : "to_verify",
        ...(input.confirm ? { validated_by: profile.id, validated_at: new Date().toISOString(), cheh_closes_at: input.cheh ? voteEnd() : null } : {}),
      })
      .select("id")
      .single();
    if (error) return { error: error.code === "23505" ? "Ce décès est déjà enregistré." : "Enregistrement impossible." };
    id = data.id;
  }
  // Circonstances
  await supabase.from("event_modifiers").delete().eq("event_id", id!);
  if (input.modifiers.length) {
    await supabase.from("event_modifiers").insert(input.modifiers.map((code) => ({ event_id: id!, modifier_code: code, set_by: profile.id })));
  }
  const calc = await recalculateFor(seasons, [season.id, before]);
  revalidatePath("/", "layout");
  if (calc.error) return { error: `Enregistré, mais calcul des points impossible : ${calc.error}` };
  redirect("/admin/deces");
}

export async function deleteDeath(id: string) {
  const { seasons, supabase } = await admin();
  const { data: cur } = await supabase.from("events").select("season_id").eq("id", id).maybeSingle();
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) return { error: "Suppression impossible." };
  await recalculateFor(seasons, [cur?.season_id]);
  revalidatePath("/", "layout");
  redirect("/admin/deces");
}

/** Mort hors base : crée la fiche et le décès en brouillon, puis ouvre le décès pour les circonstances. */
export async function addWatched(id: string) {
  const { supabase } = await admin();
  const { data, error } = await supabase.rpc("add_watched_death", { p_id: id });
  if (error) return { error: error.message.includes("not_pending") ? "Déjà traité par un autre admin." : "Ajout impossible." };
  revalidatePath("/admin/deces");
  redirect(`/admin/deces/${data}`);
}

export async function dismissWatched(id: string) {
  const { supabase } = await admin();
  const { error } = await supabase.from("death_watch").update({ state: "dismissed" }).eq("wikidata_id", id).eq("state", "pending");
  revalidatePath("/admin/deces");
  if (error) return { error: "Enregistrement impossible." };
}
