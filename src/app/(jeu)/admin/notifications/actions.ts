"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { AUDIENCES, MESSAGE_MAX, type Audience } from "./options";

/** Envoie une notification écrite par un admin. La base revérifie le rôle, le message et les destinataires. */
export async function sendNotification(audience: Audience, message: string, userId: string | null): Promise<{ sent?: number; error?: string }> {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  const text = message.trim();
  if (!text) return { error: "Écris un message." };
  if (text.length > MESSAGE_MAX) return { error: `${MESSAGE_MAX} caractères maximum.` };
  if (!AUDIENCES.includes(audience) || (audience === "player" && !userId)) return { error: "Choisis un joueur." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_send_notification", {
    p_audience: audience,
    p_message: text,
    p_user_id: audience === "player" ? userId : null,
  });
  if (error) return { error: "Envoi impossible. Réessaie." };
  // Pastille de l'admin lui-même, s'il fait partie des destinataires
  revalidatePath("/", "layout");
  return { sent: data as number };
}
