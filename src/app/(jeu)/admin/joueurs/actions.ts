"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, getCurrentSeason, getRanking } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

async function admin() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  return { profile, season: await getCurrentSeason(), supabase: await createClient() };
}

/** Nouveau code d'accès (affiché une seule fois : la base n'en garde qu'une empreinte). */
export async function newAccessCode() {
  const { season, supabase } = await admin();
  if (!season) return { error: "Aucune saison en cours." };
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const code = `MORT-${[...bytes].map((b) => alphabet[b % alphabet.length]).join("")}`;
  const { error } = await supabase.rpc("set_access_code", { p_season_id: season.id, p_code: code });
  if (error) return { error: "Impossible de changer le code." };
  revalidatePath("/admin/joueurs");
  return { code };
}

export async function setRegistrations(open: boolean) {
  const { season, supabase } = await admin();
  if (!season) return;
  await supabase.from("seasons").update({ registrations_open: open }).eq("id", season.id);
  revalidatePath("/admin/joueurs");
}

const DATE_FIELDS = ["reveal_at", "submission_deadline", "starts_at", "jokers", "ends_at"] as const;

/** Calendrier de la saison. « jokers » règle les échéances Complicité et Jeand'O ensemble. */
export async function setSeasonDate(field: string, date: string) {
  const { season, supabase } = await admin();
  if (!season || !DATE_FIELDS.includes(field as (typeof DATE_FIELDS)[number])) return { error: "Champ inconnu." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Date invalide." };
  const end = field === "ends_at" || field === "submission_deadline" || field === "jokers";
  const iso = new Date(`${date}T${end ? "23:59:59" : "00:00:00"}`).toISOString();
  const patch = field === "jokers" ? { complicite_deadline: iso, jeando_deadline: iso } : { [field]: iso };
  const { error } = await supabase.from("seasons").update(patch).eq("id", season.id);
  if (error) return { error: "Enregistrement impossible." };
  revalidatePath("/", "layout");
  return {};
}

export async function setRole(userId: string, role: "admin" | "user") {
  const { profile, supabase } = await admin();
  if (userId === profile.id && role === "user") return { error: "Tu ne peux pas retirer ton propre rôle d'admin." };
  const { error } = await supabase.from("profiles").update({ role }).eq("id", userId);
  if (error) return { error: "Modification impossible." };
  revalidatePath("/admin/joueurs");
  return {};
}

/** Code oublié : tire un nouveau code pour le joueur (affiché une seule fois, à lui transmettre). */
export async function resetPin(userId: string): Promise<{ pin?: string; error?: string }> {
  const { supabase } = await admin();
  const { data, error } = await supabase.rpc("reset_player_pin", { p_user_id: userId });
  if (error) return { error: error.message === "no_login" ? "Faux joueur de démo : pas de code." : "Modification impossible." };
  return { pin: data as string };
}

/** Clôture : archive la saison et inscrit le podium au palmarès. */
export async function archiveSeason() {
  const { season, supabase } = await admin();
  if (!season) return { error: "Aucune saison en cours." };
  const ranking = await getRanking(season.id);
  const podium = ranking.filter((r) => r.rank <= 3);
  if (podium.length) {
    await supabase.from("hall_of_fame").upsert(
      podium.map((r) => ({ year: season.year, user_id: r.user_id, player_name: r.pseudo, rank: r.rank, points: Number(r.total_points) })),
      { onConflict: "year,rank,player_name" },
    );
  }
  const { error } = await supabase.from("seasons").update({ status: "archived", closed_at: new Date().toISOString(), registrations_open: false }).eq("id", season.id);
  if (error) return { error: "Archivage impossible." };
  revalidatePath("/", "layout");
  return {};
}

export async function createNextSeason(year: number) {
  const { supabase } = await admin();
  const { error } = await supabase.rpc("create_season", { p_year: year });
  if (error) return { error: "Création impossible (saison déjà existante ?)." };
  revalidatePath("/", "layout");
  return {};
}
