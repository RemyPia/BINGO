"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export async function markAllRead() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", profile.id).is("read_at", null);
  revalidatePath("/", "layout");
}

const KEYS = ["deaths", "jokers", "points", "deadlines", "ranking"] as const;

export async function setSetting(key: string, value: boolean) {
  if (!KEYS.includes(key as (typeof KEYS)[number])) return;
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  await supabase.from("notification_settings").upsert({ user_id: profile.id, [key]: value });
  revalidatePath("/notifications");
}
