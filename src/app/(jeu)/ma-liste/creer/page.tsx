import { ScreenHeader } from "@/components/screen-header";
import { getCategories } from "@/lib/lists";
import { CreerForm } from "./creer-form";

export default async function CreerPage(props: PageProps<"/ma-liste/creer">) {
  const sp = await props.searchParams;
  const replace = typeof sp.remplacer === "string" ? sp.remplacer : "";
  const categories = await getCategories();
  return (
    <main>
      <ScreenHeader title="Créer un candidat" back={replace ? `/ma-liste/ajouter?remplacer=${replace}` : "/ma-liste/ajouter"} />
      <div className="px-5">
        <CreerForm categories={categories} replace={replace} />
      </div>
    </main>
  );
}
