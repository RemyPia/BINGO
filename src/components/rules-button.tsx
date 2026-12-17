"use client";

import { useState } from "react";
import type { BaremeData } from "@/components/bareme";
import { ListRules } from "@/components/list-rules";
import { Sheet } from "@/components/sheet";

/** Onglet « Règles » d'en-tête : ouvre les règles utiles à la composition, sans quitter la page. */
export function RulesButton({ data }: { data: BaremeData | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex h-9 items-center border border-[rgba(120,140,220,.4)] bg-[rgba(8,11,32,.62)] px-3 font-label text-[13px] uppercase tracking-[.08em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose"
      >
        Règles
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Règles du jeu">
        <h2 className="titre mb-4 pr-10 text-xl">Règles du jeu</h2>
        {data ? <ListRules data={data} /> : <p className="glass p-4 text-sm">Pas encore de barème.</p>}
      </Sheet>
    </>
  );
}
