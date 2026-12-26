import { AgeHistogram, Big, DaysStrip, Legend, ProjectionRow, Segments, Tile, Waffle, dec, pad } from "@/components/stats-dashboard";
import { FoldTile, TopTiles } from "@/components/stats-fold";
import { TopCandidats } from "@/components/top-candidats";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { genderShares, nationalityCounts, type StatPerson } from "@/lib/candidate-stats";
import { getPickers, getProfiles } from "@/lib/carton";
import { ageAt, type CandidateView } from "@/lib/carton-types";
import { getCurrentProfile, getCurrentSeason, getRanking, getRuleSet, requireGameAccess } from "@/lib/data";
import { parisDay } from "@/lib/dates";
import { lecturePartagee } from "@/lib/lecture-partagee";
import { potential, seasonRefDate } from "@/lib/lists";
import { ageHistogram, alpha3, daysBetween, deathStreak, listAverageAges, mean, projectRanking } from "@/lib/stats-dashboard";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";

interface Alive {
  id: string;
  name: string;
  photo: string | null;
  age: number;
  count: number;
  person: Person;
}

type Person = {
  display_name: string;
  birth_date: string;
  death_date: string | null;
  photo_path: string | null;
  sex: StatPerson["sex"];
  personality_nationalities: { country_code: string }[];
};

const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-3.5 py-3 text-sm text-gris">{children}</p>;
const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export default async function StatsPage() {
  await requireGameAccess();
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  const revealed = !!season?.reveal_at && new Date(season.reveal_at) <= new Date();
  if (!season || (!revealed && profile.role !== "admin")) {
    return (
      <Page>
        <ScreenHeader title="Stats" />
        <Body>
          <p className="glass p-4 text-sm">Les stats s&apos;afficheront à la révélation des listes{season?.reveal_at ? `, le ${new Date(season.reveal_at).toLocaleDateString("fr-FR")}` : ""}.</p>
        </Body>
      </Page>
    );
  }
  const supabase = await createClient();
  // Les mêmes pour tous : gardées une minute une fois les listes révélées
  const {
    valeur: { sels, events, ranking, ruleSet },
    lu,
  } = await lecturePartagee("stats", season, async () => {
    const [s, e, ranking, ruleSet] = await Promise.all([
      readAll(() =>
        supabase
          .from("selections")
          .select("id, user_id, personality_id, personalities (display_name, birth_date, death_date, photo_path, sex, personality_nationalities (country_code))", { count: "exact" })
          .eq("season_id", season.id)
          .order("id"),
      ),
      supabase.from("events").select("personality_id, death_date, personalities (display_name, birth_date)").eq("season_id", season.id).eq("status", "confirmed"),
      getRanking(season.id),
      season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    ]);
    return { valeur: { sels: s.data, events: e.data, ranking, ruleSet }, complet: !s.error && !e.error && ranking.length > 0 && (!!ruleSet || !season.rule_set_id) };
  });
  const rows = sels as unknown as { id: string; user_id: string; personality_id: string; personalities: Person }[];
  const confirmed = (events ?? []) as unknown as { personality_id: string; death_date: string; personalities: { display_name: string; birth_date: string } }[];
  const today = parisDay();
  const start = parisDay(season.starts_at);
  // Seuls les morts de la saison comptent dans les chiffres ; un mort d'avant (Zombie, Précoce) n'est pas pour autant en vie
  const deaths = confirmed.filter((e) => e.death_date >= start);
  const dead = new Set(deaths.map((e) => e.personality_id));
  const gone = new Set(confirmed.map((e) => e.personality_id));
  const end = parisDay(season.ends_at);
  const refDate = seasonRefDate(season);
  const rules = ruleSet?.rules ?? null;

  // Chiffres clés
  // Jours sans décès : seulement les morts d'une liste de joueur (demandé par Rémy le 23 déc.)
  const listed = new Set(rows.map((r) => r.personality_id));
  const citedDeaths = deaths.filter((e) => listed.has(e.personality_id));
  const streak = deathStreak(
    citedDeaths.map((e) => e.death_date),
    start,
    today,
  );
  const lastDeath = [...citedDeaths].sort((a, b) => b.death_date.localeCompare(a.death_date))[0];
  const deathAges = [...new Map(deaths.map((e) => [e.personality_id, ageAt(e.personalities.birth_date, e.death_date)])).values()];
  const meanDead = mean(deathAges);
  const uniquePeople = [...new Map(rows.map((r) => [r.personality_id, r.personalities])).values()];
  const meanChosen = mean(uniquePeople.map((p) => ageAt(p.birth_date, refDate)));
  const deadCells = rows.filter((r) => dead.has(r.personality_id)).length;
  const rate = rows.length ? (deadCells * 100) / rows.length : 0;

  // Top 10 (candidats encore en vie)
  const byPerson = new Map<string, Alive>();
  for (const r of rows) {
    if (gone.has(r.personality_id) || r.personalities.death_date) continue;
    const c = byPerson.get(r.personality_id) ?? { id: r.personality_id, name: r.personalities.display_name, photo: r.personalities.photo_path, age: ageAt(r.personalities.birth_date, today), count: 0, person: r.personalities };
    c.count++;
    byPerson.set(r.personality_id, c);
  }
  const alive = [...byPerson.values()];
  const oldest = [...alive].sort((a, b) => b.age - a.age).slice(0, 10);
  const youngest = [...alive].sort((a, b) => a.age - b.age).slice(0, 10);
  const cited = [...alive].sort((a, b) => b.count - a.count || b.age - a.age).slice(0, 10);
  const joueurs = (n: number) => `${n} joueur${n > 1 ? "s" : ""}`;

  // Fiches des tops : mêmes infos que le panneau candidat d'un carton (page visible seulement une fois les listes révélées, ou par un admin)
  const topIds = [...new Set([...oldest, ...youngest, ...cited].map((c) => c.id))];
  const [{ data: details }, pickers] = await Promise.all([
    topIds.length ? supabase.from("personalities").select("id, description, categories (name)").in("id", topIds) : Promise.resolve({ data: [] }),
    getPickers([season.id], topIds),
  ]);
  const detail = new Map(((details ?? []) as unknown as { id: string; description: string | null; categories: { name: string } | null }[]).map((d) => [d.id, d]));
  const fiche = (c: Alive): CandidateView => {
    const pot = potential(rules, c.person.birth_date, refDate);
    const chips = pickers.get(c.id)?.[season.id] ?? [];
    return {
      selectionId: c.id,
      slot: 0,
      personalityId: c.id,
      name: c.name,
      photo: c.photo,
      categoryName: detail.get(c.id)?.categories?.name ?? null,
      countries: (c.person.personality_nationalities ?? []).map((n) => n.country_code),
      birthDate: c.person.birth_date,
      sex: c.person.sex,
      age: pot.age,
      multiplier: pot.multiplier,
      potential: pot.points,
      description: detail.get(c.id)?.description ?? null,
      isInsider: false,
      jokers: [],
      pickers: chips,
      pickCount: chips.length,
      dead: null,
      deathIndex: -1,
    };
  };
  const list = (items: Alive[], sub: (c: Alive) => string, value: (c: Alive) => string) =>
    items.length ? <TopCandidats items={items.map((c) => ({ c: fiche(c), sub: sub(c), value: value(c) }))} /> : <Empty>Aucun candidat.</Empty>;

  // Composition des listes : tous les candidats de la saison, morts compris
  const people = rows.map((r) => ({ id: r.personality_id, sex: r.personalities.sex, nationalities: (r.personalities.personality_nationalities ?? []).map((n) => n.country_code) }));
  const total = new Set(people.map((p) => p.id)).size;
  const genders = genderShares(people);
  const nations = nationalityCounts(people).slice(0, 10);

  // Joueurs
  const pseudos = new Map(ranking.map((r) => [r.user_id, r.pseudo]));
  const missing = [...new Set(rows.map((r) => r.user_id))].filter((id) => !pseudos.has(id));
  if (missing.length) for (const [id, p] of await getProfiles(missing)) pseudos.set(id, p.pseudo);
  const pseudo = (id: string) => pseudos.get(id) ?? "?";
  const listAges = listAverageAges(rows.map((r) => ({ userId: r.user_id, age: ageAt(r.personalities.birth_date, refDate) })));
  const myAge = listAges.find((l) => l.userId === profile.id);

  // Classement projeté
  const daysLeft = Math.max(0, daysBetween(today > start ? today : start, end));
  const projection = projectRanking(
    ranking.map((r) => ({ userId: r.user_id, pseudo: r.pseudo, rank: r.rank, points: Number(r.total_points) })),
    rows
      .filter((r) => !gone.has(r.personality_id) && !r.personalities.death_date)
      .map((r) => ({ userId: r.user_id, age: ageAt(r.personalities.birth_date, today), sex: r.personalities.sex, points: potential(rules, r.personalities.birth_date, refDate).points })),
    daysLeft,
  );
  const me = projection.find((p) => p.userId === profile.id);
  const maxProj = Math.max(1, ...projection.map((p) => p.projected));
  const arrow = (d: number) => (d > 0 ? ` ▲${d}` : d < 0 ? ` ▼${-d}` : "");

  const now = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(lu));

  return (
    <Page>
      <ScreenHeader title="Stats" right={<span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[.04em] text-acide"><span className="live-dot" aria-hidden="true" />LIVE</span>} />
      <Body className="gap-3.5 pt-0 d:gap-4">
        <p className="cap -mt-2 d:-mt-4">
          SAISON {season.year}
          <span className="hidden d:inline">
            {" "}· {ranking.length} LISTES · {total} CANDIDATS
          </span>{" "}
          · MAJ {now}
        </p>

        {/* Chiffres clés */}
        <div className="grid grid-cols-2 gap-3.5 d:grid-cols-3 d:gap-4">
          <div className="col-span-2 grid d:col-span-1">
            <Tile num="01" title="Jours sans décès" meta={`record ${pad(streak.record, 3)} j`}>
              <Big value={pad(streak.current, 3)} unit="JOURS" className="text-[64px] d:text-[80px]" />
              <div className="mt-4">
                <DaysStrip days={streak.last30} />
              </div>
              {lastDeath && (
                <p className="cap mt-2.5">
                  DERNIER : {lastDeath.personalities.display_name} · {dayLabel(lastDeath.death_date)}
                </p>
              )}
            </Tile>
          </div>
          <div className="grid">
            <Tile num="02" title="Âge moyen au décès">
              <Big value={meanDead === null ? "—" : dec(meanDead)} unit="ANS" />
              <p className="cap mt-3">
                {deaths.length} DÉCÈS
                {meanChosen !== null && (
                  <>
                    <br />μ LISTES {dec(meanChosen)}
                    {meanDead !== null && (
                      <>
                        <br />
                        <span className="text-[#FF6FBA]">
                          Δ {meanDead >= meanChosen ? "+" : "−"}
                          {dec(Math.abs(meanDead - meanChosen))} ANS
                        </span>
                      </>
                    )}
                  </>
                )}
              </p>
            </Tile>
          </div>
          <div className="grid">
            <Tile num="03" title="Mortalité des listes">
              <Big value={dec(rate)} unit="%" />
              <div className="mt-3.5 d:hidden">
                <Segments on={Math.round((rate * 20) / 100)} total={20} label={`${dec(rate)} % des cases sont mortes`} />
              </div>
              <div className="mt-3.5 hidden d:block">
                <Segments on={Math.round((rate * 40) / 100)} total={40} label={`${dec(rate)} % des cases sont mortes`} />
              </div>
              <p className="cap mt-2">
                {deadCells} / {rows.length} CASES
              </p>
            </Tile>
          </div>
        </div>

        <div className="grid gap-3.5 d:grid-cols-12 d:items-start d:gap-4">
          <div className="order-1 grid d:col-span-7">
            <Tile num="04" title="Âges : choisis vs morts" meta="% par tranche">
              <Legend
                items={[
                  { color: "#ECE6D6", label: "Choisis" },
                  { color: "#FF3FA4", label: "Morts" },
                ]}
              />
              <AgeHistogram chosen={ageHistogram(uniquePeople.map((p) => ageAt(p.birth_date, refDate)))} dead={ageHistogram(deathAges)} meanChosen={meanChosen} meanDead={meanDead} />
            </Tile>
          </div>

          <div className="order-2 d:order-3 d:col-span-12">
            <TopTiles
              panels={[
                { num: "05", label: "Plus vieux", meta: "vivants", content: list(oldest, (c) => joueurs(c.count), (c) => `${c.age} ans`) },
                { num: "06", label: "Plus jeunes", meta: "vivants", content: list(youngest, (c) => joueurs(c.count), (c) => `${c.age} ans`) },
                { num: "07", label: "Plus cités", meta: "joueurs", content: list(cited, (c) => `${c.age} ans`, (c) => joueurs(c.count)) },
              ]}
            />
          </div>

          <div className="order-3 grid d:order-2 d:col-span-5">
            <Tile num="08" title="Hommes / femmes" meta={`${total} candidats`}>
              {genders.length ? <Waffle groups={genders} /> : <p className="text-sm text-gris">Aucun candidat.</p>}
            </Tile>
          </div>

          <div className="order-4 d:col-span-6">
            <FoldTile num="09" title="Âge moyen des listes" meta={myAge ? `toi : ${dec(myAge.average)} ans` : meanChosen !== null ? `moy. ${dec(meanChosen)}` : undefined}>
              <div className="p-3.5">
                <div className="cap mb-1.5 flex justify-between">
                  <span className="text-[#FF6FBA]">▲ EHPAD</span>
                  <span>40 ─── 90 ANS</span>
                </div>
                <ol className="flex flex-col gap-0.5">
                  {listAges.map((l, i) => {
                    const mine = l.userId === profile.id;
                    const w = Math.min(100, Math.max(0, ((l.average - 40) * 100) / 50));
                    return (
                      <li key={l.userId} className="grid min-h-[22px] grid-cols-[24px_140px_minmax(0,1fr)_40px] items-center gap-x-2.5">
                        <span className="font-mono text-[13px] text-[#8B90B8]">{pad(i + 1)}</span>
                        <span className={`truncate text-[13px] ${mine ? "font-bold text-[#FF8FC8]" : ""}`}>
                          {pseudo(l.userId)}
                          {mine && " · toi"}
                        </span>
                        <span aria-hidden="true" className="relative h-2 bg-[rgba(120,140,220,.16)]">
                          <i className={`absolute inset-y-0 left-0 ${mine ? "bg-rose" : "bg-[#C9C3B6]"}`} style={{ width: `${w}%` }} />
                        </span>
                        <span className="text-right font-mono text-[13px]">{dec(l.average)}</span>
                      </li>
                    );
                  })}
                </ol>
                <p className="cap mt-1.5 text-acide">▼ KAMIKAZE</p>
              </div>
            </FoldTile>
          </div>

          <div className="order-5 d:col-span-6">
            <FoldTile num="10" title="Nationalités" meta={nations[0] && total ? `${alpha3(nations[0].code)} ${dec((nations[0].count * 100) / total)} %` : undefined}>
              <div className="flex flex-col gap-1.5 p-3.5">
                {nations.length ? (
                  nations.map((n) => (
                    <div key={n.code} className="grid min-h-[28px] grid-cols-[36px_minmax(0,1fr)_46px_30px] items-center gap-x-2.5 d:grid-cols-[40px_120px_minmax(0,1fr)_56px_34px]">
                      <span className="font-mono text-[13px] font-bold">{alpha3(n.code)}</span>
                      <span className="flex min-w-0 flex-col gap-[3px] d:contents">
                        <span className="truncate text-xs text-[#C9C3B6] d:text-[13px]">{n.name}</span>
                        <span aria-hidden="true" className="relative h-2 bg-[rgba(120,140,220,.16)]">
                          <i className="absolute inset-y-0 left-0 bg-os" style={{ width: `${(n.count * 100) / nations[0].count}%` }} />
                        </span>
                      </span>
                      <span className="text-right font-mono text-[13px]">{dec((n.count * 100) / total)}%</span>
                      <span className="text-right font-mono text-[13px] text-[#8B90B8]">{n.count}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-gris">Aucune nationalité renseignée.</p>
                )}
              </div>
            </FoldTile>
          </div>

          <div className="order-6 d:col-span-12">
            <FoldTile num="11" title="Classement projeté" meta={me ? `toi : #${pad(me.projectedRank)}${arrow(me.delta)}` : `fin : ${dayLabel(end)}`}>
              <div className="proj-ligne grid min-h-[30px] items-center gap-x-2.5 border-b border-dashed border-[rgba(120,140,220,.32)] px-3.5 font-mono text-[10px] uppercase text-[#8B90B8]">
                <span>#</span>
                <span className="text-right">Δ</span>
                <span>Joueur</span>
                <span className="hidden text-right d:block">Morts att.</span>
                <span className="text-right">
                  <span className="d:hidden">Act.</span>
                  <span className="hidden d:inline">Actuel</span>
                </span>
                <span className="d:hidden" />
                <span className="text-right">
                  <span className="d:hidden">Proj.</span>
                  <span className="hidden d:inline">Projeté</span>
                </span>
                <span className="hidden d:block" />
              </div>
              {projection.length ? projection.map((r) => <ProjectionRow key={r.userId} r={r} me={r.userId === profile.id} max={maxProj} />) : <Empty>Pas encore de joueurs.</Empty>}
              <p className="cap border-t border-dashed border-[rgba(120,140,220,.32)] px-3.5 pb-3 pt-2.5">
                {"// ESPÉRANCE D'APRÈS LES TABLES DE MORTALITÉ INSEE (ÂGE, SEXE). PAS UNE PRÉDICTION."}
              </p>
            </FoldTile>
          </div>
        </div>
      </Body>
    </Page>
  );
}
