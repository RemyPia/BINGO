"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/(auth)/actions";
import { Avatar } from "./avatar";
import { Icon, type IconName } from "./icons";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: number;
  match?: string[];
}

/** Petit logo du menu : BING + tête de mort, « de la mort » en script rose. */
function LogoMenu() {
  return (
    <span className="relative block w-[196px] pb-3.5">
      <svg viewBox="0 0 350 66" width="196" height="37" role="img" aria-label="Bingo de la mort" className="block overflow-visible">
        <text x="0" y="65" textLength="270.6" lengthAdjust="spacing" fontFamily="'Tusker 9800', Anton, sans-serif" fontSize="68" fill="#ECE6D6">
          BING
        </text>
        <path
          transform="translate(271.3 0)"
          fillRule="evenodd"
          fill="#ECE6D6"
          d="M39 0C17 0 1 13 1 31c0 10 5 17 12 21v8c0 3.5 2.5 6 6 6h40c3.5 0 6-2.5 6-6v-8c7-4 12-11 12-21C77 13 61 0 39 0z M14 32a10 11 0 1 0 20 0a10 11 0 1 0-20 0z M44 32a10 11 0 1 0 20 0a10 11 0 1 0-20 0z M39 42l-5 8h10z M30.5 55h3v11h-3z M37.5 55h3v11h-3z M44.5 55h3v11h-3z"
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute -right-1 bottom-0 -rotate-[7deg] whitespace-nowrap font-script text-[26px] leading-none text-rose"
        style={{ textShadow: "2px 2px 0 #0E0D10, -1px -1px 0 #0E0D10" }}
      >
        de la mort
      </span>
    </span>
  );
}

/** Menu latéral fixe (desktop ≥ 960 px), à la place de la barre d'onglets et de l'écran Plus. */
export function SideNav({
  pseudo,
  avatarUrl,
  isAdmin,
  listValidated,
  unread,
  toValidate,
}: {
  pseudo: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  listValidated: boolean;
  unread: number;
  toValidate: number;
}) {
  const pathname = usePathname();
  const main: NavItem[] = [
    { href: "/accueil", label: "Accueil", icon: "accueil" },
    listValidated
      ? { href: "/hall-of-fame", label: "Hall of Fame", icon: "hof" }
      : { href: "/ma-liste", label: "Ma liste", icon: "liste" },
    { href: "/classement", label: "Classement", icon: "classement", match: ["/classement", "/joueur"] },
    { href: "/stats", label: "Stats", icon: "stats" },
  ];
  const jeu: NavItem[] = [
    { href: "/jokers", label: "Mes jokers", icon: "jokers" },
    { href: "/saisons", label: "Saisons et palmarès", icon: "saisons" },
    { href: "/regles", label: "Règles du jeu", icon: "regles" },
    { href: "/notifications", label: "Notifications", icon: "notifications", badge: unread },
  ];
  const admin: NavItem[] = [
    { href: "/admin/listes", label: "Valider les listes", icon: "valider", badge: toValidate },
    { href: "/admin/deces", label: "Décès", icon: "deces" },
    { href: "/admin/bareme", label: "Barème", icon: "bareme" },
    { href: "/admin/joueurs", label: "Saison et joueurs", icon: "joueurs" },
    { href: "/admin/personnalites", label: "Personnalités", icon: "personnalites" },
    { href: "/admin/journal", label: "Journal et export", icon: "journal" },
  ];
  const isActive = (it: NavItem) => (it.match ?? [it.href]).some((m) => pathname === m || pathname.startsWith(m + "/"));

  const item = (it: NavItem, adm = false) => (
    <Link key={it.href} href={it.href} className={`nv ${adm ? "nv-adm" : ""}`} aria-current={isActive(it) ? "page" : undefined}>
      <Icon name={it.icon} />
      {it.label}
      {!!it.badge && (
        <span
          className="pastille"
          style={adm ? { background: "#6CFF4F", color: "#0B1405" } : undefined}
          aria-label={adm ? `${it.badge} à valider` : `${it.badge} nouvelles`}
        >
          {it.badge}
        </span>
      )}
    </Link>
  );

  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-[rgba(120,140,220,.2)] bg-[rgba(4,6,18,.8)] d:block"
    >
      <div className="flex h-full flex-col gap-px overflow-y-auto px-3.5 pb-4 pt-[22px]">
        <Link href="/accueil" aria-label="Accueil" className="block px-2 pb-[18px] pt-0.5">
          <LogoMenu />
        </Link>
        {main.map((it) => item(it))}
        <span className="mx-3 mb-1 mt-3.5 font-label text-xs uppercase tracking-[.12em] text-[#6E7399]">Jeu</span>
        {jeu.map((it) => item(it))}
        {isAdmin && (
          <>
            <span className="mx-3 mb-1 mt-3.5 font-label text-xs uppercase tracking-[.12em] text-[#4FBF3A]">Administration</span>
            {admin.map((it) => item(it, true))}
          </>
        )}
        <div className="mt-auto flex flex-col gap-1.5 pt-3">
          <Link
            href="/compte"
            className="nv min-h-[54px] font-sans normal-case tracking-normal"
            aria-current={pathname.startsWith("/compte") ? "page" : undefined}
          >
            <Avatar pseudo={pseudo} url={avatarUrl} size={36} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-bold">{pseudo}</span>
              <span className="text-xs text-gris">Mon compte</span>
            </span>
          </Link>
          <form action={logout}>
            <button type="submit" className="nv min-h-9 w-full text-[13px] text-gris">
              <Icon name="deconnexion" size={18} />
              Se déconnecter
            </button>
          </form>
        </div>
      </div>
    </nav>
  );
}
