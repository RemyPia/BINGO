import Link from "next/link";
import { Avatar } from "./avatar";

const STONES = [
  "linear-gradient(160deg,#F6DE7E,#CFA82A 55%,#9C7A12)",
  "linear-gradient(160deg,#F4F6F8,#C3C8D0 55%,#8E949E)",
  "linear-gradient(160deg,#E8AE72,#B0703C 55%,#7D4A22)",
  "linear-gradient(160deg,#9A6844,#5C3A21 55%,#3E2615)",
];
/** Couleur du texte de rang : or, argent, bronze, chocolat, puis os. */
export const RANK_COLORS = ["#E9C64A", "#D9DDE3", "#C08A5E", "#9A6844"];

/** Pierre de rang : or (1er), argent (2e), bronze (3e), chocolat (4e), gris bleuté ensuite. */
export function RankStone({ rank, size = "md" }: { rank: number; size?: "md" | "lg" }) {
  return (
    <span
      aria-label={`Rang ${rank}`}
      className={`flex shrink-0 items-center justify-center rounded-b-[3px] rounded-t-[16px] pt-1 font-titre ${size === "lg" ? "h-10 w-[34px] text-lg" : "h-9 w-[30px] text-base"}`}
      style={{ background: STONES[rank - 1] ?? "#3C4266", color: rank <= 3 ? "#14161A" : "#ECE6D6" }}
    >
      {rank}
    </span>
  );
}

export interface RankRowData {
  user_id: string;
  rank: number;
  pseudo: string;
  avatar_path: string | null;
  total_points: number;
  deaths_count?: number;
}

/** Ligne de classement (lien vers le profil). `me` : ligne surlignée en rose. */
export function RankRow({ r, me, sub, right }: { r: RankRowData; me: boolean; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Link
      href={`/joueur/${r.user_id}`}
      // Plus de 100 lignes : les précharger au défilement ferait autant de visites au serveur
      prefetch={false}
      className={`ligne ligne-lien flex min-h-12 items-center gap-3 px-3 d:px-3.5 ${me ? "bg-[rgba(255,63,164,.32)] shadow-[inset_4px_0_0_#FF3FA4] hover:bg-[rgba(255,63,164,.4)]" : ""}`}
    >
      <RankStone rank={r.rank} />
      <Avatar pseudo={r.pseudo} url={r.avatar_path} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">
          {r.pseudo}
          {me && " · toi"}
        </span>
        {sub && <span className="block text-xs text-gris">{sub}</span>}
      </span>
      {right ?? <span className="font-titre text-lg">{Number(r.total_points)}</span>}
    </Link>
  );
}

const PODIUM = [
  { bg: "linear-gradient(160deg,#F6DE7E,#CFA82A 55%,#9C7A12)", color: "#1A1404", h: "h-[156px] d:h-[196px]" },
  { bg: "linear-gradient(160deg,#F4F6F8,#C3C8D0 55%,#8E949E)", color: "#14161A", h: "h-[128px] d:h-[164px]" },
  { bg: "linear-gradient(160deg,#E8AE72,#B0703C 55%,#7D4A22)", color: "#1A0E05", h: "h-[110px] d:h-[146px]" },
];

/** Podium : 2e, 1er, 3e en pierres arrondies avec avatar posé dessus. */
export function Podium({ ranking }: { ranking: RankRowData[] }) {
  const order = [ranking[1], ranking[0], ranking[2]];
  return (
    <section className="flex items-end gap-2.5 pt-1.5 d:gap-3.5 d:pt-2.5">
      {order.map((r, i) => {
        if (!r) return <span key={i} className="flex-1" />;
        const p = PODIUM[r.rank - 1] ?? PODIUM[2];
        return (
          <Link key={r.user_id} href={`/joueur/${r.user_id}`} aria-label={`${r.rank}e ${r.pseudo}, ${Number(r.total_points)} points`} className="flex min-w-0 flex-1 flex-col items-center">
            <span className="relative z-[1] -mb-[18px] d:-mb-6">
              <span className="d:hidden">
                <Avatar pseudo={r.pseudo} url={r.avatar_path} size={40} />
              </span>
              <span className="hidden d:block">
                <Avatar pseudo={r.pseudo} url={r.avatar_path} size={52} />
              </span>
            </span>
            <span
              className={`flex w-full flex-col items-center gap-1 rounded-t-[48px] px-2 pt-6 text-center shadow-[0_6px_0_rgba(0,0,0,.5)] d:gap-1.5 d:rounded-t-[64px] d:pt-8 d:shadow-[0_8px_0_rgba(0,0,0,.5)] ${p.h}`}
              style={{ background: p.bg, color: p.color }}
            >
              <span className="font-titre text-[34px] leading-none d:text-[44px]">{r.rank}</span>
              <span className="line-clamp-2 w-full font-titre text-base leading-[1.05] [overflow-wrap:anywhere] d:text-xl">{r.pseudo}</span>
              <span className="font-label text-[13px] tracking-[.06em] d:text-sm">{Number(r.total_points)} PTS</span>
            </span>
          </Link>
        );
      })}
    </section>
  );
}

