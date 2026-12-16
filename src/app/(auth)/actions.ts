"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isDemoMode } from "@/lib/demo";
import { lockedMessage, pinSchema, type PinResult } from "@/lib/pin";
import { createClient } from "@/lib/supabase/server";

/** values : saisie à remettre dans le formulaire après une erreur (jamais le code). */
export type FormState = { error: string; values: Record<string, string> } | undefined;

const ENTRY_ERROR = "Impossible d'entrer pour l'instant. Réessaie.";

function fail(form: FormData, error: string): FormState {
  const values: Record<string, string> = {};
  for (const [k, v] of form) if (typeof v === "string" && k !== "pin" && !k.startsWith("$")) values[k] = v;
  return { error, values };
}

/** Ouvre la session avec l'identifiant interne à usage unique renvoyé par la base. */
async function openSession(supabase: Awaited<ReturnType<typeof createClient>>, login: PinResult) {
  if (!login.email || !login.secret) return false;
  const { error } = await supabase.auth.signInWithPassword({ email: login.email, password: login.secret });
  if (error) console.error("Ouverture de session impossible :", error.code, error.message);
  return !error;
}

const loginSchema = z.object({
  pseudo: z.string().trim().min(1, "Pseudo requis"),
  pin: pinSchema,
});

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(form, parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("pin_login", { p_pseudo: parsed.data.pseudo, p_pin: parsed.data.pin });
  if (error) return fail(form, ENTRY_ERROR);
  const result = data as PinResult;
  if (result.status === "locked") return fail(form, lockedMessage(result));
  if (result.status !== "ok") return fail(form, "Pseudo ou code incorrect.");
  if (!(await openSession(supabase, result))) return fail(form, ENTRY_ERROR);
  redirect("/accueil");
}

/** Date d'anniversaire (AAAA-MM-JJ, champ date du navigateur), plausible et pas dans le futur. */
const birthDate = z.iso
  .date("Date d'anniversaire requise")
  .refine((d) => d >= "1900-01-01" && d <= new Date().toISOString().slice(0, 10), "Date d'anniversaire invalide");

const baseSchema = z.object({
  pseudo: z.string().trim().min(2, "Pseudo trop court").max(28, "Pseudo trop long"),
  birth_date: birthDate,
  pin: pinSchema,
});
const demoSchema = baseSchema.extend({ role: z.enum(["user", "admin"]) });
const signupSchema = baseSchema.extend({
  first_name: z.string().trim().min(1, "Prénom requis").max(40),
  last_name: z.string().trim().min(1, "Nom requis").max(60),
  access_code: z.string().trim().min(1, "Code du bingo requis"),
});

const SIGNUP_ERRORS: Record<string, string> = {
  pseudo_taken: "Ce pseudo est déjà pris.",
  invalid_access_code: "Code du bingo incorrect.",
};

/** Inscription. En mode démo : pas de code du bingo, et le rôle est choisi par le joueur. */
export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const demo = await isDemoMode();
  const parsed = (demo ? demoSchema : signupSchema).safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(form, parsed.error.issues[0].message);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_player", {
    p_pseudo: d.pseudo,
    p_pin: d.pin,
    p_birth_date: d.birth_date,
    ...("role" in d
      ? { p_demo_role: d.role }
      : { p_first_name: d.first_name, p_last_name: d.last_name, p_access_code: d.access_code }),
  });
  if (error) return fail(form, SIGNUP_ERRORS[error.message] ?? "Inscription impossible. Réessaie.");
  if (!(await openSession(supabase, data as PinResult))) redirect("/connexion");
  redirect("/accueil");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
