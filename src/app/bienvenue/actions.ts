"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

/** Fin de l'onboarding : le joueur a vu les règles, il passe à sa liste (ou revient aux règles s'il les revoyait). */
export async function finishOnboarding(again: boolean) {
  const profile = await getCurrentProfile();
  if (!profile.onboarded_at) {
    const supabase = await createClient();
    await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", profile.id);
    revalidatePath("/", "layout");
  }
  redirect(again ? "/regles" : "/ma-liste");
}
