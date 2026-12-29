"use client";

import { Photo } from "@/components/photo";
import { useState, type ReactNode } from "react";
import { fmtPts, JOKER_EMOJI, JOKER_LABEL, type CandidateView, type JokerType } from "@/lib/carton-types";
import { CandidatePanelContent } from "./candidate-panel";
import { Icon } from "./icons";
import { Jeton, JetonZombie } from "./jeton";
import { Sheet } from "./sheet";
import { Stele } from "./stele";

/** Emoji joker en haut à droite d'une photo (¿ dessiné en Tusker avec contour). */
export function JokerBadge({ type, className = "", size = 18 }: { type: JokerType; className?: string; size?: number }) {
  const jeando = type === "jeando";
  return (
    <span
      role="img"
      aria-label={JOKER_LABEL[type]}
      title={JOKER_LABEL[type]}
      className={`inline-flex items-center justify-center leading-none ${className}`}
      style={{
        fontSize: jeando ? Math.round(size * 1.28) : size,
        filter: "drop-shadow(0 1px 1.5px rgba(0,0,0,.6))",
        ...(jeando
          ? {
              fontFamily: "var(--font-titre)",
              color: "#ECE6D6",
              textShadow: "1px 1px 0 #0B0A14, -1px -1px 0 #0B0A14, 1px -1px 0 #0B0A14, -1px 1px 0 #0B0A14",
            }
          : {}),
      }}
    >
      {JOKER_EMOJI[type]}
    </span>
  );
}

function CellPhoto({ c }: { c: CandidateView }) {
  return (
    <>
      {c.photo ? (
        <Photo
          photo={c.photo}
          className={`block h-[67px] w-[58px] shrink-0 d:h-[92px] d:w-[78px] ${c.dead ? "grayscale contrast-[1.05]" : ""}`}
          style={{ borderRadius: "32px 32px 3px 3px" }}
        />
      ) : (
        <span
          className="flex h-[67px] w-[58px] items-center justify-center bg-[#D9CFB6] px-1 text-center text-[9px] font-bold leading-tight text-anthracite d:h-[92px] d:w-[78px] d:text-[11px]"
          style={{ borderRadius: "32px 32px 3px 3px" }}
        >
          {c.name}
        </span>
      )}
      {c.dead &&
        (c.dead.zombie ? (
          <JetonZombie seed={c.slot} className="h-[67px] w-[62px] d:h-[83px] d:w-[77px]" />
        ) : (
          <Jeton index={c.deathIndex} className="h-[79px] w-[74px] d:h-[100px] d:w-[92px]" />
        ))}
      {c.jokers.map((j, i) => (
        <span key={j} className="absolute right-[5px] z-[3] d:right-2" style={{ top: 3 + i * 22 }}>
          <JokerBadge type={j} size={18} />
        </span>
      ))}
      {c.isInsider && <span className="tag absolute left-0.5 top-0.5 z-[3] bg-acide text-[9px] text-[#0b1405] d:text-[11px]">Initié</span>}
    </>
  );
}

/** Carton de bingo : 4 × 5 cases. Toucher une case ouvre le panneau candidat. */
export function CartonGrid({
  items,
  onOpen,
  label = "Carton",
  emptyCell,
  highlight = [],
}: {
  items: CandidateView[];
  onOpen: (c: CandidateView) => void;
  label?: string;
  emptyCell?: (slot: number) => ReactNode;
  /** Cases entourées en rose (candidats). */
  highlight?: string[];
}) {
  const slots = Array.from({ length: 20 }, (_, i) => items.find((it) => it.slot === i + 1) ?? null);
  return (
    <section aria-label={label} className="bg-creme shadow-[0_6px_0_rgba(0,0,0,.6),0_16px_26px_rgba(0,0,0,.55)] d:shadow-[0_8px_0_rgba(0,0,0,.6),0_22px_36px_rgba(0,0,0,.55)]">
      <div className="grid grid-cols-4 gap-px bg-anthracite">
        {slots.map((c, i) =>
          c ? (
            <button
              key={i}
              type="button"
              onClick={() => onOpen(c)}
              aria-label={`${c.name}${c.dead ? (c.dead.zombie ? ", Zombie" : ", parti") : ""}`}
              className={`relative flex h-[84px] cursor-pointer items-center justify-center transition-colors d:h-[112px] ${c.dead ? "bg-parti hover:bg-[#BEB7AB]" : "bg-creme hover:bg-[#F7F1E2]"}`}
            >
              <CellPhoto c={c} />
              {highlight.includes(c.selectionId) && <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-[4] shadow-[inset_0_0_0_4px_var(--color-rose)]" />}
            </button>
          ) : (
            <div key={i} className="flex h-[84px] items-center justify-center bg-creme d:h-[112px]">
              {emptyCell ? emptyCell(i + 1) : <span className="font-label text-[11px] text-[#9C9483]">{i + 1}</span>}
            </div>
          ),
        )}
      </div>
    </section>
  );
}

/** Vue liste : même hauteur que le carton, défilement interne. */
export function CandidateList({ items, onOpen, potentialLabel = "PTS POT." }: { items: CandidateView[]; onOpen: (c: CandidateView) => void; potentialLabel?: string }) {
  const sorted = [...items].sort((a, b) => a.slot - b.slot);
  return (
    <div className="glass h-[424px] overflow-y-auto [scrollbar-color:#3C4266_transparent] [scrollbar-width:thin] d:h-[565px]">
      {sorted.map((c) => (
        <button
          key={c.selectionId}
          type="button"
          onClick={() => onOpen(c)}
          className={`ligne ligne-lien flex min-h-11 w-full items-center gap-3 px-3 text-left d:min-h-[52px] d:px-4 ${c.dead ? "text-gris" : "text-os"}`}
        >
          <span className="relative shrink-0">
            <Stele photo={c.photo} name={c.name} dead={!!c.dead} w={30} h={35} />
            {c.jokers[0] && <JokerBadge type={c.jokers[0]} size={12} className="absolute -right-1.5 -top-1" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{c.name}</span>
            <span className="block truncate text-xs text-gris">
              {[c.categoryName, `${c.age} ans`, c.dead ? "décédé" : null].filter(Boolean).join(" · ")}
            </span>
          </span>
          {c.dead ? (
            c.dead.points !== null && <span className="whitespace-nowrap font-titre text-base text-acide">+{fmtPts(c.dead.points)} PTS</span>
          ) : (
            <span className="whitespace-nowrap font-label text-[13px] tracking-[.06em] text-rose">
              {fmtPts(c.potential)} {potentialLabel}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Deux boutons carrés (grille / lignes), centrés sous le carton ; l'actif en rose. */
export function VueToggle({ list, setList, className = "justify-center" }: { list: boolean; setList: (v: boolean) => void; className?: string }) {
  const btn = (active: boolean, label: string, icon: "grille" | "lignes", onClick: () => void) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-[30px] w-9 items-center justify-center border d:h-9 d:w-11 ${active ? "border-rose bg-rose text-[#0B0E26]" : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)] text-os hover:bg-[rgba(40,50,110,.7)]"}`}
    >
      <Icon name={icon} size={16} />
    </button>
  );
  return (
    <div className={`flex gap-1 ${className}`}>
      {btn(!list, "Vue carton", "grille", () => setList(false))}
      {btn(list, "Vue liste", "lignes", () => setList(true))}
    </div>
  );
}

/**
 * Carton + bascule carton / liste + panneau candidat. `toggle={false}` (accueil) : le carton seul, sans bascule.
 * Avec `aside` (profil joueur) : la bascule passe au-dessus du carton, à gauche, et `aside` à droite (bouton SES JOKERS).
 */
export function CartonView({
  items,
  label,
  panelActions,
  aside,
  toggle = true,
  highlight,
}: {
  items: CandidateView[];
  label?: string;
  panelActions?: (c: CandidateView) => ReactNode;
  aside?: ReactNode;
  toggle?: boolean;
  highlight?: string[];
}) {
  const [list, setList] = useState(false);
  const [open, setOpen] = useState<CandidateView | null>(null);
  const top = aside !== undefined;
  return (
    <div className="flex flex-col gap-2.5 d:gap-3.5">
      {top && (
        <div className="flex items-center justify-between gap-3">
          <VueToggle list={list} setList={setList} className="justify-start" />
          {aside}
        </div>
      )}
      {list ? <CandidateList items={items} onOpen={setOpen} /> : <CartonGrid items={items} onOpen={setOpen} label={label} highlight={highlight} />}
      {!top && toggle && <VueToggle list={list} setList={setList} />}
      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.name ?? "Candidat"}>
        {open && <CandidatePanelContent c={open} actions={panelActions?.(open)} />}
      </Sheet>
    </div>
  );
}

