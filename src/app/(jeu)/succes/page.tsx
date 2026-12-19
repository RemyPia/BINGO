import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { SeasonTabs } from "@/components/season-tabs";
import { SuccesGrid } from "@/components/succes-grid";
import { getCurrentProfile, getCurrentSeason, getOpenSeasons, seasonFromParam } from "@/lib/data";
import { getAchievements } from "@/lib/game";
import { SUCCES, TOUS_LES_SUCCES } from "@/lib/succes";

export default async function SuccesPage(props: PageProps<"/succes">) {
  const profile = await getCurrentProfile();
  const season = await seasonFromParam((await props.searchParams).saison, await getCurrentSeason());
  if (!season) {
    return (
      <Page>
        <ScreenHeader title="Succès" />
        <Body>
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        </Body>
      </Page>
    );
  }
  const unlocked = await getAchievements(season.id, profile.id);
  const total = TOUS_LES_SUCCES.length;
  const done = TOUS_LES_SUCCES.filter((s) => unlocked.has(s.code)).length;

  return (
    <Page>
      <ScreenHeader
        title="Succès"
        right={
          <span className="font-titre text-xl leading-none d:text-[30px]" aria-label={`${done} succès débloqués sur ${total}`}>
            {done} <span className="text-gris">/ {total}</span>
          </span>
        }
      />
      <Body className="gap-5 pt-2 d:gap-8 d:pt-0">
        <SeasonTabs path="/succes" seasons={await getOpenSeasons()} year={season.year} />
        {/* Desktop : sections sur 2 colonnes, pour garder des carrés à taille raisonnable (3 par ligne) */}
        <div className="flex flex-col gap-5 d:block d:columns-2 d:gap-8">
          {SUCCES.map((g) => (
            <section key={g.titre} className="flex break-inside-avoid flex-col gap-2 d:mb-8 d:gap-3">
              <h2 className="titre">{g.titre}</h2>
              <SuccesGrid items={g.succes.map((s) => ({ s, date: unlocked.get(s.code) }))} />
            </section>
          ))}
        </div>
      </Body>
    </Page>
  );
}
