import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { BonusJoueur } from "@/components/bonus-joueur";
import { CartonView } from "@/components/carton";
import { PlayerJokersButton, type JokersLock } from "@/components/player-jokers";
import { RANK_COLORS } from "@/components/ranking";
import { Body, Page } from "@/components/screen-header";
import { SuccesJoueur } from "@/components/succes";
import { getCarton, getPlayerJokers, type PlayerJoker } from "@/lib/carton";
import { seasonDeathsCount, type JokerType } from "@/lib/carton-types";
import { jokerDeadlines } from "@/lib/calendar";
import { getCurrentProfile, getCurrentSeason, getRuleSet, requireGameAccess, seasonFromParam } from "@/lib/data";
import { parisDay, parisMoment } from "@/lib/dates";
import { getAchievements } from "@/lib/game";
import { getBonusDecisions, obtainedBonuses, seasonRefDate } from "@/lib/lists";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";

/** Croix rose en haut à droite : retour au classement (remplace l'en-tête « ← Profil joueur »). */
function CloseLink() {
  return (
    <Link href="/classement" aria-label="Fermer le profil" className="absolute right-3 top-2 z-10 flex h-11 w-11 items-center justify-center text-2xl leading-none text-rose hover:text-os d:right-0 d:top-0">
      ✕
    </Link>
  );
}

export default async function JoueurPage(props: PageProps<"/joueur/[userId]">) {
  const { userId } = await props.params;
  const profile = await getCurrentProfile();
  // Les listes des autres : seulement une fois la sienne validée
  if (userId !== profile.id) await requireGameAccess();
  const current = await getCurrentSeason();
  const season = await seasonFromParam((await props.searchParams).saison, current);
  const supabase = await createClient();

  const { data: player } = await supabase.from("profiles").select("id, pseudo, first_name, last_name, avatar_path").eq("id", userId).maybeSingle();
  if (!player) notFound();
  const me = player.id === profile.id;
  const fullName = shortName(player.first_name, player.last_name, "");

  if (!season) {
    return (
      <Page>
        <h1 className="sr-only">Profil joueur</h1>
        <Body className="relative pt-16 d:pt-14">
          <CloseLink />
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        </Body>
      </Page>
    );
  }

  // Les listes des autres restent secrètes jusqu'à la révélation (sauf pour un admin)
  const revealed = !!season.reveal_at && new Date(season.reveal_at) <= new Date();
  const isAdmin = profile.role === "admin";
  const canSeeList = me || isAdmin || revealed;
  // Jokers des autres : cachés tant qu'on n'a pas posé ses premiers jokers, avant leur échéance (admin : toujours visibles)
  const deadline = jokerDeadlines(season).complicite;
  const checkLock = canSeeList && !me && !isAdmin && !(deadline && new Date(deadline) <= new Date());

  const [{ data: rankRow }, carton, allJokers, unlocked, myJokers, ruleSet, decisions] = await Promise.all([
    supabase.from("current_ranking").select("rank, total_points, deaths_count").eq("season_id", season.id).eq("user_id", userId).maybeSingle(),
    canSeeList ? getCarton(season, userId) : Promise.resolve(null),
    canSeeList ? getPlayerJokers(season.id, userId) : Promise.resolve([] as PlayerJoker[]),
    getAchievements(season.id, userId),
    checkLock ? supabase.from("jokers").select("type").eq("season_id", season.id).eq("user_id", profile.id) : Promise.resolve({ data: [] as { type: JokerType }[] }),
    checkLock && season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    canSeeList ? getBonusDecisions(season.id, userId) : Promise.resolve(null),
  ]);
  // Un Jeand'O ne s'affiche qu'au décès, même sur le profil de son auteur (il le retrouve dans « Mes jokers »)
  const jokers = allJokers.filter((j) => !j.secret);
  let lock: JokersLock | null = null;
  if (checkLock) {
    const count = (t: JokerType) => (myJokers.data ?? []).filter((j) => j.type === t).length;
    const todo: JokersLock["todo"] = [
      { type: "countdown", done: count("countdown"), total: 1 },
      { type: "creve", done: count("creve"), total: 1 },
      { type: "complicite", done: count("complicite"), total: ruleSet?.rules.complicitePerPlayer ?? 2 },
    ];
    if (!todo.every((t) => t.done >= t.total)) lock = { deadline: deadline ? parisMoment(deadline) : null, todo };
  }
  const items = carton?.items ?? [];
  // Bonus acquis : une fois la liste validée seulement (avant, elle peut encore changer)
  const listValidated = carton?.participant.status === "validated" || carton?.participant.status === "locked";
  const bonuses =
    carton?.rules && decisions && listValidated && items.length > 0
      ? { ...obtainedBonuses(carton.rules, carton.candidates, carton.categories, seasonRefDate(season), decisions), cap: carton.rules.selectionCap }
      : null;
  // Pas encore dans le classement : même règle que le calcul des points, seuls les morts de la saison comptent
  const deaths = rankRow?.deaths_count ?? seasonDeathsCount(items, parisDay(season.starts_at));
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
      <Body className="relative gap-2.5 pt-4 d:pt-0">
        <CloseLink />
        <div className="contents d:grid d:grid-cols-[340px_minmax(0,620px)] d:items-start d:gap-7 d:pr-14">
          {/* Colonne gauche : fiche, stats */}
          <div className="contents d:sticky d:top-6 d:flex d:flex-col d:gap-4">
            <section className="flex items-center gap-3.5 pr-9 d:glass d:flex-col d:gap-2.5 d:px-6 d:py-[26px] d:text-center">
              <span className="d:hidden">
                <Avatar pseudo={player.pseudo} url={player.avatar_path} size={96} />
              </span>
              <span className="hidden d:block">
                <Avatar pseudo={player.pseudo} url={player.avatar_path} size={160} />
              </span>
              <div className="min-w-0 flex-1 d:flex d:flex-col d:items-center d:gap-2.5">
                <h1 className="block font-titre text-[22px] uppercase leading-tight tracking-[.02em] [overflow-wrap:anywhere] d:mt-1.5 d:text-[30px] d:leading-none">{player.pseudo}</h1>
                {(fullName || me) && (
                  <span className="text-[13px] text-gris d:text-sm">
                    {[fullName, me ? "C'est toi" : ""].filter(Boolean).join(" · ")}
                  </span>
                )}
                {season.id !== current?.id && <span className="tag mt-1.5 w-fit border border-jaune text-jaune d:mt-0">Saison {season.year}</span>}
              </div>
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
          </div>

          {/* Carton */}
          <div className="flex flex-col gap-2.5 d:gap-3.5">
            {!canSeeList ? secret : items.length === 0 ? <p className="glass px-3.5 py-3 text-sm">Liste vide.</p> : (
              <CartonView
                items={items}
                label={me ? "Mon carton" : `Carton de ${player.pseudo}`}
                aside={<PlayerJokersButton pseudo={player.pseudo} me={me} viewerId={profile.id} jokers={jokers} lock={lock} />}
              />
            )}

            {bonuses && <BonusJoueur items={bonuses.items} total={bonuses.total} cap={bonuses.capped ? bonuses.cap : null} />}

            {canSeeList && <SuccesJoueur unlocked={unlocked} me={me} />}
          </div>
        </div>
      </Body>
    </Page>
  );
}

