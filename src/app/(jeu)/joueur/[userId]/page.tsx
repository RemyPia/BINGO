import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { CartonView, JokerBadge } from "@/components/carton";
import { RANK_COLORS } from "@/components/ranking";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { SuccesJoueur } from "@/components/succes";
import { getCarton, getPlayerJokers, type PlayerJoker } from "@/lib/carton";
import { JOKER_LABEL } from "@/lib/carton-types";
import { getCurrentProfile, getCurrentSeason, requireGameAccess, seasonFromParam } from "@/lib/data";
import { getAchievements } from "@/lib/game";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";

const fmtDate = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function jokerDetail(j: PlayerJoker) {
  return j.type === "countdown" ? (j.predictedDate ? fmtDate(j.predictedDate) : "") : j.targetPlayer ? `chez ${j.targetPlayer}` : "";
}

export default async function JoueurPage(props: PageProps<"/joueur/[userId]">) {
  const { userId } = await props.params;
  const profile = await getCurrentProfile();
  // Les listes des autres : seulement une fois la sienne validée
  if (userId !== profile.id) await requireGameAccess();
  const current = await getCurrentSeason();
  const season = await seasonFromParam((await props.searchParams).saison, current);
  const supabase = await createClient();

  const { data: player } = await supabase.from("profiles").select("id, pseudo, first_name, last_name, avatar_path, birth_date").eq("id", userId).maybeSingle();
  if (!player) notFound();
  const me = player.id === profile.id;
  const fullName = shortName(player.first_name, player.last_name, "");

  if (!season) {
    return (
      <Page>
        <ScreenHeader title="Profil joueur" back="/classement" backLabel="Classement" />
        <Body>
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        </Body>
      </Page>
    );
  }

  // Les listes des autres restent secrètes jusqu'à la révélation (sauf pour un admin)
  const revealed = !!season.reveal_at && new Date(season.reveal_at) <= new Date();
  const canSeeList = me || profile.role === "admin" || revealed;

  const [{ data: rankRow }, carton, allJokers, unlocked] = await Promise.all([
    supabase.from("current_ranking").select("rank, total_points, deaths_count").eq("season_id", season.id).eq("user_id", userId).maybeSingle(),
    canSeeList ? getCarton(season, userId) : Promise.resolve(null),
    canSeeList ? getPlayerJokers(season.id, userId) : Promise.resolve([] as PlayerJoker[]),
    getAchievements(season.id, userId),
  ]);
  // Un Jeand'O ne s'affiche qu'au décès, même sur le profil de son auteur (il le retrouve dans « Mes jokers »)
  const jokers = allJokers.filter((j) => !j.secret);
  const items = carton?.items ?? [];
  const deaths = rankRow?.deaths_count ?? items.filter((i) => i.dead).length;
  const rank = rankRow?.rank ?? null;

  const stats: [string, string, string | undefined][] = [
    ["Rang", rank ? `${rank}e` : "—", rank ? RANK_COLORS[rank - 1] : undefined],
    ["Points", String(rankRow ? Number(rankRow.total_points) : 0), undefined],
    ["Décès", String(deaths), undefined],
  ];

  const secret = (
    <p className="glass px-3.5 py-3 text-sm">
      Sa liste reste secrète jusqu&apos;à la révélation{season.reveal_at ? ` du ${new Date(season.reveal_at).toLocaleDateString("fr-FR")}` : ""}.
    </p>
  );

  return (
    <Page>
      <ScreenHeader
        title="Profil joueur"
        back="/classement"
        backLabel="Classement"
        right={season.id !== current?.id && <span className="tag border border-jaune text-jaune">Saison {season.year}</span>}
      />
      <Body className="gap-2.5">
        <div className="contents d:grid d:grid-cols-[340px_minmax(0,620px)] d:items-start d:gap-7">
          {/* Colonne gauche : fiche, stats, jokers */}
          <div className="contents d:sticky d:top-6 d:flex d:flex-col d:gap-4">
            <section className="flex items-center gap-3.5 d:glass d:flex-col d:gap-2.5 d:px-6 d:py-[26px] d:text-center">
              <span className="d:hidden">
                <Avatar pseudo={player.pseudo} url={player.avatar_path} size={56} />
              </span>
              <span className="hidden d:block">
                <Avatar pseudo={player.pseudo} url={player.avatar_path} size={96} />
              </span>
              <span className="min-w-0 flex-1 d:flex d:flex-col d:items-center d:gap-2.5">
                <span className="block font-titre text-[22px] uppercase leading-tight tracking-[.02em] d:mt-1.5 d:text-[30px] d:leading-none">{player.pseudo}</span>
                {(fullName || me || player.birth_date) && (
                  <span className="text-[13px] text-gris d:text-sm">
                    {[fullName, me ? "C'est toi" : "", player.birth_date ? `Anniversaire le ${formatBirthday(player.birth_date)}` : ""].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
            </section>

            <section className="grid grid-cols-3 gap-2" aria-label="Résumé">
              {stats.map(([k, v, color]) => (
                <div key={k} className="glass flex flex-col gap-0.5 px-3 py-2 d:items-center d:gap-1 d:px-1.5 d:py-3.5">
                  <span className="label">{k}</span>
                  <span className="font-titre text-2xl leading-[1.1] d:text-[32px] d:leading-none" style={color ? { color } : undefined}>
                    {v}
                  </span>
                </div>
              ))}
            </section>

            {jokers.length > 0 && (
              <section className="glass hidden d:block">
                <div className="px-4 pb-1.5 pt-4">
                  <h2 className="titre">Jokers</h2>
                </div>
                {jokers.map((j) => (
                  <div key={j.id} className="ligne flex min-h-14 items-center gap-3.5 px-4">
                    <span className="w-[26px] text-center">
                      <JokerBadge type={j.type} size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="label block">{JOKER_LABEL[j.type]}</span>
                      <span className="text-sm font-bold">{j.name}</span>
                    </span>
                    <span className="text-[13px] text-gris">{jokerDetail(j)}</span>
                  </div>
                ))}
              </section>
            )}
          </div>

          {/* Carton */}
          <div className="flex flex-col gap-2.5 d:gap-3.5">
            {!canSeeList ? secret : items.length === 0 ? <p className="glass px-3.5 py-3 text-sm">Liste vide.</p> : <CartonView items={items} label={me ? "Mon carton" : `Carton de ${player.pseudo}`} />}

            {/* Mobile : jokers en 3 cartes sous le carton */}
            {jokers.length > 0 && (
              <section className="grid grid-cols-3 gap-2 d:hidden">
                {jokers.map((j) => (
                  <div key={j.id} className="glass flex flex-col items-center justify-center gap-[3px] px-1.5 py-2.5 text-center">
                    <JokerBadge type={j.type} size={22} />
                    <span className="font-label text-xs uppercase tracking-[.06em] text-rose">{JOKER_LABEL[j.type]}</span>
                    <span className="text-[13px] font-bold leading-tight">{j.name}</span>
                    <span className="text-xs text-gris">{jokerDetail(j)}</span>
                  </div>
                ))}
              </section>
            )}

            {canSeeList && <SuccesJoueur unlocked={unlocked} me={me} />}
          </div>
        </div>
      </Body>
    </Page>
  );
}

/** « 14 mars » à partir d'une date AAAA-MM-JJ (l'année reste privée). */
function formatBirthday(iso: string) {
  const [, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(2000, m - 1, d)).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
}
