import Link from "next/link";
import { redirect } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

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
  const supabase = await createClient();
  const { count: people } = await supabase.from("personalities").select("id", { count: "exact", head: true });
  return (
    <Page>
      <ScreenHeader title="Autres outils" />
      <Body className="d:max-w-[560px]">
        <div className="glass border-acide">
          <Row href="/admin/anonyme">Anonyme mais pourtant</Row>
          <Row href="/admin/import">Base de personnalités ({(people ?? 0).toLocaleString("fr-FR")})</Row>
        </div>
      </Body>
    </Page>
  );
}
