"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

async function rpc(name: "seed_demo" | "clear_demo") {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") return "Réservé aux admins.";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name);
  revalidatePath("/", "layout");
  if (error) {
    if (error.message.includes("not_enough_personalities")) return "Importe d'abord la base de personnalités.";
    return `Erreur : ${error.message}`;
  }
  return String(data ?? "OK");
}

export async function seedDemo() {
  return rpc("seed_demo");
}

export async function clearDemo() {
  return rpc("clear_demo");
}
