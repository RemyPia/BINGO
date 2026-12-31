import Link from "next/link";
import { ageAt } from "@/lib/carton-types";
import { dansCombien, jourMois, type Bernadette } from "@/lib/bernadette";
import { Avatar } from "./avatar";
import { Stele } from "./stele";

/** Page Bernadette : le prochain en grand tout en haut (tous ceux du même jour), puis les suivants par ordre chronologique. */
export function BernadetteList({ prochains, suivants, today, viewerId }: { prochains: Bernadette[]; suivants: Bernadette[]; today: string; viewerId: string }) {
  if (!prochains.length) return <p className="glass p-4 text-sm">Aucun Bernadette à venir.</p>;
  const date = prochains[0].date;
  return (
    <>
      <section aria-label={prochains.length > 1 ? "Les prochains" : "Le prochain"} className="glass border-rose! flex flex-col gap-5 px-4 py-5 d:gap-7 d:px-8 d:py-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <h2 className="font-label text-[13px] uppercase tracking-[.1em] text-rose d:text-base">⌚ {prochains.length > 1 ? "Les prochains" : "Le prochain"}</h2>
          <p className="font-titre text-[44px] uppercase leading-none d:text-[80px]">{jourMois(date)}</p>
          <p className="font-label text-base uppercase tracking-[.08em] text-gris d:text-xl">{dansCombien(date, today)}</p>
        </div>
        <ul className="flex flex-wrap justify-center gap-x-6 gap-y-6 d:gap-x-12">
          {prochains.map((b) => (
            <li key={b.id} className="flex w-full max-w-[280px] flex-col d:max-w-[440px] items-center gap-3 text-center">
              <Stele photo={b.photo} name={b.name} w={150} h={177} />
              <span className="flex max-w-full flex-col gap-1">
                <span className="font-titre text-[26px] uppercase leading-tight [overflow-wrap:anywhere] d:text-[32px]">{b.name}</span>
                <span className="text-sm text-gris">{ageAt(b.birthDate, today)} ans</span>
              </span>
              <Link href={`/joueur/${b.playerId}`} prefetch={false} className="flex min-h-11 max-w-full items-center gap-2.5 hover:underline">
                <Avatar pseudo={b.pseudo} url={b.avatar} size={32} />
                <span className="truncate font-bold">
                  {b.pseudo}
                  {b.playerId === viewerId && <span className="text-rose"> · toi</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {suivants.length > 0 && (
        <ol aria-label="Les suivants" className="glass flex flex-col">
          {suivants.map((b) => {
            const me = b.playerId === viewerId;
            return (
              <li key={b.id} className="border-b border-[rgba(120,140,220,.15)] last:border-b-0">
                <Link
                  href={`/joueur/${b.playerId}`}
                  prefetch={false}
                  className={`flex min-h-[72px] items-center gap-3 px-3.5 py-2 d:gap-5 d:px-5 ${me ? "bg-[rgba(255,63,164,.32)] shadow-[inset_4px_0_0_#FF3FA4]" : "hover:bg-[rgba(120,140,220,.08)]"}`}
                >
                  <Stele photo={b.photo} name={b.name} w={46} h={54} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-sm font-bold d:text-base">{b.name}</span>
                    <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-[#C9C3B6]">
                      <Avatar pseudo={b.pseudo} url={b.avatar} size={20} />
                      <span className="truncate">
                        {b.pseudo}
                        {me && " · toi"}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-right">
                    <span className="font-titre text-lg uppercase leading-none d:text-xl">{jourMois(b.date, "short")}</span>
                    <span className="text-xs text-[#C9C3B6]">{dansCombien(b.date, today)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
