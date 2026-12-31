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
  /** Sous le pseudo : « 12e · 34 pts », ou l'avancement de la liste. */
  subtitle: string | null;
  isAdmin: boolean;
  listValidated: boolean;
  /** Classement, stats et Hall of Fame ouverts (liste validée, ou admin). */
  seesGame: boolean;
  /** « 14/20 » tant que la liste en préparation n'est pas complète. */
  listProgress: string | null;
  /** Année de la saison à venir, quand les joueurs préparent déjà leur prochaine liste. */
  nextYear: number | null;
  unread: number;
  toValidate: number;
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
  /** Entrée mise en avant, en or. */
  gold?: boolean;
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

const Section = ({ children, admin = false }: { children: string; admin?: boolean }) => (
  <span className={`mx-3 mb-1 mt-4 font-label text-xs uppercase tracking-[.12em] ${admin ? "text-[#4FBF3A]" : "text-[#8B90B8]"}`}>{children}</span>
);

/**
 * Entrées du menu, communes au menu latéral (desktop) et au panneau ☰ (mobile), en trois rubriques :
 * Ma partie (ce qui est à moi), La ligue (ce qui concerne tout le monde), Aide. Le carton est sur l'accueil.
 */
export function MenuLinks({ isAdmin, listValidated, seesGame, listProgress, nextYear, toValidate, onNavigate }: MenuProps & { onNavigate?: () => void }) {
  const pathname = usePathname();
  const partie: NavItem[] = [{ href: "/accueil", label: "Accueil", icon: "accueil" }];
  // Ma liste : tant qu'elle n'est pas validée, ou celle de la saison à venir
  if (nextYear || !listValidated) partie.push({ href: "/ma-liste", label: nextYear ? `Ma liste ${nextYear}` : "Ma liste", icon: "liste" });
  if (listValidated) {
    partie.push({ href: "/jokers", label: "Mes jokers", icon: "jokers" });
    partie.push({ href: "/succes", label: "Succès", icon: "succes" });
  }
  const ligue: NavItem[] = [
    { href: "/classement", label: "Classement", icon: "classement", match: ["/classement", "/joueur"] },
    { href: "/stats", label: "Stats", icon: "stats" },
    { href: "/bernadette", label: "Bernadette", icon: "montre" },
    ...(seesGame ? [{ href: "/hall-of-fame", label: "Hall of Fame", icon: "hof" } satisfies NavItem] : []),
    ...(SAISONS_VISIBLES ? [{ href: "/saisons", label: "Saisons et palmarès", icon: "saisons" } satisfies NavItem] : []),
  ];
  const admin: NavItem[] = [
    { href: AJOUTER_DECES, label: "Ajouter un décès", icon: "ajouter", gold: true },
    { href: "/admin/deces", label: "Cimetière", icon: "deces" },
    { href: "/admin/notifications", label: "Envoyer une notif", icon: "notifications" },
    { href: "/admin/personnalites", label: "Personnalités", icon: "personnalites" },
    { href: "/admin/joueurs", label: "Saison et joueurs", icon: "joueurs" },
    { href: "/admin/listes", label: "Valider les listes", icon: "valider", badge: toValidate },
    ...(JOURNAL_VISIBLE ? [{ href: "/admin/journal", label: "Journal et export", icon: "journal" } satisfies NavItem] : []),
    { href: "/admin", label: "Autres outils", icon: "outils", match: ["/admin/import", "/admin/anonyme"], exact: true },
  ];

  const isActive = (it: NavItem) => {
    // « Ajouter un décès » a sa propre entrée : elle n'allume pas « Cimetière »
    if (pathname === AJOUTER_DECES) return it.href === AJOUTER_DECES;
    if (it.exact) return pathname === it.href || (it.match ?? []).includes(pathname);
    return (it.match ?? [it.href]).some((m) => pathname === m || pathname.startsWith(m + "/"));
  };

  const item = (it: NavItem, adm = false) => (
    <Link key={it.href} href={it.href} onClick={onNavigate} className={`nv ${adm ? "nv-adm" : ""} ${it.gold ? "nv-or" : ""}`} aria-current={isActive(it) ? "page" : undefined}>
      <Icon name={it.icon} />
      {it.label}
      {it.href === "/ma-liste" && listProgress && (
        <span className="pastille pastille-contour" aria-label={`${listProgress} candidats`}>
          {listProgress}
        </span>
      )}
      {!!it.badge && (
        <span className="pastille" style={adm ? { background: "#6CFF4F", color: "#0B1405" } : undefined} aria-label={`${it.badge} à valider`}>
          {it.badge}
        </span>
      )}
    </Link>
  );
  // Nouveau joueur : la ligue se devine, grisée, jusqu'à la validation de sa liste
  const locked = (it: NavItem) => (
    <span key={it.href} className="nv nv-lock" aria-disabled="true">
      <Icon name={it.icon} />
      {it.label}
      <span className="ml-auto" aria-label="Verrouillé">
        <Icon name="cadenas" size={15} />
      </span>
    </span>
  );

  return (
    <>
      <Section>Ma partie</Section>
      {partie.map((it) => item(it))}
      <Section>La ligue</Section>
      {seesGame ? (
        ligue.map((it) => item(it))
      ) : (
        <>
          {ligue.slice(0, 2).map(locked)}
          <p className="px-3 pt-1 text-xs leading-snug text-[#8B90B8]">S&apos;ouvre quand ta liste est validée</p>
        </>
      )}
      <Section>Aide</Section>
      {item({ href: "/regles", label: "Règles du jeu", icon: "regles" })}
      {isAdmin && (
        <>
          <Section admin>Administration</Section>
          {admin.map((it) => item(it, true))}
        </>
      )}
    </>
  );
}

/** Carte profil en haut du menu (→ Mon compte), avec la cloche des notifications. */
export function MenuAccount({ pseudo, avatarUrl, subtitle, unread, onNavigate }: Pick<MenuProps, "pseudo" | "avatarUrl" | "subtitle" | "unread"> & { onNavigate?: () => void }) {
  const pathname = usePathname();
  const onAccount = pathname.startsWith("/compte");
  const onNotifs = pathname.startsWith("/notifications");
  return (
    <div className={`flex items-stretch bg-[rgba(120,140,220,.1)] ${onAccount ? "shadow-[inset_3px_0_0_var(--color-rose)]" : ""}`}>
      <Link href="/compte" onClick={onNavigate} aria-current={onAccount ? "page" : undefined} className="flex min-h-[58px] min-w-0 flex-1 items-center gap-2.5 px-3 hover:bg-[rgba(120,140,220,.1)]">
        <Avatar pseudo={pseudo} url={avatarUrl} size={36} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-bold">{pseudo}</span>
          <span className="truncate text-xs text-gris">{subtitle ?? "Mon compte"}</span>
        </span>
      </Link>
      <Link
        href="/notifications"
        onClick={onNavigate}
        aria-current={onNotifs ? "page" : undefined}
        aria-label={unread ? `Notifications, ${unread} nouvelles` : "Notifications"}
        className={`relative flex w-12 shrink-0 items-center justify-center hover:bg-[rgba(120,140,220,.1)] ${onNotifs ? "text-rose" : "text-os"}`}
      >
        <Icon name="notifications" size={22} />
        {unread > 0 && (
          <span aria-hidden="true" className="pastille absolute right-1.5 top-2.5 h-[17px] min-w-[17px] px-1 text-[10px]">
            {unread}
          </span>
        )}
      </Link>
    </div>
  );
}

/** Bas du menu : les outils, en petit. */
export function MenuFooter({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex items-center gap-1 border-t border-[rgba(120,140,220,.2)] pt-2">
      <InstallMenuItem onNavigate={onNavigate} />
      <form action={logout} className="ml-auto">
        <button type="submit" className="nv-outil">
          <Icon name="deconnexion" size={16} />
          Déconnexion
        </button>
      </form>
    </div>
  );
}
