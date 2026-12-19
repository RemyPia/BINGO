"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";
import { LogoMenu, MenuAccount, MenuFooter, MenuLinks, type MenuProps } from "./menu";

interface Tab {
  href: string;
  label: string;
  icon: IconName;
  match?: string[];
  locked?: boolean;
}

const BurgerIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
    <path d="M3 6h18M3 12h18M3 18h18" />
  </svg>
);
const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true">
    <path d="M5 5l14 14M19 5L5 19" />
  </svg>
);

const CELL = "flex h-full flex-col items-center justify-center gap-1";
const LABEL = "font-label text-[11px] uppercase tracking-[.08em]";

/**
 * Barre d'onglets du bas (mobile) : Accueil, Classement, Succès, et le menu ☰ en bas à droite.
 * Le menu s'ouvre en panneau par la gauche (<dialog> modal : Échap, focus et blocage de la page gérés par le navigateur).
 * Le panneau s'arrête à 75 % de la largeur : la case du bas à droite reste libre et devient ✕ Fermer (✕ dans un rond rose).
 * Les notifications sont dans le menu (cloche de la carte profil) ; leur pastille s'affiche sur l'onglet Menu.
 * Nouveau joueur : Classement et Succès grisés avec un cadenas jusqu'à la validation de sa liste.
 */
export function BottomBar(props: MenuProps) {
  const { seesGame, listValidated, isAdmin, unread } = props;
  const pathname = usePathname();
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => ref.current?.close();

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    // Passage en desktop (rotation, fenêtre agrandie) : le menu latéral prend le relais
    const desktop = window.matchMedia("(min-width: 60rem)");
    const onChange = () => desktop.matches && ref.current?.close();
    desktop.addEventListener("change", onChange);
    return () => {
      document.body.style.overflow = overflow;
      desktop.removeEventListener("change", onChange);
    };
  }, [open]);

  const tabs: Tab[] = [
    { href: "/accueil", label: "Accueil", icon: "accueil" },
    { href: "/classement", label: "Classement", icon: "classement", match: ["/classement", "/joueur"], locked: !seesGame },
    { href: "/succes", label: "Succès", icon: "succes", locked: !listValidated && !isAdmin },
  ];
  const isActive = (t: Tab) => (t.match ?? [t.href]).some((m) => pathname === m || pathname.startsWith(m + "/"));

  return (
    <>
      <nav
        aria-label="Raccourcis"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[rgba(120,140,220,.2)] bg-[rgba(4,6,18,.92)] pb-[env(safe-area-inset-bottom)] backdrop-blur d:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-[480px] grid-cols-4">
          {tabs.map((t) => {
            const body = (
              <>
                <Icon name={t.locked ? "cadenas" : t.icon} size={24} />
                <span className={LABEL}>{t.label}</span>
              </>
            );
            if (t.locked) {
              return (
                <li key={t.href}>
                  <span aria-disabled="true" aria-label={`${t.label}, s'ouvre quand ta liste est validée`} className={`${CELL} text-[#5d6188]`}>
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
                  className={`${CELL} ${active ? "text-rose shadow-[inset_0_2px_0_var(--color-rose)]" : "text-[#c9c3b6] hover:text-os"}`}
                >
                  {body}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-label={unread ? `Ouvrir le menu, ${unread} nouvelles notifications` : "Ouvrir le menu"}
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => {
                ref.current?.showModal();
                closeRef.current?.focus();
                setOpen(true);
              }}
              className={`${CELL} w-full cursor-pointer text-[#c9c3b6] hover:text-os ${open ? "opacity-0" : ""}`}
            >
              <span className="relative">
                <BurgerIcon />
                {unread > 0 && (
                  <span aria-hidden="true" className="pastille absolute -right-3 -top-1.5 h-[17px] min-w-[17px] px-1 text-[10px]">
                    {unread}
                  </span>
                )}
              </span>
              <span className={LABEL}>Menu</span>
            </button>
          </li>
        </ul>
      </nav>

      <dialog
        ref={ref}
        aria-label="Menu"
        onClose={() => setOpen(false)}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent text-os backdrop:bg-[rgba(3,4,14,.72)] d:hidden"
      >
        <div className="relative mx-auto h-full w-full max-w-[480px]">
          <button type="button" aria-label="Fermer le menu" tabIndex={-1} onClick={close} className="fixed inset-0 cursor-pointer" />
          <div className="anim-menu absolute inset-y-0 left-0 flex w-[308px] max-w-[75%] flex-col border-r border-[rgba(120,140,220,.35)] bg-[#070A1E] shadow-[24px_0_60px_rgba(0,0,0,.55)]">
            <div className="flex h-16 shrink-0 items-center pl-5">
              <Link href="/accueil" aria-label="Accueil" onClick={close}>
                <LogoMenu compact />
              </Link>
            </div>
            <nav aria-label="Navigation principale" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-2 pt-1">
              <MenuAccount pseudo={props.pseudo} avatarUrl={props.avatarUrl} subtitle={props.subtitle} unread={unread} onNavigate={close} />
              <MenuLinks {...props} onNavigate={close} />
            </nav>
            <div className="shrink-0 px-3 pb-[calc(4px+env(safe-area-inset-bottom))]">
              <MenuFooter onNavigate={close} />
            </div>
          </div>
          {/* Même case que l'onglet Menu : ☰ devient ✕ sous le doigt */}
          <button
            ref={closeRef}
            type="button"
            aria-label="Fermer le menu"
            onClick={close}
            className={`${CELL} absolute bottom-[env(safe-area-inset-bottom)] right-0 h-16 w-1/4 cursor-pointer text-rose`}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose text-[#070A1E] shadow-[0_0_0_4px_rgba(255,63,164,.22),0_4px_14px_rgba(255,63,164,.45)]">
              <CloseIcon />
            </span>
            <span className={LABEL}>Fermer</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
