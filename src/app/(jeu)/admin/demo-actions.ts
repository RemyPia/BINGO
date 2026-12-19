"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { parisInstant } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { recalculate } from "./actions";

async function rpc(name: "seed_demo" | "clear_demo") {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") return "Réservé aux admins.";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name);
  if (error) {
    revalidatePath("/", "layout");
    if (error.message.includes("not_enough_personalities")) return "Importe d'abord la base de personnalités.";
    return `Erreur : ${error.message}`;
  }
  // Démo = saison en cours : listes révélées (verrouillées il y a 44 jours) pour que chacun voie les fiches des autres
  const season = await getCurrentSeason();
  if (season) {
    // Démo effacée : révélation remise au 1er janvier à 18h
    const revealAt = name === "seed_demo" ? new Date(Date.now() - 44 * 86_400_000).toISOString() : parisInstant(`${season.year}-01-01`, "18:00:00");
    await supabase.from("seasons").update({ reveal_at: revealAt }).eq("id", season.id);
  }
  // Classement à jour tout de suite : le moteur de calcul tourne côté serveur
  const calc = await recalculate();
  revalidatePath("/", "layout");
  const done = String(data ?? "OK");
  if (calc?.error) return `${done} Calcul des points impossible : ${calc.error}`;
  return name === "seed_demo" ? `${done} Classement calculé.` : done;
}

export async function seedDemo() {
  return rpc("seed_demo");
}

export async function clearDemo() {
  return rpc("clear_demo");
}
