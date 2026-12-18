import Link from "next/link";
import { CartonView } from "@/components/carton";
import { ChehBanner } from "@/components/cheh-banner";
import { InstallCard } from "@/components/install-app";
import { Logo } from "@/components/logo";
import { RankRow } from "@/components/ranking";
import { getCarton } from "@/lib/carton";
import { canSeeGame, getCurrentProfile, getCurrentSeason, getListSeason, getNextSeason, getOpenSeasons, getRanking, getRuleSet } from "@/lib/data";
import { evolutionLabel, getJokerDeadline, getOpenCheh, getRankEvolution } from "@/lib/game";
import { getListSummary } from "@/lib/lists";

export default async function AccueilPage() {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  if (!season) {
    return (
      <main className="flex flex-col gap-5 px-5 pt-8 d:px-12">
        <Logo />
        <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
      </main>
    );
  }
  if (!(await canSeeGame())) return <NewPlayerHome />;
  const next = await getNextSeason();
  const ruleSetPromise = season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null);
  const [{ items }, ranking, cheh, deadline, evo, nextList] = await Promise.all([
    getCarton(season, profile.id),
    getRanking(season.id),
    getOpenCheh(await getOpenSeasons(), profile.id),
    ruleSetPromise.then((r) => getJokerDeadline(season, profile.id, r?.rules.complicitePerPlayer ?? 2)),
    getRankEvolution(season.id),
    next ? getListSummary(next, profile.id) : Promise.resolve(null),
  ]);
  const me = ranking.find((r) => r.user_id === profile.id);
  const isAdmin = profile.role === "admin";

  const rankCard = (
    <Link href="/classement" className="glass ligne-lien flex min-h-[52px] items-center gap-3.5 px-3.5 py-1.5 d:min-h-[92px] d:gap-5 d:px-6">
      <span className="font-titre text-[32px] leading-none d:text-[80px] d:leading-[.9]">{me ? `${me.rank}e` : "—"}</span>
      <span className="flex-1">
        <span className="block text-[15px] font-bold d:text-lg">{me ? Number(me.total_points) : 0} points</span>
        <span className="text-[13px] text-gris d:text-sm">{evolutionLabel(evo.get(profile.id))}</span>
      </span>
      <span className="text-[13px] text-gris">
        <span className="d:hidden">Classement </span>›
      </span>
    </Link>
  );
  const deadlineCard = deadline && (
    <Link href="/jokers" aria-label="Échéances jokers" className="glass ligne-lien flex min-h-11 items-center gap-2.5 px-3.5 py-1.5 d:min-h-[70px] d:px-6">
      <span className="min-w-0 flex-1">
        <span className="block font-label text-[13px] uppercase tracking-[.06em] text-gris">Échéances jokers</span>
        <span className="block text-sm font-bold d:text-[15px]">{deadline}</span>
      </span>
      <span className="text-[13px] text-gris">›</span>
    </Link>
  );
  // Liste de la saison à venir, à préparer pendant que celle-ci se termine
  const nextCard = next && nextList && (
    <Link href="/ma-liste" className="glass ligne-lien flex min-h-11 items-center gap-2.5 border-rose px-3.5 py-1.5 d:min-h-[70px] d:px-6">
      <span className="min-w-0 flex-1">
        <span className="block font-label text-[13px] uppercase tracking-[.06em] text-gris">Ma liste {next.year}</span>
        <span className="block text-sm font-bold d:text-[15px]">{nextList}</span>
      </span>
      <span className="text-[13px] text-gris">›</span>
    </Link>
  );
  const top = ranking.slice(0, 4);
  const meOutside = me && me.rank > 4 ? me : null;

  return (
    <main className="d:px-12 d:pt-8">
      <div className="mx-auto flex w-full flex-col d:max-w-[1120px] d:gap-6">
        {/* Mobile : le logo est dans la barre du haut, le titre reste pour les lecteurs d'écran */}
        <h1 className="titre-ecran min-h-[54px] items-end max-d:sr-only d:flex">Accueil</h1>

        <div className="flex flex-col gap-2.5 px-5 pt-3.5 d:gap-6 d:px-0 d:pt-0">
          <InstallCard />
          {cheh && <ChehBanner eventId={cheh.eventId} name={cheh.name} closesAt={cheh.closesAt} />}
          <div className="contents d:grid d:grid-cols-[minmax(0,620px)_minmax(0,1fr)] d:items-start d:gap-7">
            {/* Mobile : échéances et rang au-dessus du carton */}
            <div className="flex flex-col gap-2.5 d:hidden">
              {nextCard}
              {deadlineCard}
              {rankCard}
            </div>
            {items.length === 0 ? (
              <Link href="/ma-liste" className="btn btn-rose">
                Composer ma liste
              </Link>
            ) : (
              <CartonView items={items} label="Mon carton" />
            )}
            <aside className="hidden flex-col gap-4 d:sticky d:top-6 d:flex">
              {rankCard}
              {nextCard}
              {deadlineCard}
              {ranking.length > 0 && (
                <section className="glass">
                  <div className="flex items-baseline justify-between px-3.5 pb-1.5 pt-3.5">
                    <h2 className="titre">Classement</h2>
                    <Link href="/classement" className="text-[13px] text-gris hover:text-os">
                      Tout voir ›
                    </Link>
                  </div>
                  {top.map((r) => (
                    <RankRow key={r.user_id} r={r} me={r.user_id === profile.id} />
                  ))}
                  {meOutside && (
                    <>
                      <p aria-hidden="true" className="ligne pb-1 text-center text-xs leading-none text-gris">
                        …
                      </p>
                      <RankRow r={meOutside} me />
                    </>
                  )}
                </section>
              )}
              {isAdmin && (
                <Link href="/admin/deces/nouveau" className="btn btn-acide">
                  + Ajouter un décès
                </Link>
              )}
            </aside>
          </div>
          {isAdmin && (
            <Link href="/admin/deces/nouveau" className="btn btn-acide d:hidden">
              + Ajouter un décès
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}

/** Accueil d'un joueur dont la liste n'est pas encore validée : sa liste, rien d'autre (ni classement, ni carton). */
async function NewPlayerHome() {
  const profile = await getCurrentProfile();
  const season = (await getListSeason())!;
  const summary = await getListSummary(season, profile.id);
  const cta = summary.startsWith("0 / 20") ? "Composer ma liste" : summary.includes("/ 20") ? "Continuer ma liste" : "Voir ma liste";
  return (
    <main className="d:px-12 d:pt-8">
      <div className="mx-auto flex w-full flex-col d:max-w-[620px] d:gap-6">
        <h1 className="titre-ecran min-h-[54px] items-end max-d:sr-only d:flex">Accueil</h1>
        <div className="flex flex-col gap-3 px-5 pt-3.5 d:gap-5 d:px-0 d:pt-0">
          <InstallCard />
          <Link href="/ma-liste" className="glass ligne-lien flex min-h-[70px] items-center gap-2.5 border-rose px-3.5 py-2 d:px-6">
            <span className="min-w-0 flex-1">
              <span className="block font-label text-[13px] uppercase tracking-[.06em] text-gris">Ma liste {season.year}</span>
              <span className="block text-[15px] font-bold">{summary}</span>
            </span>
            <span className="text-[13px] text-gris">›</span>
          </Link>
          <p className="px-1 text-sm leading-snug text-[#C9C3B6]">
            Le classement, les stats et les listes des autres joueurs s&apos;ouvriront quand un admin aura validé ta liste. Ta planche de bingo sera alors tirée au
            hasard.
          </p>
          <Link href="/ma-liste" className="btn btn-rose">
            {cta}
          </Link>
          <Link href="/regles" className="btn btn-contour">
            Règles du jeu
          </Link>
        </div>
      </div>
    </main>
  );
}
