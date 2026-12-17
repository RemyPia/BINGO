"use client";

import { useSyncExternalStore } from "react";
import { fmtPts } from "@/lib/carton-types";
import { birthShort, countryName, monthName } from "@/lib/identity";
import type { Category } from "@/lib/lists";
import type { CriterionProgress, ProgressState } from "@/lib/scoring/progress";

// Affichage des bonus : choix gardé sur l'appareil (en mémoire si le stockage est indisponible).
const KEY = "bingo:bonus-selection";
const listeners = new Set<() => void>();
let memory = false;
const read = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return memory;
  }
};
const write = (on: boolean) => {
  memory = on;
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    // stockage indisponible : le choix vaut pour cette visite
  }
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** « 7 / 10 », « 4 / 3 max ». */
export const countLabel = (b: CriterionProgress) => (b.target ? `${b.done} / ${b.target}${b.isMax ? " max" : ""}` : `${b.done}`);

const GROUPS: { title: string; states: ProgressState[] }[] = [
  { title: "Malus", states: ["malus"] },
  { title: "Obtenus", states: ["obtenu"] },
  { title: "Encore possibles", states: ["possible"] },
  { title: "Hors de portée", states: ["hors_portee"] },
  { title: "Connus plus tard", states: ["admin", "listes"] },
];

/** Ce qui réunit les candidats qui comptent, ou ce qu'il manque. */
function detail(b: CriterionProgress, categories: Category[]): string | null {
  const key = b.keys[0];
  switch (b.code) {
    case "millesime":
      return b.done > 1 ? `Année ${key}` : null;
    case "bonne_etoile":
      return b.done > 1 ? birthShort(key) : null;
    case "astrologie":
      return key ? `Mois de ${monthName(Number(key))}`.replace(/de (?=[ao])/, "d'") : null;
    case "cas_k":
      return b.done > 1 ? `Lettre ${key.toUpperCase()}` : null;
    case "nationalisme":
      return key ? countryName(key) : null;
    case "panel": {
      const missing = categories.filter((c) => !b.keys.includes(c.id)).map((c) => c.name);
      return b.done > 0 && missing.length ? `Manque : ${missing.join(", ")}` : null;
    }
    default:
      return b.state === "admin" ? "Décidé par un admin" : b.state === "listes" ? "Dépend des autres listes" : null;
  }
}

function Row({ b, active, categories, onSelect }: { b: CriterionProgress; active: boolean; categories: Category[]; onSelect: (code: string | null) => void }) {
  const color = b.state === "obtenu" ? "text-acide" : b.state === "malus" ? "text-rose" : b.state === "possible" ? "text-os" : "text-gris";
  const more = detail(b, categories);
  const cls = `ligne flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left d:px-4 ${active ? "bg-[rgba(255,63,164,.32)] shadow-[inset_4px_0_0_#FF3FA4]" : ""}`;
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold d:text-[15px]">{b.label}</span>
        {b.description && <span className="block text-xs leading-tight text-gris d:text-[13px]">{b.description}</span>}
        {more && <span className="mt-0.5 block text-xs font-semibold leading-tight d:text-[13px]">{more}</span>}
        {b.target > 0 && !b.isMax && (
          <span aria-hidden="true" className="mt-1.5 block h-1 bg-[rgba(236,230,214,.15)]">
            <span className={`block h-full ${b.state === "obtenu" ? "bg-acide" : b.state === "possible" ? "bg-rose" : "bg-gris"}`} style={{ width: `${Math.min(100, (b.done / b.target) * 100)}%` }} />
          </span>
        )}
      </span>
      <span className="shrink-0 text-right">
        <span className={`block whitespace-nowrap font-titre text-lg leading-tight d:text-xl ${color}`}>
          {b.points > 0 ? "+" : ""}
          {fmtPts(b.points)}
          {b.state === "obtenu" && " ✓"}
        </span>
        {b.target > 0 && <span className="block whitespace-nowrap font-label text-[13px] uppercase tracking-[.06em] text-gris">{countLabel(b)}</span>}
      </span>
    </>
  );
  return b.ids.length ? (
    <button type="button" aria-pressed={active} onClick={() => onSelect(active ? null : b.code)} className={`${cls} cursor-pointer ${active ? "" : "ligne-lien"}`}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

/** Sous le carton : interrupteur « Bonus de sélection », puis leur avancement. Toucher un bonus montre ses candidats. */
export function Bonuses({ items, categories, active, onSelect }: { items: CriterionProgress[]; categories: Category[]; active: string | null; onSelect: (code: string | null) => void }) {
  const shown = useSyncExternalStore(subscribe, read, () => false);
  return (
    <section aria-label="Bonus de sélection" className="flex flex-col gap-2 d:gap-4">
      <label className="glass flex min-h-[52px] cursor-pointer items-center gap-3.5 px-3.5 d:px-[22px]">
        <span className="titre flex-1">Bonus de sélection</span>
        <input
          type="checkbox"
          role="switch"
          className="interrupteur"
          checked={shown}
          onChange={(e) => {
            write(e.target.checked);
            if (!e.target.checked) onSelect(null);
          }}
        />
      </label>
      {shown &&
        GROUPS.map((g) => {
          const rows = items.filter((b) => g.states.includes(b.state));
          return rows.length ? (
            <div key={g.title} className="glass">
              <h2 className="label px-3.5 pb-1 pt-3 d:px-4 d:text-[13px]">{g.title}</h2>
              {rows.map((b) => (
                <Row key={b.code} b={b} active={active === b.code} categories={categories} onSelect={onSelect} />
              ))}
            </div>
          ) : null;
        })}
    </section>
  );
}
