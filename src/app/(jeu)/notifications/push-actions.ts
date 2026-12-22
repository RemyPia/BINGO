"use server";

import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

interface Sub {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
}

const ok = (s: unknown, max: number): s is string => typeof s === "string" && s.length > 0 && s.length <= max;

/** Retient ce téléphone pour les notifs sur l'écran verrouillé du joueur connecté. */
export async function subscribePush(sub: Sub): Promise<{ ok: boolean }> {
  await getCurrentProfile();
  const { endpoint, keys } = sub ?? {};
  if (!ok(endpoint, 1000) || !endpoint.startsWith("https://") || !ok(keys?.p256dh, 200) || !ok(keys?.auth, 100)) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_subscribe", { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
  return { ok: !error };
}

export async function unsubscribePush(endpoint: string): Promise<void> {
  await getCurrentProfile();
  if (!ok(endpoint, 1000)) return;
  const supabase = await createClient();
  await supabase.rpc("push_unsubscribe", { p_endpoint: endpoint });
}
