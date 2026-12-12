import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getCurrentSeason, getRanking } from "@/lib/data";

const STONES = [
  "linear-gradient(160deg,#F6DE7E,#CFA82A 55%,#9C7A12)",
  "linear-gradient(160deg,#F4F6F8,#C3C8D0 55%,#8E949E)",
  "linear-gradient(160deg,#E8AE72,#B0703C 55%,#7D4A22)",
  "linear-gradient(160deg,#9A6844,#5C3A21 55%,#3E2615)",
];

export default async function ClassementPage() {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  const ranking = season ? await getRanking(season.id) : [];

  return (
    <main>
      <ScreenHeader title="Classement" />
      <div className="px-5">
        {ranking.length === 0 ? (
          <p className="glass p-4 text-sm">Pas encore de joueurs.</p>
        ) : (
          <ol className="glass">
            {ranking.map((r) => {
              const me = r.user_id === profile.id;
              return (
                <li key={r.user_id} className="ligne">
                  <Link
                    href={`/joueur/${r.user_id}`}
                    className={`flex min-h-12 items-center gap-3 px-3 transition-colors hover:bg-[rgba(255,255,255,.06)] ${me ? "bg-[rgba(255,63,164,.32)] shadow-[inset_4px_0_0_#FF3FA4]" : ""}`}
                  >
                  <span
                    aria-label={`Rang ${r.rank}`}
                    className="flex h-9 w-[30px] shrink-0 items-center justify-center rounded-t-[16px] rounded-b-[3px] pt-1 font-titre text-base"
                    style={{
                      background: STONES[r.rank - 1] ?? "#3C4266",
                      color: r.rank <= 3 ? "#14161A" : "#ECE6D6",
                    }}
                  >
                    {r.rank}
                  </span>
                  <Avatar pseudo={r.pseudo} url={r.avatar_path} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">
                      {r.pseudo}
                      {me && " · toi"}
                    </span>
                    <span className="text-xs text-gris">{r.deaths_count} décès</span>
                  </span>
                  <span className="font-titre text-base">{Number(r.total_points)}</span>
                  <span aria-hidden="true" className="text-gris">›</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </main>
  );
}
