"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, getCurrentSeason, getListSeason, getOpenSeasons, getRanking } from "@/lib/data";
import { parisInstant } from "@/lib/dates";
import { recalculateSeason } from "@/lib/recalculate";
import { createClient } from "@/lib/supabase/server";

async function admin() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  return { profile, supabase: await createClient() };
}

/** Nouveau code d'accès (affiché une seule fois : la base n'en garde qu'une empreinte). */
export async function newAccessCode() {
  const { supabase } = await admin();
  const season = await getListSeason();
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
  const { supabase } = await admin();
  const season = await getListSeason();
  if (!season) return;
  await supabase.from("seasons").update({ registrations_open: open }).eq("id", season.id);
  revalidatePath("/admin/joueurs");
}

const DATE_FIELDS = ["reveal_at", "submission_deadline", "starts_at", "complicite_deadline", "jeando_deadline", "ends_at"] as const;

/** Calendrier de la saison, à l'heure de Paris. */
export async function setSeasonDate(seasonId: string, field: string, date: string) {
  const { supabase } = await admin();
  const season = (await getOpenSeasons()).find((s) => s.id === seasonId);
  if (!season || !DATE_FIELDS.includes(field as (typeof DATE_FIELDS)[number])) return { error: "Champ inconnu." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Date invalide." };
  // Révélation à 18h, début de saison à minuit, échéances à 23h59
  const time = field === "reveal_at" ? "18:00:00" : field === "starts_at" ? "00:00:00" : "23:59:59";
  const iso = parisInstant(date, time);
  const { error } = await supabase.from("seasons").update({ [field]: iso }).eq("id", season.id);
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

/** Code oublié : tire un nouveau code pour le joueur (à lui transmettre). */
export async function resetPin(userId: string): Promise<{ pin?: string; error?: string }> {
  const { supabase } = await admin();
  const { data, error } = await supabase.rpc("reset_player_pin", { p_user_id: userId });
  if (error) return { error: error.message === "no_login" ? "Faux joueur de démo : pas de code." : "Modification impossible." };
  revalidatePath("/admin/joueurs");
  return { pin: data as string };
}

/** Supprime un joueur et tout ce qui lui appartient, puis recalcule les points des autres. */
export async function deletePlayer(userId: string): Promise<{ error?: string }> {
  const { profile, supabase } = await admin();
  if (userId === profile.id) return { error: "Ton propre compte se supprime dans Mon compte." };
  const { error } = await supabase.rpc("delete_player", { p_user_id: userId });
  if (error) return { error: error.message === "unknown_player" ? "Ce joueur est déjà supprimé." : "Suppression impossible." };
  const season = await getCurrentSeason();
  if (season) {
    const calc = await recalculateSeason(season);
    if (calc.error) console.error("deletePlayer : joueur supprimé, recalcul échoué :", calc.error);
  }
  revalidatePath("/", "layout");
  return {};
}

/** Clôture : dernier calcul des points, podium au palmarès, puis archivage de la saison en cours. */
export async function archiveSeason() {
  const { supabase } = await admin();
  const season = await getCurrentSeason();
  if (!season) return { error: "Aucune saison en cours." };
  // Les points de fin de partie (Voiture balai, Clitis Wood, malus Crève) doivent compter dans le podium
  const calc = await recalculateSeason(season);
  if (calc.error) return { error: `Archivage annulé : ${calc.error}` };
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

/** Ouvre la saison suivante : barème, calendrier et joueurs repris par la base (create_season). */
export async function createNextSeason(year: number) {
  const { supabase } = await admin();
  const { error } = await supabase.rpc("create_season", { p_year: year });
  if (error) {
    if (error.message.includes("season_not_started")) return { error: "La saison en cours n'a pas encore commencé." };
    return { error: "Création impossible (saison déjà existante ?)." };
  }
  revalidatePath("/", "layout");
  return {};
}
