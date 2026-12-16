import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Mode démo (phase de retours) : inscription sans code du bingo, rôle au choix. Réglé dans la table app_settings. */
export async function isDemoMode() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_demo_mode");
  return data === true;
}
