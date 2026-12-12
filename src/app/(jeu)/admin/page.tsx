import Link from "next/link";
import { redirect } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { DemoButtons } from "./demo-buttons";

function Row({ href, children, badge }: { href: string; children: React.ReactNode; badge?: number }) {
  return (
    <Link href={href} className="ligne flex min-h-12 items-center gap-2.5 px-3.5">
      <span className="flex-1 text-[15px] font-semibold">{children}</span>
      {badge ? <span className="tag bg-jaune text-[#1a1405]">{badge}</span> : null}
      <span aria-hidden="true" className="text-lg text-gris">›</span>
    </Link>
  );
}

export default async function AdminPage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = await getCurrentSeason();
  const supabase = await createClient();
  const [{ count: toValidate }, { count: people }] = await Promise.all([
    season
      ? supabase.from("season_participants").select("user_id", { count: "exact", head: true }).eq("season_id", season.id).eq("list_status", "submitted")
      : Promise.resolve({ count: 0 }),
    supabase.from("personalities").select("id", { count: "exact", head: true }),
  ]);
  return (
    <Page>
      <ScreenHeader title="Données de démo" back="/plus" backLabel="Plus" />
      <Body className="d:max-w-[560px]">
        <div className="glass border-acide">
          <Row href="/admin/listes" badge={toValidate ?? 0}>
            Valider les listes
          </Row>
          <Row href="/admin/bareme">Barème de la saison</Row>
          <Row href="/admin/import">Import Wikidata ({people ?? 0} personnalités)</Row>
        </div>
        <section className="flex flex-col gap-2">
          <h2 className="titre text-jaune">Démo</h2>
          <DemoButtons />
        </section>
      </Body>
    </Page>
  );
}
