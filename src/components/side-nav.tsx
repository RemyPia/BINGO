import Link from "next/link";
import { LogoMenu, MenuAccount, MenuLinks, type MenuProps } from "./menu";

/** Menu latéral fixe (desktop ≥ 960 px). En mobile, les mêmes entrées s'ouvrent depuis la barre du haut (TopBar). */
export function SideNav(props: MenuProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-[rgba(120,140,220,.2)] bg-[rgba(4,6,18,.8)] d:block"
    >
      <div className="flex h-full flex-col gap-px overflow-y-auto px-3.5 pb-4 pt-[22px]">
        <Link href="/accueil" aria-label="Accueil" className="block px-2 pb-[18px] pt-0.5">
          <LogoMenu />
        </Link>
        <MenuLinks {...props} />
        <div className="mt-auto flex flex-col gap-1.5 pt-3">
          <MenuAccount pseudo={props.pseudo} avatarUrl={props.avatarUrl} />
        </div>
      </div>
    </nav>
  );
}
