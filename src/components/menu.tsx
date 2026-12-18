"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/(auth)/actions";
import { JOURNAL_VISIBLE, SAISONS_VISIBLES } from "@/lib/options";
import { Avatar } from "./avatar";
import { Icon, type IconName } from "./icons";
import { InstallMenuItem } from "./install-app";

export interface MenuProps {
  pseudo: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  listValidated: boolean;
  /** Année de la saison à venir, quand les joueurs préparent déjà leur prochaine liste. */
  nextYear: number | null;
  unread: number;
  toValidate: number;
  /** Phase de retours : lien vers « Données de démo » pour les admins. */
  demo: boolean;
}

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: number;
  /** Chemins qui allument aussi l'entrée. */
  match?: string[];
  /** Actif seulement sur ce chemin exact. */
  exact?: boolean;
}

const AJOUTER_DECES = "/admin/deces/nouveau";

/** Petit logo du menu : BING + tête de mort, « de la mort » en script rose. */
export function LogoMenu({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`relative block ${compact ? "w-[150px] pb-[13px]" : "w-[196px] pb-3.5"}`}>
      <svg viewBox="0 0 350 66" role="img" aria-label="Bingo de la mort" className="block h-auto w-full overflow-visible">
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
        className={`absolute bottom-0 -rotate-[7deg] whitespace-nowrap font-script leading-none text-rose ${compact ? "-right-2 text-[19px]" : "-right-1 text-[26px]"}`}
        style={{ textShadow: "2px 2px 0 #0E0D10, -1px -1px 0 #0E0D10" }}
      >
        de la mort
      </span>
    </span>
  );
}

/** Entrées du menu, communes au menu latéral (desktop) et au panneau ☰ (mobile). */
export function MenuLinks({ isAdmin, listValidated, nextYear, unread, toValidate, demo, onNavigate }: MenuProps & { onNavigate?: () => void }) {
  const pathname = usePathname();
  // Nouveau joueur : tant que sa liste n'est pas validée, ni classement, ni stats, ni listes des autres
  const seesGame = listValidated || isAdmin;
  const main: NavItem[] = [{ href: "/accueil", label: "Accueil", icon: "accueil" }];
  if (nextYear) main.push({ href: "/ma-liste", label: `Ma liste ${nextYear}`, icon: "liste" });
  if (seesGame && (listValidated || nextYear)) main.push({ href: "/hall-of-fame", label: "Hall of Fame", icon: "hof" });
  else if (!nextYear) main.push({ href: "/ma-liste", label: "Ma liste", icon: "liste" });
  if (seesGame) {
    main.push({ href: "/classement", label: "Classement", icon: "classement", match: ["/classement", "/joueur"] });
    main.push({ href: "/stats", label: "Stats", icon: "stats" });
  }
  const jeu: NavItem[] = [
    { href: "/jokers", label: "Mes jokers", icon: "jokers" },
    { href: "/succes", label: "Succès", icon: "succes" },
    ...(SAISONS_VISIBLES ? [{ href: "/saisons", label: "Saisons et palmarès", icon: "saisons" } satisfies NavItem] : []),
    { href: "/regles", label: "Règles du jeu", icon: "regles" },
    { href: "/notifications", label: "Notifications", icon: "notifications", badge: unread },
  ];
  const admin: NavItem[] = [
    { href: AJOUTER_DECES, label: "Ajouter un décès", icon: "ajouter" },
    { href: "/admin/listes", label: "Valider les listes", icon: "valider", badge: toValidate },
    { href: "/admin/deces", label: "Décès", icon: "deces" },
    { href: "/admin/joueurs", label: "Saison et joueurs", icon: "joueurs" },
    { href: "/admin/personnalites", label: "Personnalités", icon: "personnalites" },
    ...(JOURNAL_VISIBLE ? [{ href: "/admin/journal", label: "Journal et export", icon: "journal" } satisfies NavItem] : []),
  ];
  if (demo) admin.push({ href: "/admin", label: "Données de démo", icon: "demo", match: ["/admin/import"], exact: true });

  const isActive = (it: NavItem) => {
    // « Ajouter un décès » a sa propre entrée : elle n'allume pas « Décès »
    if (pathname === AJOUTER_DECES) return it.href === AJOUTER_DECES;
    if (it.exact) return pathname === it.href || (it.match ?? []).includes(pathname);
    return (it.match ?? [it.href]).some((m) => pathname === m || pathname.startsWith(m + "/"));
  };

  const item = (it: NavItem, adm = false) => (
    <Link key={it.href} href={it.href} onClick={onNavigate} className={`nv ${adm ? "nv-adm" : ""}`} aria-current={isActive(it) ? "page" : undefined}>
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
    <>
      {main.map((it) => item(it))}
      <span className="mx-3 mb-1 mt-2.5 font-label text-xs uppercase tracking-[.12em] text-[#8B90B8] d:mt-3.5">Jeu</span>
      {jeu.map((it) => item(it))}
      <InstallMenuItem onNavigate={onNavigate} />
      {isAdmin && (
        <>
          <span className="mx-3 mb-1 mt-2.5 font-label text-xs uppercase tracking-[.12em] text-[#4FBF3A] d:mt-3.5">Administration</span>
          {admin.map((it) => item(it, true))}
        </>
      )}
    </>
  );
}

/** Carte profil (→ Mon compte) et déconnexion, en bas du menu. `compact` : sur une seule ligne (mobile). */
export function MenuAccount({ pseudo, avatarUrl, compact = false, onNavigate }: Pick<MenuProps, "pseudo" | "avatarUrl"> & { compact?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      <Link
        href="/compte"
        onClick={onNavigate}
        className="nv min-h-[54px] min-w-0 flex-1 font-sans normal-case tracking-normal"
        aria-current={pathname.startsWith("/compte") ? "page" : undefined}
      >
        <Avatar pseudo={pseudo} url={avatarUrl} size={36} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-bold">{pseudo}</span>
          <span className={`text-xs ${pathname.startsWith("/compte") ? "" : "text-gris"}`}>Mon compte</span>
        </span>
      </Link>
      <form action={logout}>
        {compact ? (
          <button type="submit" aria-label="Se déconnecter" className="nv w-12 justify-center px-0 text-gris">
            <Icon name="deconnexion" />
          </button>
        ) : (
          <button type="submit" className="nv min-h-9 w-full text-[13px] text-gris">
            <Icon name="deconnexion" size={18} />
            Se déconnecter
          </button>
        )}
      </form>
    </>
  );
}
