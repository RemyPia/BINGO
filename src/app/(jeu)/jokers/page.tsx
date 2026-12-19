import Link from "next/link";
import { CountdownCard } from "@/components/countdown";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { SeasonTabs } from "@/components/season-tabs";
import { getPlayerJokers, getProfiles } from "@/lib/carton";
import { getCurrentProfile, getListSeason, getOpenSeasons, getRuleSet, seasonFromParam } from "@/lib/data";
import { parisDay } from "@/lib/dates";
import { isDemoMode } from "@/lib/demo";
import { jokerDeadlines } from "@/lib/calendar";
import { getCountdown } from "@/lib/game";
import { getFullList } from "@/lib/lists";
import { shortName } from "@/lib/names";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";
import { JokerCards, type Option, type TargetPlayer } from "./joker-cards";

export default async function JokersPage(props: PageProps<"/jokers">) {
  const profile = await getCurrentProfile();
  const season = await seasonFromParam((await props.searchParams).saison, await getListSeason());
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
  const [played, { candidates }, ruleSet, { data: sels }, { data: events }, { data: shields }, demo] = await Promise.all([
    getPlayerJokers(season.id, profile.id),
    getFullList(season, profile.id),
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    readAll(() =>
      supabase
        .from("selections")
        .select("id, user_id, personality_id, personalities (display_name, death_date)", { count: "exact" })
        .eq("season_id", season.id)
        .neq("user_id", profile.id)
        .order("id"),
    ),
    supabase.from("events").select("personality_id").in("status", ["confirmed", "to_verify"]),
    readAll(() => supabase.from("jokers").select("target_selection_id", { count: "exact" }).eq("season_id", season.id).in("type", ["complicite", "creve"]).order("id")),
    isDemoMode(),
  ]);
  const dead = new Set((events ?? []).map((e) => e.personality_id));
  const own: Option[] = candidates.filter((c) => !c.deathDate).map((c) => ({ id: c.selectionId!, label: c.name, photo: c.photo }));
  const rows = sels as unknown as { id: string; user_id: string; personality_id: string; personalities: { display_name: string; death_date: string | null } }[];
  const profiles = await getProfiles([...new Set(rows.map((r) => r.user_id))]);
  const players = new Map<string, TargetPlayer>();
  for (const r of rows) {
    if (dead.has(r.personality_id) || r.personalities.death_date) continue;
    const p = profiles.get(r.user_id);
    const entry = players.get(r.user_id) ?? { id: r.user_id, label: p ? shortName(p.first_name, p.last_name, p.pseudo) : "?", candidates: [] };
    entry.candidates.push({ id: r.id, label: r.personalities.display_name, photo: null });
    players.set(r.user_id, entry);
  }
  const targets = [...players.values()].sort((a, b) => a.label.localeCompare(b.label, "fr"));
  targets.forEach((t) => t.candidates.sort((a, b) => a.label.localeCompare(b.label, "fr")));
  const rules = ruleSet?.rules;
  const deadlines = jokerDeadlines(season);
  const complicitesOpen = !!deadlines.complicite && new Date(deadlines.complicite) > new Date();
  const countdown = await getCountdown(season, profile.id, rules?.complicitePerPlayer ?? 2);

  return (
    <Page>
      <ScreenHeader
        title="Mes jokers"
        back="/accueil"
        backLabel="Accueil"
        right={
          <Link href="/les-jokers" className="font-label text-[13px] uppercase tracking-[.08em] text-rose underline-offset-4 hover:underline">
            Les jokers de tous →
          </Link>
        }
      />
      <Body className="gap-2.5 pt-2 d:pt-0">
        <SeasonTabs path="/jokers" seasons={await getOpenSeasons()} year={season.year} />
        {countdown?.href === "/jokers" && <CountdownCard countdown={{ ...countdown, href: undefined }} />}
        <JokerCards
          key={season.id}
          played={played}
          photos={Object.fromEntries(candidates.map((c) => [c.selectionId!, c.photo]))}
          own={own}
          targets={targets}
          shielded={shields.map((j) => j.target_selection_id)}
          rules={{
            countdown: rules?.countdownPoints ?? 101,
            creveBonus: rules?.creveBonus ?? 10,
            creveMalus: rules?.creveMalus ?? -10,
            complicites: rules?.complicitePerPlayer ?? 2,
          }}
          deadlines={deadlines}
          jeandoOpensAt={!demo && complicitesOpen ? deadlines.complicite : null}
          season={{ start: parisDay(season.starts_at), end: parisDay(season.ends_at) }}
        />
      </Body>
    </Page>
  );
}
