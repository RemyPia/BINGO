import { HallOfFame, HofSummary, type HofDeath } from "@/components/hall-of-fame";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getPickers, latestRunId } from "@/lib/carton";
import { ageAt, type PlayerChip } from "@/lib/carton-types";
import { getCurrentProfile, getCurrentSeason, getRuleSet, requireGameAccess } from "@/lib/data";
import { parisDay } from "@/lib/dates";
import { lecturePartagee } from "@/lib/lecture-partagee";
import { VUES_CONNU } from "@/lib/options";
import { potential } from "@/lib/lists";
import { normalizeName } from "@/lib/names";
import { lireNotorietes, type Notorietes } from "@/lib/notoriete-morts";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";

/** Première saison : le Hall of Fame commence dès décembre 2026 (demandé par Rémy le 23 déc.). */
const FIRST_SEASON = 2027;

export default async function HallOfFamePage() {
  await requireGameAccess();
  const season = await getCurrentSeason();
  if (!season) {
    return (
      <Page>
        <ScreenHeader title="Hall of Fame" />
        <Body>
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        </Body>
      </Page>
    );
  }
  const supabase = await createClient();
  const start = parisDay(season.starts_at);
  const withDecember = season.year === FIRST_SEASON;
  const since = withDecember ? `${season.year - 1}-12-01` : start;
  // Les mêmes pour tous : gardées une minute une fois les listes révélées
  const lireCommun = async () => {
    const [events, ruleSet, runId, outside] = await Promise.all([
      supabase
        .from("events")
        .select("id, personality_id, death_date, personalities (display_name, birth_date, photo_path, description)")
        .eq("season_id", season.id)
        .eq("status", "confirmed")
        // Un mort d'avant la saison (Zombie, Précoce) n'a pas sa place dans les 12 mois ni dans le bilan :
        // seuls ceux de décembre 2026 ont leur case, à part
        .gte("death_date", since)
        .order("death_date", { ascending: false }),
      season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
      latestRunId(season.id),
      // Morts absents de la base (Wikipédia) : ils ne comptent qu'ici, jamais dans les points ni les stats
      readAll(() =>
        supabase
          .from("death_watch")
          .select("wikidata_id, title, name, birth_date, death_date", { count: "exact" })
          .eq("state", "outside")
          .gte("death_date", since)
          .lte("death_date", parisDay(season.ends_at))
          .order("wikidata_id"),
      ),
    ]);
    const [picks, scores] = await Promise.all([
      events.data?.length ? readAll(() => supabase.from("selections").select("personality_id", { count: "exact" }).eq("season_id", season.id).order("id")) : null,
      runId && events.data?.length ? readAll(() => supabase.from("scores").select("event_id, points", { count: "exact" }).eq("score_run_id", runId).eq("kind", "death").order("id")) : null,
    ]);
    const complet = !events.error && !outside.error && !picks?.error && !scores?.error && (!!ruleSet || !season.rule_set_id);
    return { valeur: { events: events.data, ruleSet, outside: outside.data, picks: picks?.data ?? [], scores: scores?.data ?? [] }, complet };
  };
  const [
    {
      valeur: { events, ruleSet, outside, picks, scores },
    },
    profile,
    notorietes,
  ] = await Promise.all([
    lecturePartagee("hall-of-fame", season, lireCommun),
    getCurrentProfile(),
    lireNotorietes().catch((error): Notorietes => {
      console.error("notoriété des morts :", error);
      return {};
    }),
  ]);
  const evs = (events ?? []) as unknown as { id: string; personality_id: string; death_date: string; personalities: { display_name: string; birth_date: string; photo_path: string | null; description: string | null } }[];
  const ids = evs.map((e) => e.personality_id);
  const pickCount = new Map<string, number>();
  for (const p of picks as { personality_id: string }[]) pickCount.set(p.personality_id, (pickCount.get(p.personality_id) ?? 0) + 1);
  // Avant la révélation, un joueur ne lit que sa propre liste
  const showPickers = profile.role === "admin" || (!!season.reveal_at && new Date(season.reveal_at) <= new Date());
  // Fiche d'un mort : les joueurs qui l'avaient
  const chips = showPickers ? await getPickers([season.id], ids.filter((id) => pickCount.has(id))) : new Map<string, Record<string, PlayerChip[]>>();
  const earned = new Map<string, number>();
  for (const s of scores as { event_id: string; points: number }[]) earned.set(s.event_id, (earned.get(s.event_id) ?? 0) + Number(s.points));

  const all: HofDeath[] = evs.map((e) => {
    const pickers = pickCount.get(e.personality_id) ?? 0;
    return {
      id: e.id,
      name: e.personalities.display_name,
      photo: e.personalities.photo_path,
      birthDate: e.personalities.birth_date,
      description: e.personalities.description,
      chips: chips.get(e.personality_id)?.[season.id] ?? [],
      age: ageAt(e.personalities.birth_date, e.death_date),
      date: e.death_date,
      pickers,
      points: pickers > 0 ? (earned.get(e.id) ?? 0) : potential(ruleSet?.rules ?? null, e.personalities.birth_date, e.death_date).points,
    };
  });
  // Un admin a pu saisir le même mort à la main depuis
  const same = (name: string, date: string) => `${normalizeName(name)}|${date}`;
  const known = new Set(all.map((d) => same(d.name, d.date)));
  for (const w of outside as { wikidata_id: string; title: string; name: string; birth_date: string | null; death_date: string }[]) {
    // Seulement les gens assez connus en France ; pas encore mesuré = pas affiché
    if ((notorietes[w.wikidata_id] ?? 0) < VUES_CONNU) continue;
    if (known.has(same(w.name, w.death_date))) continue;
    all.push({
      id: w.wikidata_id,
      wiki: `https://fr.wikipedia.org/wiki/${encodeURIComponent(w.title.replace(/ /g, "_"))}`,
      name: w.name,
      photo: null,
      birthDate: w.birth_date,
      description: null,
      chips: [],
      age: w.birth_date ? ageAt(w.birth_date, w.death_date) : null,
      date: w.death_date,
      pickers: 0,
      points: w.birth_date ? potential(ruleSet?.rules ?? null, w.birth_date, w.death_date).points : (ruleSet?.rules.basePoints ?? 0),
    });
  }
  const deaths = all.filter((d) => d.date >= start);
  const before = withDecember ? all.filter((d) => d.date < start) : undefined;
  // Mois ouverts : jusqu'au mois en cours pour la saison de cette année, tous pour une saison passée
  const today = parisDay();
  const thisYear = Number(today.slice(0, 4));
  const lastMonth = season.year < thisYear ? 11 : season.year > thisYear ? -1 : Number(today.slice(5, 7)) - 1;
  const latest = deaths.reduce<string | null>((m, d) => (!m || d.date > m ? d.date : m), null);
  const initial = latest ? Number(latest.slice(5, 7)) - 1 : Math.max(withDecember ? -1 : 0, lastMonth);

  return (
    <Page>
      <ScreenHeader title="Hall of Fame" right={<HofSummary deaths={deaths} className="hidden w-[420px] d:grid" />} />
      <Body className="gap-4 pt-1.5 d:gap-6 d:pt-0">
        <HofSummary deaths={deaths} className="grid d:hidden" />
        <HallOfFame year={season.year} deaths={deaths} before={before} showPickers={showPickers} lastMonth={Math.max(lastMonth, initial)} initial={initial} />
      </Body>
    </Page>
  );
}
