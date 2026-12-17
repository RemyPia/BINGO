import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Podium, RankRow, RankStone } from "@/components/ranking";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getProfiles } from "@/lib/carton";
import { fmtPts } from "@/lib/carton-types";
import { getCurrentProfile, getRuleSet } from "@/lib/data";
import { potential } from "@/lib/lists";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export default async function SaisonArchiveePage(props: PageProps<"/saisons/[annee]">) {
  const { annee } = await props.params;
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { data: season } = await supabase.from("seasons").select("id, year, status, rule_set_id").eq("year", Number(annee)).maybeSingle();
  if (!season) notFound();
  const [{ data: run }, { data: events }, ruleSet] = await Promise.all([
    supabase.from("score_runs").select("id").eq("season_id", season.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("events").select("id, personality_id, death_date, personalities (display_name, birth_date, photo_path)").eq("season_id", season.id).eq("status", "confirmed").order("death_date"),
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
  ]);
  const { data: snaps } = run ? await supabase.from("ranking_snapshots").select("user_id, rank, total_points, deaths_count").eq("score_run_id", run.id).order("rank") : { data: [] };
  const profiles = await getProfiles((snaps ?? []).map((s) => s.user_id));
  const ranking = (snaps ?? []).map((s) => ({ ...s, pseudo: profiles.get(s.user_id)?.pseudo ?? "?", avatar_path: profiles.get(s.user_id)?.avatar_path ?? null }));
  const evs = (events ?? []) as unknown as { id: string; personality_id: string; death_date: string; personalities: { display_name: string; birth_date: string; photo_path: string | null } }[];
  const ids = evs.map((e) => e.personality_id);
  const { data: picks } = ids.length ? await readAll(() => supabase.from("selections").select("personality_id", { count: "exact" }).eq("season_id", season.id).in("personality_id", ids).order("id")) : { data: [] };
  const cited = new Set((picks ?? []).map((p) => p.personality_id));
  const lost = evs.filter((e) => !cited.has(e.personality_id)).reduce((s, e) => s + potential(ruleSet?.rules ?? null, e.personalities.birth_date, e.death_date).points, 0);
  const rest = ranking.slice(3);
  const mobileRest = rest.slice(0, 6);
  const meRow = rest.find((r) => r.user_id === profile.id);
  const shown = meRow && !mobileRest.includes(meRow) ? [...mobileRest, meRow] : mobileRest;

  const bilan = (
    <section className="flex flex-col gap-2 d:gap-3">
      <h2 className="titre">Bilan</h2>
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Joueurs", String(ranking.length), ""],
          ["Décès", String(evs.length), ""],
          ["Pts perdus", fmtPts(lost), "text-rose"],
        ].map(([k, v, c]) => (
          <div key={k} className="glass flex flex-col items-center gap-0.5 px-1.5 py-3 d:gap-1 d:py-3.5">
            <span className="order-2 label d:order-1">{k}</span>
            <span className={`order-1 font-titre text-[28px] leading-none d:order-2 d:text-[44px] ${c}`}>{v}</span>
          </div>
        ))}
      </div>
    </section>
  );
  const deaths = (
    <section className="flex flex-col gap-2 d:gap-3">
      <h2 className="titre">Les {evs.length} décès</h2>
      <div className="glass grid grid-cols-6 gap-x-1.5 gap-y-2.5 p-3 d:grid-cols-4 d:gap-px d:border-0 d:bg-anthracite d:p-0 d:shadow-[0_8px_0_rgba(0,0,0,.6)]">
        {evs.map((e) => {
          const d = new Date(e.death_date);
          return (
            <Link key={e.id} href={`/deces/${e.id}`} className="flex flex-col items-center gap-1 d:h-[130px] d:justify-center d:gap-2 d:bg-parti d:hover:bg-[#BEB7AB]">
              {e.personalities.photo_path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.personalities.photo_path} alt={e.personalities.display_name} className="h-[52px] w-11 object-cover object-top grayscale d:h-[76px] d:w-16" style={{ borderRadius: "24px 24px 3px 3px" }} />
              ) : (
                <span className="h-[52px] w-11 bg-[#8A8A8A] d:h-[76px] d:w-16" style={{ borderRadius: "24px 24px 3px 3px" }} title={e.personalities.display_name} />
              )}
              <span className="text-[11px] text-gris d:font-label d:text-[13px] d:uppercase d:tracking-[.06em] d:text-anthracite">{MOIS[d.getMonth()]}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );

  return (
    <Page>
      <ScreenHeader title={`Saison ${season.year}`} back="/saisons" backLabel="Saisons" right={<span className="bg-ardoise px-2 py-1 font-label text-xs uppercase tracking-[.08em] text-os d:border d:border-[rgba(236,230,214,.45)] d:bg-transparent">{season.status === "archived" ? "Archivée" : "En cours"}</span>} />
      <Body className="gap-[18px] d:gap-6">
        <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[minmax(0,636px)_minmax(0,1fr)] d:items-start d:gap-7">
          <div className="flex flex-col gap-[18px] d:gap-6">
            {ranking.length > 0 && <Podium ranking={ranking} />}
            <section className="flex flex-col gap-2 d:glass d:gap-0">
              <h2 className="titre d:px-4 d:pb-2 d:pt-[18px] d:text-[22px]">Classement final</h2>
              <div className="glass d:hidden">
                {shown.map((r) => (
                  <RankRow key={r.user_id} r={r} me={r.user_id === profile.id} sub={`${r.deaths_count} décès`} right={<span className="font-titre text-xl">{Number(r.total_points)}</span>} />
                ))}
                {rest.length > shown.length && <p className="py-3 text-center text-[13px] text-gris">+ {rest.length - shown.length} autres joueurs</p>}
              </div>
              <table className="hidden w-full border-collapse text-sm d:table">
                <thead>
                  <tr className="border-b border-[rgba(120,140,220,.3)] text-left font-label text-xs uppercase tracking-[.08em] text-gris">
                    <th className="px-4 py-3 font-normal">Rang</th>
                    <th className="px-4 py-3 font-normal">Joueur</th>
                    <th className="px-4 py-3 font-normal">Décès</th>
                    <th className="px-4 py-3 text-right font-normal">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {rest.map((r) => {
                    const me = r.user_id === profile.id;
                    return (
                      <tr key={r.user_id} className={`border-b border-[rgba(120,140,220,.14)] last:border-b-0 ${me ? "bg-[rgba(255,63,164,.32)] shadow-[inset_4px_0_0_#FF3FA4]" : "hover:bg-[rgba(120,140,220,.08)]"}`}>
                        <td className="h-[53px] w-14 px-4">
                          <RankStone rank={r.rank} size="lg" />
                        </td>
                        <td className="px-4">
                          <Link href={`/joueur/${r.user_id}`} className="flex items-center gap-3 font-bold hover:underline">
                            <Avatar pseudo={r.pseudo} url={r.avatar_path} size={32} />
                            {r.pseudo}
                            {me && " · toi"}
                          </Link>
                        </td>
                        <td className="px-4 text-[#C9C3B6]">{r.deaths_count} décès</td>
                        <td className="px-4 text-right font-titre text-lg">{Number(r.total_points)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
          <div className="flex flex-col gap-[18px] d:sticky d:top-6 d:gap-7">
            {bilan}
            {evs.length > 0 && deaths}
          </div>
        </div>
      </Body>
    </Page>
  );
}
