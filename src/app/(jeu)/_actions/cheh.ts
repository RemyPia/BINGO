"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

/** Vote Cheh : « méritait-il de mourir ? » (une fois par décès, pendant 24 h). */
export async function voteCheh(eventId: string, vote: boolean) {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("cheh_votes").insert({ event_id: eventId, user_id: profile.id, vote });
  if (error) return { error: error.code === "23505" ? "Tu as déjà voté." : "Le vote est fermé." };
  revalidatePath("/", "layout");
  return {};
}
