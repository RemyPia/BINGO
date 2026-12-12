"use client";

import { useState, type ReactNode } from "react";

/**
 * Mobile : rangée d'onglets, un panneau à la fois. Desktop : plus d'onglets, les panneaux côte à côte (titre au-dessus).
 */
export function ResponsiveTabs({ panels, cols = 3 }: { panels: { label: string; title?: string; content: ReactNode }[]; cols?: number }) {
  const [active, setActive] = useState(0);
  return (
    <div className="flex flex-col gap-2.5">
      <div role="tablist" className="grid gap-1.5 d:hidden" style={{ gridTemplateColumns: `repeat(${panels.length}, minmax(0, 1fr))` }}>
        {panels.map((p, i) => (
          <button key={p.label} type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)} className="onglet px-1.5">
            {p.label}
          </button>
        ))}
      </div>
      <div className="d:grid d:items-start d:gap-7" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {panels.map((p, i) => (
          <section key={p.label} role="tabpanel" aria-label={p.label} className={`glass ${i === active ? "block" : "hidden"} d:block`}>
            <h3 className="hidden px-4 pb-1.5 pt-4 font-titre text-[22px] uppercase tracking-[.04em] d:block">{p.title ?? p.label}</h3>
            {p.content}
          </section>
        ))}
      </div>
    </div>
  );
}
