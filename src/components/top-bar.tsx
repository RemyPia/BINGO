"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogoMenu, MenuAccount, MenuFooter, MenuLinks, type MenuProps } from "./menu";

/**
 * Barre du haut (mobile) : logo à gauche, ☰ à droite. Le bouton ouvre le menu du desktop en panneau par la gauche.
 * <dialog> modal : le navigateur gère Échap, le focus et le blocage du reste de la page.
 * Fermeture : ✕, tap sur le fond, Échap, ou choix d'une entrée.
 */
export function TopBar(props: MenuProps) {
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

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[rgba(120,140,220,.2)] bg-[rgba(4,6,18,.88)] pl-5 pr-3.5 backdrop-blur d:hidden">
        <Link href="/accueil" aria-label="Accueil">
          <LogoMenu compact />
        </Link>
        <button
          type="button"
          aria-label={props.unread ? `Ouvrir le menu, ${props.unread} nouvelles notifications` : "Ouvrir le menu"}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            ref.current?.showModal();
            closeRef.current?.focus();
            setOpen(true);
          }}
          className={`relative flex h-11 w-12 cursor-pointer items-center justify-center ${open ? "opacity-0" : ""}`}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" aria-hidden="true">
            <path d="M3 6h18M3 12h18M3 18h18" />
          </svg>
          {props.unread > 0 && (
            <span aria-hidden="true" className="pastille absolute right-0 top-px h-[18px] min-w-[18px] px-1">
              {props.unread}
            </span>
          )}
        </button>
      </header>

      <dialog
        ref={ref}
        aria-label="Menu"
        onClose={() => setOpen(false)}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent text-os backdrop:bg-[rgba(3,4,14,.72)] d:hidden"
      >
        <div className="relative mx-auto h-full w-full max-w-[480px]">
          <button type="button" aria-label="Fermer le menu" tabIndex={-1} onClick={close} className="fixed inset-0 cursor-pointer" />
          <div className="anim-menu absolute inset-y-0 left-0 flex w-[308px] max-w-[calc(100%-68px)] flex-col border-r border-[rgba(120,140,220,.35)] bg-[#070A1E] shadow-[24px_0_60px_rgba(0,0,0,.55)]">
            <div className="flex h-16 shrink-0 items-center pl-5">
              <Link href="/accueil" aria-label="Accueil" onClick={close}>
                <LogoMenu compact />
              </Link>
            </div>
            <nav aria-label="Navigation principale" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-2 pt-1">
              <MenuAccount pseudo={props.pseudo} avatarUrl={props.avatarUrl} subtitle={props.subtitle} unread={props.unread} onNavigate={close} />
              <MenuLinks {...props} onNavigate={close} />
            </nav>
            <div className="shrink-0 px-3 pb-[calc(4px+env(safe-area-inset-bottom))]">
              <MenuFooter onNavigate={close} />
            </div>
          </div>
          <button ref={closeRef} type="button" aria-label="Fermer le menu" onClick={close} className="absolute right-3.5 top-2.5 flex h-11 w-12 cursor-pointer items-center justify-center">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>
      </dialog>
    </>
  );
}
