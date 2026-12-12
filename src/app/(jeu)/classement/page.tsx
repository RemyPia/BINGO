import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Podium, RankRow, RankStone } from "@/components/ranking";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getCurrentSeason, getRanking, type RankingEntry } from "@/lib/data";
import { getRankEvolution } from "@/lib/game";
import { createClient } from "@/lib/supabase/server";

const LINE_COLORS = ["#E9C64A", "#D9DDE3", "#C08A5E", "#2F7BFF", "#8B5CFF", "#FF3FA4"];

function Evo({ n }: { n: number | undefined }) {
  if (!n) return <span className="text-gris">=</span>;
  return n > 0 ? <span className="font-bold text-acide">▲ {n}</span> : <span className="font-bold text-rose">▼ {-n}</span>;
}

/** Évolution : points de chaque joueur au fil des calculs (podium + toi). */
async function EvolutionChart({ seasonId, ranking, meId }: { seasonId: string; ranking: RankingEntry[]; meId: string }) {
  const supabase = await createClient();
  const { data: runs } = await supabase.from("score_runs").select("id, created_at").eq("season_id", seasonId).order("created_at", { ascending: false }).limit(20);
  const ordered = (runs ?? []).reverse();
  const tracked = ranking.slice(0, 5).map((r) => r.user_id);
  if (!tracked.includes(meId) && ranking.some((r) => r.user_id === meId)) tracked.push(meId);
  if (ordered.length < 2 || !tracked.length) {
    return <p className="glass px-3.5 py-3 text-sm text-gris">L&apos;évolution s&apos;affichera après plusieurs calculs des points.</p>;
  }
  const { data: snaps } = await supabase
    .from("ranking_snapshots")
    .select("score_run_id, user_id, total_points")
    .in("score_run_id", ordered.map((r) => r.id))
    .in("user_id", tracked);
  const W = 400;
  const H = 220;
  const max = Math.max(1, ...(snaps ?? []).map((s) => Number(s.total_points)));
  const x = (i: number) => 28 + (i * (W - 40)) / (ordered.length - 1);
  const y = (v: number) => H - 24 - (v / max) * (H - 40);
  return (
    <section className="glass flex flex-col gap-3 p-3.5">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Évolution des points">
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1="28" x2={W - 12} y1={y(max * t)} y2={y(max * t)} stroke="rgba(120,140,220,.18)" />
            <text x="0" y={y(max * t) + 4} fontSize="10" fill="#A39E92">
              {Math.round(max * t)}
            </text>
          </g>
        ))}
        {tracked.map((uid, k) => {
          const pts = ordered.map((run, i) => {
            const s = snaps?.find((sn) => sn.score_run_id === run.id && sn.user_id === uid);
            return s ? `${x(i)},${y(Number(s.total_points))}` : null;
          });
          const color = uid === meId ? "#FF3FA4" : LINE_COLORS[k % LINE_COLORS.length];
          return <polyline key={uid} points={pts.filter(Boolean).join(" ")} fill="none" stroke={color} strokeWidth={uid === meId ? 3 : 2} strokeLinejoin="round" />;
        })}
      </svg>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {tracked.map((uid, k) => {
          const r = ranking.find((rr) => rr.user_id === uid)!;
          return (
            <li key={uid} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5" style={{ background: uid === meId ? "#FF3FA4" : LINE_COLORS[k % LINE_COLORS.length] }} />
              {r.pseudo}
              {uid === meId && " · toi"}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default async function ClassementPage(props: PageProps<"/classement">) {
  const { vue } = await props.searchParams;
  const evolution = vue === "evolution";
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  const [ranking, evo] = season ? await Promise.all([getRanking(season.id), getRankEvolution(season.id)]) : [[], new Map<string, number>()];

  const tabs = (
    <div className="flex border border-[rgba(236,230,214,.5)]">
      {[
        ["Points", "/classement", !evolution],
        ["Évolution", "/classement?vue=evolution", evolution],
      ].map(([label, href, on]) => (
        <Link
          key={label as string}
          href={href as string}
          aria-current={on ? "page" : undefined}
          className={`flex min-h-10 flex-1 items-center justify-center font-titre text-sm uppercase tracking-[.04em] d:min-h-[42px] d:text-[15px] ${on ? "bg-os text-[#0B0A14]" : "text-os hover:bg-[rgba(236,230,214,.08)]"}`}
        >
          {label as string}
        </Link>
      ))}
    </div>
  );
  const tie = <p className="text-[13px] leading-normal text-gris max-d:text-center">À égalité : points de décès, puis nombre de candidats décédés.</p>;

  return (
    <Page>
      <ScreenHeader title="Classement" />
      <Body className="gap-3.5 pt-2">
        {ranking.length === 0 ? (
          <p className="glass p-4 text-sm">Pas encore de joueurs.</p>
        ) : (
          <div className="flex flex-col gap-3.5 d:grid d:grid-cols-[420px_minmax(0,1fr)] d:items-start d:gap-7">
            <div className="flex flex-col gap-3.5 d:sticky d:top-6 d:gap-[22px]">
              {tabs}
              {evolution ? <EvolutionChart seasonId={season!.id} ranking={ranking} meId={profile.id} /> : <Podium ranking={ranking} />}
              <div className="hidden d:block">{tie}</div>
            </div>

            {/* Mobile : liste à partir du 4e */}
            <ol className="glass d:hidden">
              {ranking.slice(3).map((r) => (
                <li key={r.user_id}>
                  <RankRow
                    r={r}
                    me={r.user_id === profile.id}
                    sub={
                      <>
                        {r.deaths_count} décès · <Evo n={evo.get(r.user_id)} />
                      </>
                    }
                    right={<span className="font-titre text-xl">{Number(r.total_points)}</span>}
                  />
                </li>
              ))}
            </ol>

            {/* Desktop : tableau complet */}
            <section className="glass hidden d:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[rgba(120,140,220,.3)] text-left font-label text-xs uppercase tracking-[.08em] text-gris">
                    <th scope="col" className="px-4 py-3 font-normal">Rang</th>
                    <th scope="col" className="px-4 py-3 font-normal">Joueur</th>
                    <th scope="col" className="px-4 py-3 font-normal">Décès</th>
                    <th scope="col" className="px-4 py-3 font-normal">Évolution</th>
                    <th scope="col" className="px-4 py-3 text-right font-normal">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {ranking.map((r) => {
                    const me = r.user_id === profile.id;
                    return (
                      <tr key={r.user_id} className={`border-b border-[rgba(120,140,220,.14)] last:border-b-0 ${me ? "bg-[rgba(255,63,164,.32)] shadow-[inset_4px_0_0_#FF3FA4]" : "hover:bg-[rgba(120,140,220,.08)]"}`}>
                        <td className="h-[52px] w-14 px-4">
                          <RankStone rank={r.rank} size="lg" />
                        </td>
                        <td className="px-4">
                          <Link href={`/joueur/${r.user_id}`} className="flex items-center gap-3 font-bold hover:underline">
                            <Avatar pseudo={r.pseudo} url={r.avatar_path} size={32} />
                            {r.pseudo}
                            {me && " · toi"}
                          </Link>
                        </td>
                        <td className="px-4 text-[#C9C3B6]">{r.deaths_count}</td>
                        <td className="px-4">
                          <Evo n={evo.get(r.user_id)} />
                        </td>
                        <td className="px-4 text-right font-titre text-lg">{Number(r.total_points)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
            <div className="d:hidden">{tie}</div>
          </div>
        )}
      </Body>
    </Page>
  );
}
