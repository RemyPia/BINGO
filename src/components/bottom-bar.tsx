"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import type { MenuProps } from "./menu";

interface Tab {
  href: string;
  label: string;
  icon: IconName;
  match?: string[];
  locked?: boolean;
  badge?: number;
}

/**
 * Barre d'onglets du bas (mobile) : les quatre écrans qu'on ouvre le plus. Le menu ☰ du haut garde tout le reste.
 * Nouveau joueur : Classement et Succès grisés avec un cadenas jusqu'à la validation de sa liste.
 */
export function BottomBar({ seesGame, listValidated, isAdmin, unread }: Pick<MenuProps, "seesGame" | "listValidated" | "isAdmin" | "unread">) {
  const pathname = usePathname();
  const tabs: Tab[] = [
    { href: "/accueil", label: "Accueil", icon: "accueil" },
    { href: "/classement", label: "Classement", icon: "classement", match: ["/classement", "/joueur"], locked: !seesGame },
    { href: "/succes", label: "Succès", icon: "succes", locked: !listValidated && !isAdmin },
    { href: "/notifications", label: "Notifs", icon: "notifications", badge: unread },
  ];
  const isActive = (t: Tab) => (t.match ?? [t.href]).some((m) => pathname === m || pathname.startsWith(m + "/"));

  return (
    <nav
      aria-label="Raccourcis"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[rgba(120,140,220,.2)] bg-[rgba(4,6,18,.92)] pb-[env(safe-area-inset-bottom)] backdrop-blur d:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-[480px] grid-cols-4">
        {tabs.map((t) => {
          const body = (
            <>
              <span className="relative">
                <Icon name={t.locked ? "cadenas" : t.icon} size={24} />
                {!!t.badge && !t.locked && (
                  <span aria-hidden="true" className="pastille absolute -right-3 -top-1.5 h-[17px] min-w-[17px] px-1 text-[10px]">
                    {t.badge}
                  </span>
                )}
              </span>
              <span className="font-label text-[11px] uppercase tracking-[.08em]">{t.label}</span>
            </>
          );
          const cls = "flex h-full flex-col items-center justify-center gap-1";
          if (t.locked) {
            return (
              <li key={t.href}>
                <span aria-disabled="true" aria-label={`${t.label}, s'ouvre quand ta liste est validée`} className={`${cls} text-[#5d6188]`}>
                  {body}
                </span>
              </li>
            );
          }
          const active = isActive(t);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                aria-label={t.badge ? `${t.label}, ${t.badge} nouvelles` : undefined}
                className={`${cls} ${active ? "text-rose shadow-[inset_0_2px_0_var(--color-rose)]" : "text-[#c9c3b6] hover:text-os"}`}
              >
                {body}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
