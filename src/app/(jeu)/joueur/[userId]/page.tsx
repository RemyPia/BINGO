import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Carton } from "@/components/carton";
import { ScreenHeader } from "@/components/screen-header";
import { Stele } from "@/components/stele";
import { getCurrentProfile, getCurrentSeason, getList } from "@/lib/data";
import { formatPts } from "@/lib/lists";
import { createClient } from "@/lib/supabase/server";

const KINDS = [
  { kind: "selection", label: "Sélection" },
  { kind: "death", label: "Décès" },
  { kind: "joker", label: "Jokers" },
  { kind: "cheh_bonus", label: "Bonus Cheh" },
] as const;

const fmtDate = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

export default async function JoueurPage(props: PageProps<"/joueur/[userId]">) {
  const { userId } = await props.params;
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  const supabase = await createClient();

  const { data: player } = await supabase.from("profiles").select("id, pseudo, avatar_path, birth_date").eq("id", userId).maybeSingle();
  if (!player) notFound();
  const me = player.id === profile.id;

  if (!season) {
    return (
      <main>
        <ScreenHeader title="Fiche joueur" back="/classement" />
        <p className="glass mx-5 p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
      </main>
    );
  }

  // Les listes des autres restent secrètes jusqu'à la révélation (sauf pour un admin)
  const revealed = !!season.reveal_at && new Date(season.reveal_at) <= new Date();
  const canSeeList = me || profile.role === "admin" || revealed;

  const [{ data: rankRow }, { count: playersCount }, list] = await Promise.all([
    supabase
      .from("current_ranking")
      .select("rank, total_points, deaths_count, score_run_id")
      .eq("season_id", season.id)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("season_participants").select("user_id", { count: "exact", head: true }).eq("season_id", season.id),
    canSeeList ? getList(season.id, userId) : Promise.resolve([]),
  ]);

  // Détail des points du dernier calcul (lisible avec les mêmes droits que la liste)
  const totals = new Map<string, number>();
  const deathPts = new Map<string, number>();
  if (canSeeList && rankRow?.score_run_id) {
    const { data: scores } = await supabase
      .from("scores")
      .select("kind, selection_id, points")
      .eq("score_run_id", rankRow.score_run_id)
      .eq("user_id", userId);
    for (const s of scores ?? []) {
      const pts = Number(s.points);
      totals.set(s.kind, (totals.get(s.kind) ?? 0) + pts);
      if (s.kind === "death" && s.selection_id) deathPts.set(s.selection_id, (deathPts.get(s.selection_id) ?? 0) + pts);
    }
  }

  const dead = list.filter((i) => i.deathDate).sort((a, b) => (b.deathDate ?? "").localeCompare(a.deathDate ?? ""));
  const deathsCount = rankRow?.deaths_count ?? dead.length;

  return (
    <main>
      <ScreenHeader title="Fiche joueur" back="/classement" />
      <div className="flex flex-col gap-[18px] px-5 pb-6">
        <section className={`glass flex items-center gap-3 px-3.5 py-3 ${me ? "shadow-[inset_4px_0_0_#FF3FA4]" : ""}`}>
          <Avatar pseudo={player.pseudo} url={player.avatar_path} size={56} />
          <div className="min-w-0 flex-1">
            <p className="font-titre text-xl uppercase leading-none">{player.pseudo}</p>
            {(me || player.birth_date) && (
              <p className="mt-1 text-xs text-gris">
                {[me && "C'est toi", player.birth_date && `Anniversaire le ${formatBirthday(player.birth_date)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
        </section>

        <section className="glass grid grid-cols-3 text-center" aria-label="Résumé">
          <div className="px-2 py-3">
            <p className="font-titre text-[28px] leading-none">{rankRow ? `${rankRow.rank}e` : "—"}</p>
            <p className="label mt-1">sur {playersCount ?? "—"}</p>
          </div>
          <div className="border-x border-[rgba(120,140,220,.2)] px-2 py-3">
            <p className="font-titre text-[28px] leading-none">{rankRow ? formatPts(Number(rankRow.total_points)) : 0}</p>
            <p className="label mt-1">points</p>
          </div>
          <div className="px-2 py-3">
            <p className="font-titre text-[28px] leading-none">{deathsCount}</p>
            <p className="label mt-1">décès</p>
          </div>
        </section>

        {!canSeeList ? (
          <p className="glass px-3.5 py-3 text-sm">
            Sa liste reste secrète jusqu&apos;à la révélation
            {season.reveal_at ? ` du ${new Date(season.reveal_at).toLocaleDateString("fr-FR")}` : ""}.
          </p>
        ) : (
          <>
            {totals.size > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="titre">Détail des points</h2>
                <ul className="glass">
                  {KINDS.filter((k) => totals.has(k.kind)).map((k) => (
                    <li key={k.kind} className="ligne flex min-h-11 items-center justify-between px-3.5 text-sm">
                      <span>{k.label}</span>
                      <span className="font-label">{formatPts(totals.get(k.kind) ?? 0)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {dead.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="titre">Ses décès ({dead.length})</h2>
                <ul className="glass">
                  {dead.map((d) => (
                    <li key={d.selectionId} className="ligne flex items-center gap-3 px-3.5 py-2">
                      <Stele photo={d.photoPath} name={d.name} dead w={36} h={42} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{d.name}</span>
                        <span className="block text-xs text-gris">Parti le {fmtDate(d.deathDate!)}</span>
                      </span>
                      {deathPts.has(d.selectionId) && (
                        <span className="font-label text-sm text-acide">+{formatPts(deathPts.get(d.selectionId)!)}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="flex flex-col gap-2">
              <h2 className="titre">{me ? "Mon carton" : "Son carton"}</h2>
              {list.length === 0 ? (
                <p className="glass px-3.5 py-3 text-sm">Liste vide.</p>
              ) : (
                <Carton items={list} label={me ? "Mon carton" : `Carton de ${player.pseudo}`} />
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

/** « 14 mars » à partir d'une date AAAA-MM-JJ (l'année reste privée). */
function formatBirthday(iso: string) {
  const [, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(2000, m - 1, d)).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
}
