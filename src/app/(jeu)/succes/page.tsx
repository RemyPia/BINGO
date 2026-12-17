import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { SeasonTabs } from "@/components/season-tabs";
import { SuccesCard } from "@/components/succes";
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
        {SUCCES.map((g) => (
          <section key={g.titre} className="flex flex-col gap-2 d:gap-3">
            <h2 className="titre">{g.titre}</h2>
            <ul className="grid gap-2 d:grid-cols-3 d:gap-3">
              {g.succes.map((s) => (
                <SuccesCard key={s.code} s={s} date={unlocked.get(s.code)} />
              ))}
            </ul>
          </section>
        ))}
      </Body>
    </Page>
  );
}
