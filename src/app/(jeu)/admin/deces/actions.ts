"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { normalizeName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { recalculate } from "../actions";

async function admin() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  const season = await getCurrentSeason();
  if (!season) throw new Error("no_season");
  return { profile, season, supabase: await createClient() };
}

export interface PersonHit {
  id: string;
  name: string;
  birthDate: string;
  photo: string | null;
  sex: "F" | "M" | "X" | null;
  lists: number;
}

/** Recherche d'une personnalité (avec le nombre de listes où elle figure). */
export async function searchPersons(q: string): Promise<PersonHit[]> {
  const { season, supabase } = await admin();
  const norm = normalizeName(q);
  if (norm.length < 2) return [];
  const { data } = await supabase
    .from("personalities")
    .select("id, display_name, birth_date, photo_path, sex")
    .ilike("name_normalized", `%${norm.replace(/\s+/g, "%")}%`)
    .order("display_name")
    .limit(12);
  const ids = (data ?? []).map((p) => p.id);
  const { data: sels } = ids.length ? await supabase.from("selections").select("personality_id").eq("season_id", season.id).in("personality_id", ids) : { data: [] };
  const n = new Map<string, number>();
  for (const s of sels ?? []) n.set(s.personality_id, (n.get(s.personality_id) ?? 0) + 1);
  return (data ?? []).map((p) => ({ id: p.id, name: p.display_name, birthDate: p.birth_date, photo: p.photo_path, sex: p.sex, lists: n.get(p.id) ?? 0 }));
}

export interface DeathOption {
  id: string;
  name: string;
  date: string;
}

/** Enregistre (brouillon) ou confirme un décès, puis recalcule les points de tous les joueurs. */
export async function saveDeath(input: { id?: string; personalityId: string; date: string; announced: string; relativeId: string; modifiers: string[]; confirm: boolean }) {
  const { profile, season, supabase } = await admin();
  if (!input.personalityId) return { error: "Choisis la personnalité." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Indique la date du décès." };
  if (input.announced && !/^\d{4}-\d{2}-\d{2}$/.test(input.announced)) return { error: "La date de l'annonce est invalide." };
  if (input.announced && input.announced < input.date) return { error: "L'annonce ne peut pas précéder le décès." };
  const family = input.modifiers.includes("en_famille");
  if (family && !input.relativeId) return { error: "En famille : choisis le proche mort avant." };
  const { data: s } = await supabase.from("seasons").select("cheh_vote_hours").eq("id", season.id).single();
  const hours = s?.cheh_vote_hours ?? 24;
  let id = input.id;
  const base = {
    personality_id: input.personalityId,
    death_date: input.date,
    announced_on: input.announced || null,
    relative_event_id: family ? input.relativeId : null,
  };
  if (id) {
    const { data: cur } = await supabase.from("events").select("status, cheh_closes_at").eq("id", id).single();
    const confirmNow = input.confirm && cur?.status !== "confirmed";
    const { error } = await supabase
      .from("events")
      .update({
        ...base,
        ...(confirmNow ? { status: "confirmed", validated_by: profile.id, validated_at: new Date().toISOString(), cheh_closes_at: new Date(Date.now() + hours * 3_600_000).toISOString() } : {}),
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
        ...(input.confirm ? { validated_by: profile.id, validated_at: new Date().toISOString(), cheh_closes_at: new Date(Date.now() + hours * 3_600_000).toISOString() } : {}),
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
  const calc = await recalculate();
  revalidatePath("/", "layout");
  if (calc?.error) return { error: `Enregistré, mais calcul des points impossible : ${calc.error}` };
  redirect("/admin/deces");
}

export async function deleteDeath(id: string) {
  const { supabase } = await admin();
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) return { error: "Suppression impossible." };
  await recalculate();
  revalidatePath("/", "layout");
  redirect("/admin/deces");
}
