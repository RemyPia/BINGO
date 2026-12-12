import { Bareme } from "@/components/bareme";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getBaremeData } from "@/lib/bareme";
import { getCurrentSeason } from "@/lib/data";

export default async function ReglesPage() {
  const season = await getCurrentSeason();
  const data = season?.rule_set_id ? await getBaremeData(season.rule_set_id) : null;
  return (
    <Page>
      <ScreenHeader title="Règles du jeu" back="/plus" backLabel="Plus" />
      <Body>{data ? <Bareme data={data} editable={false} /> : <p className="glass p-4 text-sm">Pas encore de barème.</p>}</Body>
    </Page>
  );
}
