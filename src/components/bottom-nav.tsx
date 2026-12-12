"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

/** Barre d'onglets (mobile) : « Ma liste » devient « Hall of Fame » une fois la liste validée. */
export function BottomNav({ listValidated }: { listValidated: boolean }) {
  const pathname = usePathname();
  const tabs: { href: string; label: string; icon: IconName; match?: string[] }[] = [
    { href: "/accueil", label: "Accueil", icon: "accueil" },
    listValidated
      ? { href: "/hall-of-fame", label: "Hall of Fame", icon: "hof" }
      : { href: "/ma-liste", label: "Ma liste", icon: "liste" },
    { href: "/classement", label: "Classement", icon: "classement", match: ["/classement", "/joueur"] },
    { href: "/stats", label: "Stats", icon: "stats" },
    { href: "/plus", label: "Plus", icon: "plus" },
  ];
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed bottom-0 left-1/2 z-20 grid h-[72px] w-full max-w-[480px] -translate-x-1/2 grid-cols-5 border-t border-[rgba(120,140,220,.2)] bg-[rgba(5,7,20,.82)] pb-[env(safe-area-inset-bottom)] backdrop-blur d:hidden"
    >
      {tabs.map((t) => {
        const active = (t.match ?? [t.href]).some((m) => pathname.startsWith(m));
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] ${active ? "font-bold text-rose" : "font-medium text-gris"}`}
          >
            <Icon name={t.icon} size={22} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
