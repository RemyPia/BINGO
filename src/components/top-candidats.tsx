"use client";

import { useState } from "react";
import type { CandidateView } from "@/lib/carton-types";
import { CandidatePanelContent } from "./candidate-panel";
import { Sheet } from "./sheet";
import { CandidateRow } from "./stats-dashboard";

export interface TopItem {
  c: CandidateView;
  sub: string;
  value: string;
}

/** Top 10 des Stats : toucher un candidat ouvre la même fiche que sur un carton. */
export function TopCandidats({ items }: { items: TopItem[] }) {
  const [open, setOpen] = useState<CandidateView | null>(null);
  return (
    <>
      <div>
        {items.map(({ c, sub, value }, i) => (
          <CandidateRow key={c.personalityId} rank={i + 1} name={c.name} photo={c.photo} sub={sub} value={value} onOpen={() => setOpen(c)} />
        ))}
      </div>
      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.name ?? "Candidat"}>
        {open && <CandidatePanelContent c={open} />}
      </Sheet>
    </>
  );
}
