"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { listEditable } from "@/lib/calendar";
import { parisDay } from "@/lib/dates";
import { countryCode } from "@/lib/countries";
import { normalizeName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";

export type ListActionState = { error?: string; ok?: string; insider?: boolean } | undefined;

async function context() {
  const profile = await getCurrentProfile();
  const season = await getListSeason();
  if (!season) throw new Error("no_season");
  const supabase = await createClient();
  const { data: part } = await supabase
    .from("season_participants")
    .select("list_status")
    .eq("season_id", season.id)
    .eq("user_id", profile.id)
    .maybeSingle();
  if (!part) {
    await supabase.from("season_participants").insert({ season_id: season.id, user_id: profile.id });
  }
  const editable = listEditable(part?.list_status, season);
  const closed = !editable && (!part || part.list_status === "draft" || part.list_status === "refused");
  return { profile, season, supabase, editable, closed };
}

const CLOSED = "Les listes sont clôturées : la tienne ne se modifie plus.";

function done() {
  revalidatePath("/ma-liste");
  revalidatePath("/accueil");
}

/** Ajoute une personnalité à la première case libre, ou à la place d'un candidat (Remplacer). */
export async function addCandidate(personalityId: string, replaceSelectionId?: string) {
  return insertCandidate(personalityId, replaceSelectionId, false);
}

/** `categoryId` : celle choisie dans Créer un candidat. Sinon, celle de la fiche par défaut ; le joueur peut la changer dans sa liste. */
async function insertCandidate(personalityId: string, replaceSelectionId: string | undefined, isInsider: boolean, categoryId: string | null = null) {
  const { profile, season, supabase, editable, closed } = await context();
  if (!editable) return { error: closed ? CLOSED : "Ta liste est soumise : elle ne se modifie plus." };

  const { data: sels } = await supabase
    .from("selections")
    .select("id, slot, personality_id")
    .eq("season_id", season.id)
    .eq("user_id", profile.id);
  const list = sels ?? [];
  if (list.some((s) => s.personality_id === personalityId)) return { error: "Déjà dans ta liste." };

  // Mort avant la saison : permis, sans le dire (Zombie). Mort depuis son début : trop tard.
  const start = parisDay(season.starts_at);
  const [{ data: person }, { count: diedInSeason }] = await Promise.all([
    supabase.from("personalities").select("death_date, category_id").eq("id", personalityId).single(),
    supabase.from("events").select("id", { count: "exact", head: true }).eq("personality_id", personalityId).eq("status", "confirmed").gte("death_date", start),
  ]);
  if (diedInSeason || (person?.death_date && person.death_date >= start)) return { error: "Trop tard : mort depuis le début de la saison." };

  let slot: number | undefined;
  if (replaceSelectionId) {
    const old = list.find((s) => s.id === replaceSelectionId);
    if (old) {
      slot = old.slot;
      await supabase.from("selections").delete().eq("id", old.id);
    }
  }
  if (!slot) {
    const used = new Set(list.map((s) => s.slot));
    slot = Array.from({ length: 20 }, (_, i) => i + 1).find((n) => !used.has(n));
  }
  if (!slot) return { error: "Ta liste est complète (20 / 20)." };

  const { error } = await supabase.from("selections").insert({
    season_id: season.id,
    user_id: profile.id,
    personality_id: personalityId,
    slot,
    category_id: categoryId ?? person?.category_id ?? null,
    is_insider: isInsider,
  });
  if (error) return { error: "Ajout impossible. Réessaie." };
  done();
  return { ok: "added" };
}

export async function removeCandidate(selectionId: string) {
  const { supabase, editable, closed } = await context();
  if (!editable) return { error: closed ? CLOSED : "Ta liste est soumise : elle ne se modifie plus." };
  await supabase.from("selections").delete().eq("id", selectionId);
  done();
  return { ok: "removed" };
}

export async function setCategory(selectionId: string, categoryId: string) {
  if (!z.uuid().safeParse(categoryId).success) return { error: "Choisis une catégorie." };
  const { supabase, editable, closed } = await context();
  if (!editable) return { error: closed ? CLOSED : "Ta liste est soumise." };
  const { error } = await supabase.from("selections").update({ category_id: categoryId }).eq("id", selectionId);
  if (error) return { error: "Catégorie non enregistrée. Réessaie." };
  done();
  return { ok: "saved" };
}

/** Candidat à plusieurs nationalités : le joueur choisit celle qui compte. */
export async function setNationality(selectionId: string, country: string) {
  const { profile, supabase, editable, closed } = await context();
  if (!editable) return { error: closed ? CLOSED : "Ta liste est soumise." };
  const { data: sel } = await supabase
    .from("selections")
    .select("personalities (personality_nationalities (country_code))")
    .eq("id", selectionId)
    .eq("user_id", profile.id)
    .maybeSingle();
  const allowed = ((sel?.personalities as unknown as { personality_nationalities: { country_code: string }[] } | null)?.personality_nationalities ?? []).map(
    (n) => n.country_code,
  );
  if (!allowed.includes(country)) return { error: "Choisis une de ses nationalités." };
  const { error } = await supabase.from("selections").update({ nationality: country }).eq("id", selectionId);
  if (error) return { error: "Nationalité non enregistrée. Réessaie." };
  done();
  return { ok: "saved" };
}

const messageSchema = z.string().trim().max(500, "Message trop long (500 caractères maximum).");

/** Soumet la liste, avec un message facultatif aux admins (ex. les bonus qu'ils doivent juger). */
export async function submitList(message: string) {
  const parsed = messageSchema.safeParse(message);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { profile, season, supabase, editable, closed } = await context();
  if (!editable) return { error: closed ? CLOSED : "Ta liste est déjà soumise." };
  const { data: sels } = await supabase
    .from("selections")
    .select("category_id, nationality, personalities (personality_nationalities (country_code))")
    .eq("season_id", season.id)
    .eq("user_id", profile.id);
  const rows = (sels ?? []) as unknown as { category_id: string | null; nationality: string | null; personalities: { personality_nationalities: { country_code: string }[] } }[];
  if (rows.length < 20) return { error: "Il faut 20 candidats pour soumettre." };
  const noCategory = rows.filter((r) => !r.category_id).length;
  if (noCategory) return { error: `Il manque la catégorie ${noCategory === 1 ? "d'un candidat" : `de ${noCategory} candidats`}.` };
  const noNationality = rows.filter((r) => (r.personalities?.personality_nationalities ?? []).length > 1 && !r.nationality).length;
  if (noNationality) return { error: `Il manque la nationalité ${noNationality === 1 ? "d'un candidat binational" : `de ${noNationality} candidats binationaux`}.` };
  // Avant le changement de statut : une fois la liste soumise, la base refuse d'y toucher.
  const { error: messageError } = parsed.data
    ? await supabase
        .from("list_messages")
        .upsert({ season_id: season.id, user_id: profile.id, message: parsed.data, updated_at: new Date().toISOString() })
    : await supabase.from("list_messages").delete().eq("season_id", season.id).eq("user_id", profile.id);
  if (messageError) return { error: "Message non enregistré, liste non soumise. Réessaie." };
  const { error } = await supabase
    .from("season_participants")
    .update({ list_status: "submitted", submitted_at: new Date().toISOString(), rejection_reason: null })
    .eq("season_id", season.id)
    .eq("user_id", profile.id);
  if (error) return { error: "Soumission impossible. Réessaie." };
  done();
  return { ok: "submitted" };
}

const createSchema = z.object({
  first_name: z.string().trim().max(60),
  last_name: z.string().trim().min(1, "Nom requis").max(60),
  birth_date: z.iso.date("Date de naissance invalide"),
  sex: z.enum(["F", "M", "X"]),
  category_id: z.uuid("Catégorie requise"),
  description: z.string().trim().min(1, "Description requise").max(300, "Description trop longue (300 caractères max)"),
  country: z
    .string()
    .transform((v, ctx) => {
      const code = countryCode(v);
      if (!code) ctx.addIssue({ code: "custom", message: "Pays inconnu : choisis-le dans la liste (ex. France, Belgique…)." });
      return code ?? "";
    }),
  is_insider: z.enum(["on"]).optional(),
  replace: z.string().optional(),
});

/**
 * « Créer un candidat » : nouvelle fiche, vérifiée par un admin à la validation de la liste.
 * C'est le seul endroit où se déclare le Délit d'initié (un seul par liste).
 */
export async function createCandidate(_: ListActionState, form: FormData): Promise<ListActionState> {
  const res = await create(form);
  // Le formulaire se vide après une erreur : on garde le choix du Délit d'initié.
  return { ...res, insider: form.get("is_insider") === "on" };
}

async function create(form: FormData): Promise<ListActionState> {
  const parsed = createSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const { profile, season, supabase, editable, closed } = await context();
  if (!editable) return { error: closed ? CLOSED : "Ta liste est soumise : elle ne se modifie plus." };

  const isInsider = d.is_insider === "on";
  if (isInsider) {
    const { data: insiders } = await supabase.from("selections").select("id").eq("season_id", season.id).eq("user_id", profile.id).eq("is_insider", true);
    if (insiders?.some((s) => s.id !== d.replace)) return { error: "Tu as déjà un délit d'initié dans ta liste." };
  }

  const display = [d.first_name, d.last_name].filter(Boolean).join(" ");
  const { data: person, error } = await supabase
    .from("personalities")
    .insert({
      first_name: d.first_name || null,
      last_name: d.last_name,
      display_name: display,
      name_normalized: normalizeName(display),
      birth_date: d.birth_date,
      sex: d.sex,
      category_id: d.category_id,
      description: d.description,
      // Délit d'initié = quelqu'un que le joueur connaît : la fiche est une personne privée.
      is_private: isInsider,
      created_by: profile.id,
    })
    .select("id")
    .single();
  if (error || !person) {
    return { error: error?.code === "23505" ? "Cette personnalité existe déjà : cherche-la." : "Création impossible." };
  }
  await supabase.from("personality_nationalities").insert({ personality_id: person.id, country_code: d.country });
  const res = await insertCandidate(person.id, d.replace || undefined, isInsider, d.category_id);
  if (res.error) return res;
  redirect("/ma-liste");
}
