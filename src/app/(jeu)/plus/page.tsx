import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { Avatar } from "@/components/avatar";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

function Row({ href, children, badge, adm }: { href: string; children: React.ReactNode; badge?: string; adm?: boolean }) {
  return (
    <Link href={href} className="ligne ligne-lien flex min-h-12 items-center gap-2.5 px-3.5">
      <span className="flex-1 text-[15px] font-semibold">{children}</span>
      {badge && <span className={`tag text-xs text-[#0B0E26] ${adm ? "bg-acide" : "bg-rose"}`}>{badge}</span>}
      <span aria-hidden="true" className="text-lg text-gris">
        ›
      </span>
    </Link>
  );
}

export default async function PlusPage() {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  const supabase = await createClient();
  const isAdmin = profile.role === "admin";
  const [{ count: unread }, { count: toValidate }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", profile.id).is("read_at", null),
    isAdmin && season
      ? supabase.from("season_participants").select("user_id", { count: "exact", head: true }).eq("season_id", season.id).eq("list_status", "submitted")
      : Promise.resolve({ count: 0 }),
  ]);
  return (
    <Page>
      <ScreenHeader title="Plus" />
      <Body className="pt-1 d:max-w-[560px]">
        <Link href="/compte" className="glass ligne-lien flex items-center gap-3.5 px-3.5 py-3">
          <Avatar pseudo={profile.pseudo} url={profile.avatar_path} size={48} />
          <span className="min-w-0 flex-1">
            <span className="block font-titre text-xl uppercase tracking-[.02em]">{profile.pseudo}</span>
            <span className="text-xs text-gris">Mon profil, mot de passe, compte</span>
          </span>
          <span aria-hidden="true" className="text-lg text-gris">
            ›
          </span>
        </Link>
        <section className="flex flex-col gap-2">
          <h2 className="titre">Jeu</h2>
          <div className="glass">
            <Row href="/jokers">Mes jokers</Row>
            <Row href="/saisons">Saisons et palmarès</Row>
            <Row href="/regles">Règles du jeu</Row>
            <Row href="/notifications" badge={unread ? String(unread) : undefined}>
              Notifications
            </Row>
          </div>
        </section>
        {isAdmin && (
          <section className="flex flex-col gap-2">
            <h2 className="titre text-acide">Administration</h2>
            <div className="glass border-acide">
              <Row href="/admin/listes" badge={toValidate ? `${toValidate} à valider` : undefined} adm>
                Valider les listes
              </Row>
              <Row href="/admin/deces">Décès</Row>
              <Row href="/admin/bareme">Barème de la saison</Row>
              <Row href="/admin/joueurs">Saisons, joueurs et code d&apos;accès</Row>
              <Row href="/admin/personnalites">Personnalités et catégories</Row>
              <Row href="/admin/journal">Journal et export</Row>
              <Row href="/admin">Données de démo</Row>
            </div>
          </section>
        )}
        <form action={logout}>
          <button type="submit" className="btn btn-contour w-full">
            Se déconnecter
          </button>
        </form>
      </Body>
    </Page>
  );
}
