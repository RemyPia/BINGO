import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { countryOptions } from "@/lib/countries";
import { getCategories, getFullList } from "@/lib/lists";
import { CreerForm } from "./creer-form";

export default async function CreerPage(props: PageProps<"/ma-liste/creer">) {
  const sp = await props.searchParams;
  const replace = typeof sp.remplacer === "string" ? sp.remplacer : "";
  const profile = await getCurrentProfile();
  const season = await getListSeason();
  if (!season) return null;
  const [categories, { candidates }] = await Promise.all([getCategories(), getFullList(season, profile.id)]);
  const insider = candidates.find((c) => c.isInsider && c.selectionId !== replace);
  return (
    <Page>
      <ScreenHeader title="Créer un candidat" back={replace ? `/ma-liste/ajouter?remplacer=${replace}` : "/ma-liste/ajouter"} backLabel="Ajouter un candidat" />
      <Body className="d:max-w-[560px]">
        <CreerForm categories={categories} countries={countryOptions()} replace={replace} insiderName={insider?.name} />
      </Body>
    </Page>
  );
}
