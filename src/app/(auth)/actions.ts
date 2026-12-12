"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string } | undefined;

async function origin() {
  const h = await headers();
  return h.get("origin") ?? `https://${h.get("host")}`;
}

const loginSchema = z.object({
  email: z.email("Email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      error: error.code === "email_not_confirmed" ? "Confirme d'abord ton email." : "Email ou mot de passe incorrect.",
    };
  }
  redirect("/accueil");
}

/** Date d'anniversaire (AAAA-MM-JJ, champ date du navigateur), plausible et pas dans le futur. */
const birthDate = z.iso
  .date("Date d'anniversaire requise")
  .refine((d) => d >= "1900-01-01" && d <= new Date().toISOString().slice(0, 10), "Date d'anniversaire invalide");

const signupSchema = z.object({
  pseudo: z.string().trim().min(2, "Pseudo trop court").max(32, "Pseudo trop long"),
  first_name: z.string().trim().min(1, "Prénom requis").max(40),
  last_name: z.string().trim().min(1, "Nom requis").max(60),
  birth_date: birthDate,
  email: z.email("Email invalide"),
  password: z.string().min(8, "8 caractères minimum"),
  access_code: z.string().trim().min(1, "Code d'accès requis"),
});

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, ...meta } = parsed.data;
  const supabase = await createClient();

  const { data: codeOk } = await supabase.rpc("check_access_code", { p_code: meta.access_code });
  if (!codeOk) return { error: "Code d'accès incorrect." };

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: meta, emailRedirectTo: `${await origin()}/auth/confirm?next=/accueil` },
  });
  if (error) {
    if (error.message.includes("profiles_pseudo_unique")) return { error: "Ce pseudo est déjà pris." };
    if (error.code === "user_already_exists") return { error: "Un compte existe déjà avec cet email." };
    return { error: "Inscription impossible. Vérifie le code et réessaie." };
  }
  return { ok: "Compte créé. Ouvre le lien reçu par email pour l'activer." };
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const email = z.email().safeParse(form.get("email"));
  if (!email.success) return { error: "Email invalide" };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${await origin()}/auth/confirm?next=/mot-de-passe/nouveau`,
  });
  return { ok: "Si un compte existe, un lien vient d'être envoyé." };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  const password = z.string().min(8, "8 caractères minimum").safeParse(form.get("password"));
  if (!password.success) return { error: password.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) return { error: "Lien expiré. Redemande un nouveau mot de passe." };
  redirect("/accueil");
}

const demoSchema = z.object({
  pseudo: z.string().trim().min(2, "Pseudo trop court").max(28, "Pseudo trop long"),
  birth_date: birthDate,
  role: z.enum(["user", "admin"]),
});

/** Mode démo : compte anonyme Supabase avec pseudo et rôle choisis (vérifié par la base). */
export async function demoLogin(_: FormState, form: FormData): Promise<FormState> {
  const parsed = demoSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: demo } = await supabase.rpc("is_demo_mode");
  if (demo !== true) return { error: "Le mode démo est désactivé." };
  const { error } = await supabase.auth.signInAnonymously({
    options: {
      data: { pseudo: parsed.data.pseudo, birth_date: parsed.data.birth_date, demo_role: parsed.data.role },
    },
  });
  if (error) {
    return {
      error: error.code === "anonymous_provider_disabled"
        ? "Connexion anonyme désactivée dans Supabase."
        : "Impossible d'entrer pour l'instant. Réessaie.",
    };
  }
  redirect("/accueil");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
