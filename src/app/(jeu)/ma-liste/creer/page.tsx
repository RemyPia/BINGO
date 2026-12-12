import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCategories } from "@/lib/lists";
import { CreerForm } from "./creer-form";

export default async function CreerPage(props: PageProps<"/ma-liste/creer">) {
  const sp = await props.searchParams;
  const replace = typeof sp.remplacer === "string" ? sp.remplacer : "";
  const categories = await getCategories();
  return (
    <Page>
      <ScreenHeader title="Créer un candidat" back={replace ? `/ma-liste/ajouter?remplacer=${replace}` : "/ma-liste/ajouter"} backLabel="Ajouter un candidat" />
      <Body className="d:max-w-[560px]">
        <CreerForm categories={categories} replace={replace} />
      </Body>
    </Page>
  );
}
