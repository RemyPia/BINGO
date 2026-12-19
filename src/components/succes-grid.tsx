"use client";

import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { SUCCES, type SuccesDef } from "@/lib/succes";

export interface SuccesItem {
  s: SuccesDef;
  /** Jour du déblocage (AAAA-MM-JJ). Absent : pas encore débloqué. */
  date?: string;
}

const fmtDay = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Succès en carrés, 3 par ligne : emoji sur une case crème et nom. Débloqué : filet et coche vert acide ;
 * pas encore débloqué : estompé. Toucher un carré ouvre le panneau avec la condition et la date.
 */
const sectionOf = (code: string) => SUCCES.find((g) => g.succes.some((s) => s.code === code))?.titre;

export function SuccesGrid({ items }: { items: SuccesItem[] }) {
  const [open, setOpen] = useState<SuccesItem | null>(null);
  return (
    <>
      <ul className="grid grid-cols-3 gap-2 d:gap-3">
        {items.map((item) => {
          const { s, date } = item;
          return (
            <li key={s.code}>
              <button
                type="button"
                onClick={() => setOpen(item)}
                aria-label={`${s.nom}, ${date ? `débloqué le ${fmtDay(date)}` : "pas encore débloqué"}`}
                className={`glass relative flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-2 p-2 text-center transition-colors d:gap-2.5 d:p-3 ${
                  date ? "border-[rgba(108,255,79,.45)] d:hover:border-acide" : "border-[rgba(120,140,220,.14)] d:hover:border-[rgba(120,140,220,.45)]"
                }`}
              >
                {date && (
                  <span aria-hidden="true" className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center bg-acide text-[11px] font-bold leading-none text-nuit">
                    ✓
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center bg-creme text-[24px] leading-none d:h-14 d:w-14 d:text-[30px] ${date ? "" : "opacity-35 grayscale"}`}
                >
                  {s.emoji}
                </span>
                <span className={`line-clamp-2 text-[12px] font-bold leading-tight d:text-sm ${date ? "" : "text-gris"}`}>{s.nom}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.s.nom ?? "Succès"} centered>
        {open && (
          <div className="flex flex-col items-center gap-3 pt-4 text-center">
            <span aria-hidden="true" className={`flex h-20 w-20 items-center justify-center bg-creme text-[44px] leading-none ${open.date ? "" : "opacity-35 grayscale"}`}>
              {open.s.emoji}
            </span>
            <span className="label text-[13px] text-gris">{sectionOf(open.s.code)}</span>
            <h2 className="titre text-xl d:text-2xl">{open.s.nom}</h2>
            <p className="text-[15px] leading-snug">{open.s.condition}</p>
            {open.date ? (
              <span className="font-label text-[13px] uppercase tracking-[.06em] text-acide">Débloqué le {fmtDay(open.date)}</span>
            ) : (
              <span className="font-label text-[13px] uppercase tracking-[.06em] text-gris">Pas encore débloqué</span>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
