import Link from "next/link";
import { Carton } from "@/components/carton";
import { Logo } from "@/components/logo";
import { getCurrentProfile, getCurrentSeason, getList, getRanking } from "@/lib/data";

export default async function AccueilPage() {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  const [list, ranking] = season ? await Promise.all([getList(season.id, profile.id), getRanking(season.id)]) : [[], []];
  const me = ranking.find((r) => r.user_id === profile.id);
  const deaths = list.filter((i) => i.deathDate).length;

  return (
    <main className="flex flex-col gap-5 px-5 pt-8">
      <Logo />
      {!season ? (
        <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
      ) : (
        <>
          <section className="glass flex items-center justify-between px-4 py-3" aria-label="Mon rang">
            <div>
              <p className="label">Saison {season.year}</p>
              <p className="font-titre text-[34px] leading-none">
                {me ? `${me.rank}e` : "—"}
                <span className="ml-2 align-middle font-label text-sm text-gris">/ {ranking.length}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="font-titre text-[34px] leading-none">{me ? Number(me.total_points) : 0} PTS</p>
              <p className="label">{deaths} décès</p>
            </div>
          </section>
          {list.length === 0 ? (
            <Link href="/ma-liste" className="btn btn-rose">
              Composer ma liste
            </Link>
          ) : (
            <Carton items={list} />
          )}
          {profile.role === "admin" && (
            <Link href="/admin/bareme" className="btn btn-acide">
              Administration
            </Link>
          )}
        </>
      )}
    </main>
  );
}
