import { Bareme } from "@/components/bareme";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { SeasonTabs } from "@/components/season-tabs";
import { getBaremeData } from "@/lib/bareme";
import { getCurrentSeason, getOpenSeasons, seasonFromParam } from "@/lib/data";

export default async function ReglesPage(props: PageProps<"/regles">) {
  const season = await seasonFromParam((await props.searchParams).saison, await getCurrentSeason());
  const data = season?.rule_set_id ? await getBaremeData(season.rule_set_id) : null;
  return (
    <Page>
      <ScreenHeader title="Règles du jeu" />
      <Body>
        {season && <SeasonTabs path="/regles" seasons={await getOpenSeasons()} year={season.year} />}
        {data ? <Bareme key={season?.id} data={data} /> : <p className="glass p-4 text-sm">Pas encore de barème.</p>}
      </Body>
    </Page>
  );
}
