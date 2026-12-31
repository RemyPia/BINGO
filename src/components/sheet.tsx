"use client";

import { useEffect, type ReactNode } from "react";

/**
 * Panneau sur fond assombri. Mobile : monte du bas. Desktop : s'ouvre par la droite (440 px, pleine hauteur).
 * Fermeture : ✕, tap sur le fond ou Échap.
 */
export function Sheet({
  open,
  onClose,
  label,
  children,
  centered = false,
  slide = false,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  /** Desktop : fenêtre centrée au lieu du tiroir (ex. changer d'avatar). */
  centered?: boolean;
  /** Mobile : monte de tout en bas, comme une page (tombe du dernier parti). */
  slide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className={`fixed inset-0 z-40 flex items-end justify-center ${centered ? "d:items-center" : "d:items-stretch d:justify-end"}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <button type="button" aria-label="Fermer" className="absolute inset-0 cursor-pointer bg-[rgba(3,4,14,.72)] d:bg-[rgba(3,4,14,.66)]" onClick={onClose} />
      <div
        className={`anim-panneau ${slide ? "anim-page" : ""} relative max-h-[88dvh] w-full max-w-[480px] overflow-y-auto border-t border-[rgba(120,140,220,.35)] bg-[#0B0E26] px-5 pb-[calc(28px+env(safe-area-inset-bottom))] pt-[18px] ${
          centered
            ? "d:max-h-[90dvh] d:w-[480px] d:border d:px-8 d:pb-8 d:pt-7 d:shadow-[0_24px_60px_rgba(0,0,0,.55)]"
            : "d:h-full d:max-h-none d:w-[440px] d:max-w-none d:border-l d:border-t-0 d:px-8 d:pb-8 d:pt-7 d:shadow-[-24px_0_60px_rgba(0,0,0,.55)]"
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-2 top-1.5 z-10 flex h-11 w-11 items-center justify-center text-[22px] text-gris hover:text-os d:right-3.5 d:top-3.5"
        >
          ✕
        </button>
        {children}
      </div>
    </div>
  );
}
