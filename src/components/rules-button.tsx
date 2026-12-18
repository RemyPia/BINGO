"use client";

import { useState } from "react";
import { GameRules } from "@/components/game-rules";
import { Icon } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import type { BaremeData } from "@/lib/bareme-data";

/** Bouton « Règles » d'en-tête, contour et texte roses pour bien le voir (demandé le 18 déc.) : ouvre les règles du jeu sans quitter la page. */
export function RulesButton({ data }: { data: BaremeData | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex h-10 items-center gap-2 border-2 border-rose bg-[rgba(255,63,164,.12)] px-3.5 font-titre text-base uppercase tracking-[.04em] text-rose transition-colors hover:bg-rose hover:text-[#160611] d:h-[46px] d:px-[18px] d:text-lg"
      >
        <Icon name="regles" size={18} />
        Règles
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Règles du jeu">
        <h2 className="titre mb-4 pr-10 text-xl">Règles du jeu</h2>
        {data ? <GameRules data={data} /> : <p className="glass p-4 text-sm">Pas encore de barème.</p>}
      </Sheet>
    </>
  );
}
