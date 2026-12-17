"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { refreshAchievements } from "@/lib/recalculate";
import { createClient } from "@/lib/supabase/server";

export type ValidationState = { error?: string } | undefined;

async function admin() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  const season = await getListSeason();
  if (!season) throw new Error("no_season");
  return { profile, season, supabase: await createClient() };
}

export async function decideList(_: ValidationState, form: FormData): Promise<ValidationState> {
  const { profile, season, supabase } = await admin();
  const userId = String(form.get("user_id") ?? "");
  const decision = String(form.get("decision") ?? "");
  const reason = String(form.get("reason") ?? "").trim();
  if (decision === "refuse" && !reason) return { error: "Indique le motif du refus." };

  const { error } = await supabase
    .from("season_participants")
    .update(
      decision === "validate"
        ? { list_status: "validated", validated_by: profile.id, validated_at: new Date().toISOString(), rejection_reason: null }
        : { list_status: "refused", rejection_reason: reason, validated_by: null, validated_at: null },
    )
    .eq("season_id", season.id)
    .eq("user_id", userId);
  if (error) return { error: "Enregistrement impossible." };
  await refreshAchievements(season);
  revalidatePath("/admin/listes");
  redirect("/admin/listes");
}

/** Critère de sélection évalué par un admin (ex. Alain Rey). */
export async function setAward(userId: string, code: string, awarded: boolean) {
  const { profile, season, supabase } = await admin();
  await supabase.from("selection_bonus_awards").upsert({
    season_id: season.id,
    user_id: userId,
    criterion_code: code,
    awarded,
    decided_by: profile.id,
    decided_at: new Date().toISOString(),
  });
  revalidatePath(`/admin/listes/${userId}`);
}
