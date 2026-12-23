import { notFound, redirect } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { lireCadrage } from "@/lib/cadrage";
import { countryOptions } from "@/lib/countries";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { FicheForm } from "../fiche-form";

export default async function ModifierPersonnalitePage(props: PageProps<"/admin/personnalites/[id]">) {
  const { id } = await props.params;
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = await getListSeason();
  const supabase = await createClient();
  const [{ data: p }, { data: cats }] = await Promise.all([
    supabase
      .from("personalities")
      .select("id, display_name, birth_date, death_date, sex, category_id, description, photo_path, photo_focus_x, photo_focus_y, created_by, last_verified_at, photo_needs_review, personality_nationalities (country_code)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("categories").select("id, name").eq("is_active", true).order("sort_order"),
  ]);
  if (!p) notFound();
  const [{ data: author }, { count: lists }] = await Promise.all([
    p.created_by ? supabase.from("profiles").select("pseudo, first_name, last_name").eq("id", p.created_by).maybeSingle() : Promise.resolve({ data: null }),
    season ? supabase.from("selections").select("id", { count: "exact", head: true }).eq("season_id", season.id).eq("personality_id", id) : Promise.resolve({ count: 0 }),
  ]);
  const toCheck = (p.created_by && !p.last_verified_at) || p.photo_needs_review;
  const { src: photo, cadrage } = lireCadrage(p.photo_path ?? "");
  const banner = (
    <p className={`flex flex-wrap items-center gap-3 border px-[18px] py-3 text-sm ${toCheck ? "border-jaune" : "border-[rgba(120,140,220,.25)]"}`}>
      {toCheck && <span className="tag bg-jaune text-[#1a1405]">À vérifier</span>}
      <span className="text-[#C9C3B6]">
        {author ? (
          <>
            Créé par <b className="text-os">{shortName(author.first_name, author.last_name, author.pseudo)}</b> ·{" "}
          </>
        ) : null}
        présent dans {lists ?? 0} liste{(lists ?? 0) > 1 ? "s" : ""}
      </span>
    </p>
  );
  return (
    <Page>
      <ScreenHeader title="Modifier une personnalité" back="/admin/personnalites" backLabel="Personnalités" />
      <Body>
        <FicheForm
          banner={banner}
          categories={cats ?? []}
          countries={countryOptions()}
          data={{
            id: p.id,
            name: p.display_name,
            birthDate: p.birth_date,
            deathDate: p.death_date ?? "",
            sex: p.sex ?? "",
            countries: ((p.personality_nationalities ?? []) as { country_code: string }[]).map((n) => n.country_code),
            categoryId: p.category_id ?? "",
            description: p.description ?? "",
            photo,
            focusX: cadrage?.x ?? p.photo_focus_x ?? 0.5,
            focusY: cadrage?.y ?? p.photo_focus_y ?? 0.2,
            zoom: cadrage?.zoom ?? 1,
          }}
        />
      </Body>
    </Page>
  );
}
