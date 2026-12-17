import { JokerBadge } from "@/components/carton";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { Stele } from "@/components/stele";
import { ResponsiveTabs } from "@/components/tabs";
import { getProfiles, latestRunId } from "@/lib/carton";
import { ageAt, fmtPts, type JokerType } from "@/lib/carton-types";
import { getCurrentProfile, getCurrentSeason, getRuleSet } from "@/lib/data";
import { parisDay } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

interface Cited {
  id: string;
  name: string;
  photo: string | null;
  age: number;
  count: number;
}

function Row({ rank, c, sub, right }: { rank: number; c: { name: string; photo: string | null }; sub: string; right: string }) {
  return (
    <div className="ligne flex min-h-[45px] items-center gap-3 px-3 d:min-h-[54px] d:px-4">
      <span className="w-6 shrink-0 text-center font-titre text-xl text-gris">{rank}</span>
      <Stele photo={c.photo} name={c.name} w={30} h={35} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{c.name}</span>
        <span className="block text-xs text-gris">{sub}</span>
      </span>
      <span className="whitespace-nowrap font-titre text-xl uppercase d:text-[22px]">{right}</span>
    </div>
  );
}

function JokerRow({ type, c, sub, right }: { type: JokerType; c: { name: string; photo: string | null }; sub: string; right?: string }) {
  return (
    <div className="ligne flex min-h-[45px] items-center gap-3 px-3 d:min-h-[52px] d:px-4">
      <span className="relative shrink-0">
        <Stele photo={c.photo} name={c.name} w={34} h={40} />
        <span className="absolute -right-1.5 -top-1.5">
          <JokerBadge type={type} size={13} />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{c.name}</span>
        <span className="block truncate text-[13px] text-gris">{sub}</span>
      </span>
      {right && <span className="whitespace-nowrap font-titre text-lg uppercase d:text-xl">{right}</span>}
    </div>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-4 py-3 text-sm text-gris">{children}</p>;

export default async function StatsPage() {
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
  const [{ data: sels }, { data: events }, { data: jokers }, ruleSet, { data: specialScores }] = await Promise.all([
    supabase.from("selections").select("id, user_id, personality_id, personalities (display_name, birth_date, photo_path)").eq("season_id", season.id),
    supabase.from("events").select("personality_id").eq("season_id", season.id).eq("status", "confirmed"),
    supabase.from("jokers").select("user_id, type, predicted_date, target_selection_id").eq("season_id", season.id),
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    latestRunId(season.id).then(async (id) => (id ? await supabase.from("scores").select("user_id, points, detail").eq("score_run_id", id).eq("kind", "special") : { data: [] })),
  ]);
  const rows = (sels ?? []) as unknown as { id: string; user_id: string; personality_id: string; personalities: { display_name: string; birth_date: string; photo_path: string | null } }[];
  const dead = new Set((events ?? []).map((e) => e.personality_id));
  const today = parisDay();

  const byPerson = new Map<string, Cited>();
  for (const r of rows) {
    if (dead.has(r.personality_id)) continue;
    const c = byPerson.get(r.personality_id) ?? { id: r.personality_id, name: r.personalities.display_name, photo: r.personalities.photo_path, age: ageAt(r.personalities.birth_date, today), count: 0 };
    c.count++;
    byPerson.set(r.personality_id, c);
  }
  const all = [...byPerson.values()];
  const oldest = [...all].sort((a, b) => b.age - a.age).slice(0, 10);
  const youngest = [...all].sort((a, b) => a.age - b.age).slice(0, 10);
  const cited = [...all].sort((a, b) => b.count - a.count || b.age - a.age).slice(0, 10);
  const joueurs = (n: number) => `${n} joueur${n > 1 ? "s" : ""}`;

  const selById = new Map(rows.map((r) => [r.id, r]));
  const profiles = await getProfiles([...new Set(rows.map((r) => r.user_id).concat((jokers ?? []).map((j) => j.user_id), (specialScores ?? []).map((s) => s.user_id)))]);
  const pseudo = (id: string) => profiles.get(id)?.pseudo ?? "?";
  const js = (jokers ?? []) as { user_id: string; type: JokerType; predicted_date: string | null; target_selection_id: string }[];
  const countdowns = js
    .filter((j) => j.type === "countdown" && j.predicted_date && j.predicted_date >= today && selById.has(j.target_selection_id))
    .sort((a, b) => a.predicted_date!.localeCompare(b.predicted_date!));
  // Un Jeand'O n'apparaît qu'au décès du candidat, même pour celui qui l'a posé
  const targeted = (t: JokerType) =>
    js.filter((j) => {
      const s = j.type === t && selById.get(j.target_selection_id);
      return !!s && (t !== "jeando" || dead.has(s.personality_id));
    });
  // Événements spéciaux : qui les a décrochés (total par joueur et par événement)
  const specials = (ruleSet?.rules.specialEvents ?? []).map((e) => {
    const won = new Map<string, number>();
    for (const s of (specialScores ?? []) as { user_id: string; points: number; detail: { special?: string } }[])
      if (s.detail.special === e.code) won.set(s.user_id, (won.get(s.user_id) ?? 0) + Number(s.points));
    const x = e as typeof e & { description: string | null; emoji: string | null };
    return { ...x, won: [...won].sort((a, b) => b[1] - a[1]) };
  });
  const short = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  const person = (selId: string) => {
    const s = selById.get(selId)!;
    return { name: s.personalities.display_name, photo: s.personalities.photo_path };
  };

  return (
    <Page>
      <ScreenHeader title="Stats" />
      <Body className="gap-[18px] pt-2 d:gap-10 d:pt-0">
        <ResponsiveTabs
          panels={[
            { label: "Plus vieux", content: oldest.length ? oldest.map((c, i) => <Row key={c.id} rank={i + 1} c={c} sub={joueurs(c.count)} right={`${c.age} ans`} />) : <Empty>Aucun candidat.</Empty> },
            { label: "Plus jeunes", content: youngest.length ? youngest.map((c, i) => <Row key={c.id} rank={i + 1} c={c} sub={joueurs(c.count)} right={`${c.age} ans`} />) : <Empty>Aucun candidat.</Empty> },
            { label: "Plus cités", content: cited.length ? cited.map((c, i) => <Row key={c.id} rank={i + 1} c={c} sub={`${c.age} ans`} right={joueurs(c.count)} />) : <Empty>Aucun candidat.</Empty> },
          ]}
        />
        <section className="flex flex-col gap-2.5 d:gap-6">
          <h2 className="titre d:font-titre d:text-[30px]">Jokers</h2>
          <ResponsiveTabs
            panels={[
              {
                label: "Bernadette",
                content: countdowns.length ? countdowns.map((j) => <JokerRow key={j.target_selection_id} type="countdown" c={person(j.target_selection_id)} sub={pseudo(j.user_id)} right={short(j.predicted_date!)} />) : <Empty>Aucun Bernadette en cours.</Empty>,
              },
              {
                label: "Crève !",
                title: "Crève, salaud.e !",
                content: targeted("creve").length ? targeted("creve").map((j) => <JokerRow key={j.user_id} type="creve" c={person(j.target_selection_id)} sub={pseudo(j.user_id)} />) : <Empty>Aucun Crève, salaud.e ! posé.</Empty>,
              },
              {
                label: "Jeand'O",
                content: targeted("jeando").length ? (
                  targeted("jeando").map((j) => <JokerRow key={j.user_id} type="jeando" c={person(j.target_selection_id)} sub={`${pseudo(j.user_id)} → ${pseudo(selById.get(j.target_selection_id)!.user_id)}`} />)
                ) : (
                  <Empty>Les Jeand&apos;O restent secrets jusqu&apos;au décès.</Empty>
                ),
              },
              {
                label: "Complicités",
                content: targeted("complicite").length ? (
                  targeted("complicite").map((j) => <JokerRow key={j.target_selection_id + j.user_id} type="complicite" c={person(j.target_selection_id)} sub={`${pseudo(j.user_id)} → ${pseudo(selById.get(j.target_selection_id)!.user_id)}`} />)
                ) : (
                  <Empty>Aucune complicité jouée.</Empty>
                ),
              },
            ]}
            cols={2}
          />
        </section>
        {specials.length > 0 && (
          <section className="flex flex-col gap-2.5 d:gap-6">
            <h2 className="titre d:font-titre d:text-[30px]">Événements spéciaux</h2>
            <div className="glass">
              {specials.map((e) => (
                <div key={e.code} className="ligne flex min-h-[52px] items-center gap-3 px-3 py-2 d:min-h-[60px] d:px-4">
                  <span aria-hidden="true" className="w-7 shrink-0 text-center text-xl">
                    {e.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{e.label}</span>
                    <span className="block text-xs text-gris d:text-[13px]">{e.description}</span>
                  </span>
                  <span className="flex flex-col items-end text-right text-[13px]">
                    {e.won.length === 0 && <span className="text-gris">À venir</span>}
                    {e.won.map(([id, points]) => (
                      <span key={id} className="whitespace-nowrap">
                        {pseudo(id)} <b className={points < 0 ? "text-rose" : "text-acide"}>{points > 0 ? `+${fmtPts(points)}` : fmtPts(points)}</b>
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </Body>
    </Page>
  );
}
