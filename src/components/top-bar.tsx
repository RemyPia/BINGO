import Link from "next/link";
import { LogoMenu } from "./menu";

/** Barre du haut (mobile) : le logo seul, centré. Le menu ☰ est en bas à droite, dans la barre d'onglets (BottomBar). */
export function TopBar() {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-center border-b border-[rgba(120,140,220,.2)] bg-[rgba(4,6,18,.88)] px-5 backdrop-blur d:hidden">
      <Link href="/accueil" aria-label="Accueil">
        <LogoMenu compact />
      </Link>
    </header>
  );
}
