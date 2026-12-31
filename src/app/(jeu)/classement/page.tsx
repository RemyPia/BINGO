import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Podium, RankRow, RankStone } from "@/components/ranking";
import { Body, Page } from "@/components/screen-header";
import { getCurrentProfile, getCurrentSeason, getRanking, requireGameAccess } from "@/lib/data";

export default async function ClassementPage() {
  await requireGameAccess();
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  const ranking = season ? await getRanking(season.id) : [];

  return (
    <Page>
      <h1 className="sr-only">Classement</h1>
      <Body className="gap-3.5 pt-4 d:pt-0">
        {ranking.length === 0 ? (
          <p className="glass p-4 text-sm">Pas encore de joueurs.</p>
        ) : (
          <div className="flex flex-col gap-3.5 d:grid d:grid-cols-[420px_minmax(0,1fr)] d:items-start d:gap-7">
            <div className="flex flex-col gap-3.5 d:sticky d:top-6 d:gap-[22px]">
              <Podium ranking={ranking} />
            </div>

            {/* Mobile : liste à partir du 4e */}
            <ol className="glass d:hidden">
              {ranking.slice(3).map((r) => (
                <li key={r.user_id}>
                  <RankRow
                    r={r}
                    me={r.user_id === profile.id}
                    sub={`${r.deaths_count} décès`}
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
                          <Link href={`/joueur/${r.user_id}`} prefetch={false} className="flex items-center gap-3 font-bold hover:underline">
                            <Avatar pseudo={r.pseudo} url={r.avatar_path} size={32} />
                            {r.pseudo}
                            {me && " · toi"}
                          </Link>
                        </td>
                        <td className="px-4 text-[#C9C3B6]">{r.deaths_count}</td>
                        <td className="px-4 text-right font-titre text-lg">{Number(r.total_points)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
        )}
      </Body>
    </Page>
  );
}
