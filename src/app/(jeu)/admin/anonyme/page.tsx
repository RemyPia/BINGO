import { redirect } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getProfiles } from "@/lib/carton";
import { getCurrentProfile, getOpenSeasons, getRuleSet } from "@/lib/data";
import { parisDay } from "@/lib/dates";
import { shortName } from "@/lib/names";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";
import { AnonymeForm, RevokeButton, type AnonymePlayer } from "./anonyme-form";

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default async function AnonymePage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = (await getOpenSeasons())[0];
  if (!season) redirect("/admin");
  const supabase = await createClient();
  const [rs, { data: participants }, { data: sels }, { data: awards }] = await Promise.all([
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    supabase.from("season_participants").select("user_id, list_status").eq("season_id", season.id).in("list_status", ["validated", "locked"]),
    readAll(() =>
      supabase.from("selections").select("id, user_id, personalities (display_name)", { count: "exact" }).eq("season_id", season.id).order("id"),
    ),
    supabase.from("special_awards").select("user_id, awarded_on, proof, selection_id").eq("season_id", season.id).eq("code", "anonyme").order("awarded_on", { ascending: false }),
  ]);
  const rule = rs?.rules.specialEvents.find((e) => e.code === "anonyme");
  const counted = new Set((participants ?? []).map((p) => p.user_id as string));
  const rows = (sels ?? []) as unknown as { id: string; user_id: string; personalities: { display_name: string } }[];
  const profiles = await getProfiles([...counted, ...(awards ?? []).map((a) => a.user_id as string)]);
  const label = (id: string) => {
    const p = profiles.get(id);
    return p ? `${p.pseudo}${p.first_name ? ` (${shortName(p.first_name, p.last_name, "")})` : ""}` : "?";
  };
  const done = new Set((awards ?? []).map((a) => a.user_id as string));
  const players: AnonymePlayer[] = [...counted]
    .filter((id) => !done.has(id))
    .map((id) => ({
      id,
      label: label(id),
      candidates: rows.filter((r) => r.user_id === id).map((r) => ({ id: r.id, label: r.personalities.display_name })).sort((a, b) => a.label.localeCompare(b.label, "fr")),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
  const candidateName = new Map(rows.map((r) => [r.id, r.personalities.display_name]));

  return (
    <Page>
      <ScreenHeader title="Anonyme mais pourtant" back="/admin" backLabel="Admin" />
      <Body className="d:max-w-[640px]">
        {!rule ? (
          <p className="glass p-4 text-sm">Cet événement n&apos;est pas dans le barème de la saison {season.year}.</p>
        ) : (
          <>
            <p className="text-sm text-gris">
              Un.e anonyme homonyme d&apos;un.e candidat.e est mort.e, coupure de presse à l&apos;appui : +{rule.points} points pour le joueur, une fois par liste.
            </p>
            <AnonymeForm seasonId={season.id} players={players} min={parisDay(season.starts_at)} max={parisDay(season.ends_at)} />
            <section className="flex flex-col gap-2">
              <h2 className="titre">Déjà accordés</h2>
              <ul className="glass">
                {(awards ?? []).length === 0 && <li className="px-3.5 py-2.5 text-sm text-gris">Aucun pour l&apos;instant.</li>}
                {(awards ?? []).map((a) => (
                  <li key={a.user_id} className="ligne flex items-center gap-3 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">
                        {label(a.user_id)} · {a.selection_id ? (candidateName.get(a.selection_id) ?? "candidat retiré") : "candidat retiré"}
                      </p>
                      <p className="truncate text-xs text-gris">
                        {fmt(a.awarded_on)} · {a.proof}
                      </p>
                    </div>
                    <RevokeButton seasonId={season.id} userId={a.user_id} />
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </Body>
    </Page>
  );
}
