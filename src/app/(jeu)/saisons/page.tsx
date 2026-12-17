import Link from "next/link";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { createClient } from "@/lib/supabase/server";

const Stone1 = ({ year }: { year?: number }) => (
  <span
    aria-hidden="true"
    className={`flex shrink-0 items-center justify-center rounded-b-[3px] font-titre text-[#1A1404] ${year ? "h-10 w-10 rounded-t-[20px] pt-2 text-lg" : "h-[34px] w-[30px] rounded-t-[16px] pt-1 text-base"}`}
    style={{ background: "linear-gradient(160deg,#F6DE7E,#CFA82A 55%,#9C7A12)" }}
  >
    {year ?? 1}
  </span>
);

export default async function SaisonsPage() {
  const supabase = await createClient();
  const [{ data: seasons }, { data: hof }] = await Promise.all([
    supabase.from("seasons").select("id, year, status, ends_at").order("year", { ascending: false }),
    supabase.from("hall_of_fame").select("year, rank, player_name, points").lte("rank", 3).order("year", { ascending: false }).order("rank"),
  ]);
  const all = seasons ?? [];
  // Triées de la plus récente à la plus ancienne : la saison en cours est la dernière non archivée
  const open = all.filter((s) => s.status !== "archived");
  const current = open.at(-1);
  const next = open.length > 1 ? open[0] : null;
  const archived = all.filter((s) => s.status === "archived");
  const ids = all.map((s) => s.id);
  const [{ data: parts }, { data: events }] = await Promise.all([
    ids.length ? supabase.from("season_participants").select("season_id").in("season_id", ids) : Promise.resolve({ data: [] }),
    current ? supabase.from("events").select("id").eq("season_id", current.id).eq("status", "confirmed") : Promise.resolve({ data: [] }),
  ]);
  const players = (id: string) => (parts ?? []).filter((p) => p.season_id === id).length;
  const years = [...new Set((hof ?? []).map((h) => h.year))];
  const podium = (y: number, r: number) => (hof ?? []).find((h) => h.year === y && h.rank === r);
  const endLabel = current ? new Date(current.ends_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";

  return (
    <Page>
      <ScreenHeader title="Saisons et palmarès" />
      <Body className="gap-[18px] d:gap-6">
        <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[400px_minmax(0,1fr)] d:items-start d:gap-7">
          <div className="flex flex-col gap-[18px] d:gap-7">
            {current && (
              <section className="flex flex-col gap-2 d:gap-3">
                <h2 className="titre">Saison en cours</h2>
                <Link href="/classement" className="glass ligne-lien flex items-center gap-3 border-rose px-3.5 py-3 d:px-6 d:py-5">
                  <span className="min-w-0 flex-1">
                    <span className="block font-titre text-[28px] uppercase leading-none d:text-[38px]">Saison {current.year}</span>
                    <span className="text-[13px] text-gris d:text-sm">
                      {players(current.id)} joueurs · {(events ?? []).length} décès · fin le {endLabel}
                    </span>
                  </span>
                  <span className="tag bg-rose text-[13px] text-[#160611]">En cours</span>
                </Link>
                {next && (
                  <Link href="/ma-liste" className="glass ligne-lien flex items-center gap-3 px-3.5 py-3 d:px-6 d:py-4">
                    <span className="min-w-0 flex-1">
                      <span className="block font-titre text-[22px] uppercase leading-none d:text-[26px]">Saison {next.year}</span>
                      <span className="text-[13px] text-gris d:text-sm">Prépare ta liste</span>
                    </span>
                    <span className="tag border border-jaune text-[13px] text-jaune">À venir</span>
                  </Link>
                )}
              </section>
            )}
            <section className="flex flex-col gap-2 d:gap-3">
              <h2 className="titre">Saisons archivées</h2>
              <div className="glass">
                {archived.length === 0 && <p className="px-3.5 py-3 text-sm text-gris">Aucune saison archivée dans l&apos;appli.</p>}
                {archived.map((s) => (
                  <Link key={s.id} href={`/saisons/${s.year}`} className="ligne ligne-lien flex min-h-12 items-center gap-3 px-3.5 py-1.5 d:px-4 d:py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block font-titre text-[22px] uppercase leading-tight d:text-[26px]">Saison {s.year}</span>
                      <span className="text-[13px] text-gris">{players(s.id)} joueurs · classement final, listes, décès</span>
                    </span>
                    <span className="text-gris">›</span>
                  </Link>
                ))}
              </div>
            </section>
          </div>
          <section className="flex flex-col gap-2 d:gap-3">
            <h2 className="titre">Palmarès</h2>
            {/* Mobile */}
            <div className="glass d:hidden">
              {years.length === 0 && <p className="px-3.5 py-3 text-sm text-gris">Pas encore de palmarès.</p>}
              {years.map((y) => {
                const w = podium(y, 1);
                return (
                  <div key={y} className="ligne flex min-h-[59px] items-center gap-3 px-3.5 py-1.5">
                    <Stone1 year={y} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold">{w?.player_name}</span>
                      <span className="block text-xs text-gris">
                        {[podium(y, 2) && `2e ${podium(y, 2)!.player_name}`, podium(y, 3) && `3e ${podium(y, 3)!.player_name}`].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {w?.points != null && <span className="whitespace-nowrap font-titre text-lg">{Number(w.points)} PTS</span>}
                  </div>
                );
              })}
            </div>
            {/* Desktop */}
            <div className="glass hidden d:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[rgba(120,140,220,.3)] text-left font-label text-xs uppercase tracking-[.08em] text-gris">
                    <th className="px-4 py-3 font-normal">Saison</th>
                    <th className="px-4 py-3 font-normal">Vainqueur</th>
                    <th className="px-4 py-3 font-normal">2e</th>
                    <th className="px-4 py-3 font-normal">3e</th>
                    <th className="px-4 py-3 text-right font-normal">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {years.map((y) => {
                    const w = podium(y, 1);
                    return (
                      <tr key={y} className="border-b border-[rgba(120,140,220,.14)] last:border-b-0 hover:bg-[rgba(120,140,220,.08)]">
                        <td className="h-[53px] px-4 font-titre text-2xl">{y}</td>
                        <td className="px-4">
                          <span className="flex items-center gap-3 text-[15px] font-bold">
                            <Stone1 />
                            {w?.player_name}
                          </span>
                        </td>
                        <td className="px-4 text-[#C9C3B6]">{podium(y, 2)?.player_name}</td>
                        <td className="px-4 text-[#C9C3B6]">{podium(y, 3)?.player_name}</td>
                        <td className="px-4 text-right font-titre text-lg">{w?.points != null ? `${Number(w.points)} PTS` : ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </Body>
    </Page>
  );
}
