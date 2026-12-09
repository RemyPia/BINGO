"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS: Record<string, string> = {
  accueil: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  liste: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  hof: "M6 21V10a6 6 0 0 1 12 0v11zM3 21h18M12 11v5M9.5 13h5",
  classement: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6",
  stats: "M4 20V11M10 20V5M16 20v-6M21 20H3",
  plus: "M5 12h.01M12 12h.01M19 12h.01",
};

/** Barre d'onglets : « Ma liste » devient « Hall of Fame » une fois la liste validée. */
export function BottomNav({ listValidated }: { listValidated: boolean }) {
  const pathname = usePathname();
  const tabs = [
    { href: "/accueil", label: "Accueil", icon: "accueil" },
    listValidated
      ? { href: "/hall-of-fame", label: "Hall of Fame", icon: "hof" }
      : { href: "/ma-liste", label: "Ma liste", icon: "liste" },
    { href: "/classement", label: "Classement", icon: "classement" },
    { href: "/stats", label: "Stats", icon: "stats" },
    { href: "/plus", label: "Plus", icon: "plus" },
  ];
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed bottom-0 left-1/2 z-20 grid h-[72px] w-full max-w-[480px] -translate-x-1/2 grid-cols-5 border-t border-[rgba(120,140,220,.2)] bg-[rgba(5,7,20,.82)] pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      {tabs.map((t) => {
        const active = pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] ${active ? "font-bold text-rose" : "font-medium text-gris"}`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={t.icon === "plus" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={ICONS[t.icon]} />
            </svg>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
