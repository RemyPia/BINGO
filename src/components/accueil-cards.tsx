"use client";

import { useState } from "react";
import type { DernierParti } from "@/lib/accueil";
import type { CandidateView } from "@/lib/carton-types";
import type { Nouveau } from "@/lib/nouveau";
import { CandidatePanelContent } from "./candidate-panel";
import { Sheet } from "./sheet";
import { Stele } from "./stele";
import { TombeFleurie } from "./tombe-fleurie";

const TONE: Record<Nouveau["tone"], string> = { neutre: "text-os", gain: "text-acide", perte: "text-[#FF7CC0]" };

/** « Du nouveau sur ton carton » : un seul message. Quand il parle d'un seul candidat, le toucher ouvre son panneau. */
export function NouveauCard({ news, candidate }: { news: Nouveau; candidate: CandidateView | null }) {
  const [open, setOpen] = useState(false);
  const box = "glass flex min-h-[60px] w-full items-center gap-3 border-rose! px-3.5 py-[9px] text-left d:min-h-[78px] d:px-6";
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-label text-[13px] uppercase tracking-[.06em] text-[#FF7CC0]">Du nouveau sur ton carton</span>
        <span className="text-balance text-[15px] font-bold leading-tight d:text-base">{news.text}</span>
      </span>
      {news.value && <span className={`shrink-0 whitespace-nowrap font-titre text-lg uppercase leading-none ${TONE[news.tone]}`}>{news.value}</span>}
    </>
  );
  if (!candidate) return <div className={box}>{body}</div>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={`${box} ligne-lien cursor-pointer`}>
        {body}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label={candidate.name}>
        <CandidatePanelContent c={candidate} />
      </Sheet>
    </>
  );
}

/** « Dernier parti » : le dernier mort des listes. Le toucher fait monter sa tombe, où déposer une fleur. */
export function DernierPartiCard({ last }: { last: DernierParti }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="glass ligne-lien flex w-full cursor-pointer items-center gap-3.5 px-3.5 py-3 text-left d:px-6 d:py-4">
        <Stele photo={last.photo} name={last.name} dead w={66} h={78} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-label text-[13px] uppercase tracking-[.06em] text-gris">Dernier parti</span>
          <span className="text-balance font-titre text-xl uppercase leading-[1.05]">{last.name}</span>
          <span className="text-[13px] text-gris">
            {last.age} ans · {last.ago}
          </span>
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label={`Tombe de ${last.name}`} slide>
        <TombeFleurie last={last} />
      </Sheet>
    </>
  );
}
