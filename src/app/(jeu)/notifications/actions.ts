"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

/** Appelée à l'ouverture de la page. Le layout est rafraîchi pour mettre à jour la pastille du menu. */
export async function markAllRead() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", profile.id).is("read_at", null);
  if (error) return;
  revalidatePath("/", "layout");
}

const KEYS = ["deaths", "all_deaths", "cheh", "jokers", "points", "deadlines", "ranking"] as const;

export async function setSetting(key: string, value: boolean) {
  if (!KEYS.includes(key as (typeof KEYS)[number])) return;
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  await supabase.from("notification_settings").upsert({ user_id: profile.id, [key]: value });
  revalidatePath("/notifications");
}
