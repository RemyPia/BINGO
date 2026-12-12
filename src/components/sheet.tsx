"use client";

import { useEffect, type ReactNode } from "react";

/** Panneau qui monte du bas sur fond assombri. Fermeture : ✕, tap sur le fond ou Échap. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Fermer" className="absolute inset-0 bg-[rgba(3,4,14,.7)]" onClick={onClose} />
      <div className="relative max-h-[88dvh] w-full max-w-[480px] overflow-y-auto border-t border-[rgba(120,140,220,.35)] bg-[#0A0E2A] px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-4">
        <button type="button" onClick={onClose} aria-label="Fermer" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center text-xl text-gris">
          ✕
        </button>
        {children}
      </div>
    </div>
  );
}
