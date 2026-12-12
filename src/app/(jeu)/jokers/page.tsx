import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getPlayerJokers, getProfiles } from "@/lib/carton";
import { getCurrentProfile, getCurrentSeason, getRuleSet } from "@/lib/data";
import { getFullList } from "@/lib/lists";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { JokerCards, type Option, type TargetPlayer } from "./joker-cards";

export default async function JokersPage() {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  if (!season) {
    return (
      <Page>
        <ScreenHeader title="Mes jokers" back="/accueil" backLabel="Accueil" />
        <Body>
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        </Body>
      </Page>
    );
  }
  const supabase = await createClient();
  const [played, { candidates }, ruleSet, { data: sels }, { data: events }] = await Promise.all([
    getPlayerJokers(season.id, profile.id),
    getFullList(season, profile.id),
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    supabase.from("selections").select("id, user_id, personality_id, personalities (display_name)").eq("season_id", season.id).neq("user_id", profile.id),
    supabase.from("events").select("personality_id").eq("season_id", season.id).in("status", ["confirmed", "to_verify"]),
  ]);
  const dead = new Set((events ?? []).map((e) => e.personality_id));
  const own: Option[] = candidates.filter((c) => !c.deathDate).map((c) => ({ id: c.selectionId!, label: c.name, photo: c.photo }));
  const rows = (sels ?? []) as unknown as { id: string; user_id: string; personality_id: string; personalities: { display_name: string } }[];
  const profiles = await getProfiles([...new Set(rows.map((r) => r.user_id))]);
  const players = new Map<string, TargetPlayer>();
  for (const r of rows) {
    if (dead.has(r.personality_id)) continue;
    const p = profiles.get(r.user_id);
    const entry = players.get(r.user_id) ?? { id: r.user_id, label: p ? shortName(p.first_name, p.last_name, p.pseudo) : "?", candidates: [] };
    entry.candidates.push({ id: r.id, label: r.personalities.display_name, photo: null });
    players.set(r.user_id, entry);
  }
  const targets = [...players.values()].sort((a, b) => a.label.localeCompare(b.label, "fr"));
  targets.forEach((t) => t.candidates.sort((a, b) => a.label.localeCompare(b.label, "fr")));
  const countdown = played.find((j) => j.type === "countdown");
  const countdownPhoto = countdown ? (candidates.find((c) => c.name === countdown.name)?.photo ?? null) : null;

  return (
    <Page>
      <ScreenHeader title="Mes jokers" back="/accueil" backLabel="Accueil" />
      <Body className="gap-2.5 pt-2 d:pt-0">
        <JokerCards
          played={played}
          countdownPhoto={countdownPhoto}
          own={own}
          targets={targets}
          countdownPoints={ruleSet ? Number(ruleSet.row.countdown_points) : null}
          deadlines={{ countdown: season.submission_deadline, complicite: season.complicite_deadline, jeando: season.jeando_deadline }}
          season={{ start: season.starts_at.slice(0, 10), end: season.ends_at.slice(0, 10) }}
        />
      </Body>
    </Page>
  );
}
