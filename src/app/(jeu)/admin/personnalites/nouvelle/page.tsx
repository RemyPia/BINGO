import { redirect } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { countryOptions } from "@/lib/countries";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { FicheForm } from "../fiche-form";

export default async function NouvellePersonnalitePage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const supabase = await createClient();
  const { data: cats } = await supabase.from("categories").select("id, name").eq("is_active", true).order("sort_order");
  return (
    <Page>
      <ScreenHeader title="Créer une personnalité" back="/admin/personnalites" backLabel="Personnalités" />
      <Body>
        <FicheForm categories={cats ?? []} countries={countryOptions()} data={{ id: null, name: "", birthDate: "", deathDate: "", sex: "", countries: [], categoryId: "", description: "", photo: "", focusX: 0.5, focusY: 0.2 }} />
      </Body>
    </Page>
  );
}
