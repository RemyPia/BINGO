import Link from "next/link";
import { LogoMenu, MenuAccount, MenuFooter, MenuLinks, type MenuProps } from "./menu";

/** Menu latéral fixe (desktop ≥ 960 px). En mobile, les mêmes entrées s'ouvrent depuis l'onglet Menu en bas à droite (BottomBar). */
export function SideNav(props: MenuProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-[rgba(120,140,220,.2)] bg-[rgba(4,6,18,.8)] d:block"
    >
      <div className="flex h-full flex-col gap-px overflow-y-auto px-3.5 pb-3 pt-[22px]">
        <Link href="/accueil" aria-label="Accueil" className="block px-2 pb-[18px] pt-0.5">
          <LogoMenu />
        </Link>
        <MenuAccount pseudo={props.pseudo} avatarUrl={props.avatarUrl} subtitle={props.subtitle} unread={props.unread} />
        <MenuLinks {...props} />
        <div className="mt-auto pt-4">
          <MenuFooter />
        </div>
      </div>
    </nav>
  );
}
