import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ScreenHeader } from "@/components/screen-header";
import { logout } from "@/app/(auth)/actions";
import { getCurrentProfile } from "@/lib/data";
import { shortName } from "@/lib/names";

function Row({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="ligne flex min-h-12 items-center gap-2.5 px-3.5">
      <span className="flex-1 text-[15px] font-semibold">{children}</span>
      <span aria-hidden="true" className="text-lg text-gris">›</span>
    </Link>
  );
}

export default async function PlusPage() {
  const profile = await getCurrentProfile();
  return (
    <main>
      <ScreenHeader title="Plus" />
      <div className="flex flex-col gap-[18px] px-5">
        <div className="glass flex items-center gap-3.5 px-3.5 py-3">
          <Avatar pseudo={profile.pseudo} url={profile.avatar_path} size={48} />
          <span className="min-w-0 flex-1">
            <span className="block font-titre text-xl uppercase">{profile.pseudo}</span>
            <span className="text-xs text-gris">{shortName(profile.first_name, profile.last_name, "")}</span>
          </span>
        </div>
        <section className="flex flex-col gap-2">
          <h2 className="titre">Jeu</h2>
          <div className="glass">
            <Row href="/regles">Règles du jeu</Row>
          </div>
        </section>
        {profile.role === "admin" && (
          <section className="flex flex-col gap-2">
            <h2 className="titre text-acide">Administration</h2>
            <div className="glass border-acide">
              <Row href="/admin/listes">Valider les listes</Row>
              <Row href="/admin/bareme">Barème de la saison</Row>
              <Row href="/admin/import">Base de personnalités</Row>
              <Row href="/admin">Données de démo</Row>
            </div>
          </section>
        )}
        <form action={logout}>
          <button type="submit" className="btn btn-contour w-full">
            Se déconnecter
          </button>
        </form>
      </div>
    </main>
  );
}
