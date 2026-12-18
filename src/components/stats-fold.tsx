"use client";

import { useId, useState, type ReactNode } from "react";

const Chevron = () => (
  <span className="chevron" aria-hidden="true">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square">
      <path d="M6 9l6 6 6-6" />
    </svg>
  </span>
);

/** Tuile repliée par défaut : un tap sur le titre la déplie. La méta sert d'aperçu quand elle est repliée. */
export function FoldTile({ num, title, meta, children }: { num: string; title: string; meta?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="tuile">
      <h2>
        <button type="button" className="tuile-bouton" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span className="tuile-num" aria-hidden="true">
            [{num}]
          </span>
          <span className="tuile-titre">{title}</span>
          {meta && <span className="tuile-meta">{meta}</span>}
          <Chevron />
        </button>
      </h2>
      <div id={id} hidden={!open}>
        {children}
      </div>
    </section>
  );
}

/** Mobile : une tuile avec trois onglets. Desktop : trois tuiles côte à côte. */
export function TopTiles({ panels }: { panels: { num: string; label: string; meta: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(0);
  return (
    <>
      <section className="tuile d:hidden" aria-label="Top 10 candidats">
        <div className="tuile-tete">
          <span className="tuile-num" aria-hidden="true">
            [{panels[0].num}-{panels.at(-1)!.num}]
          </span>
          <h2 className="tuile-titre">Top 10 candidats</h2>
          <span className="tuile-meta">{panels[active].meta}</span>
        </div>
        <div role="tablist" className="grid px-3.5 pb-1 pt-3" style={{ gridTemplateColumns: `repeat(${panels.length}, minmax(0, 1fr))` }}>
          {panels.map((p, i) => (
            <button key={p.label} type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)} className="onglet px-1">
              {p.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" aria-label={panels[active].label}>
          {panels[active].content}
        </div>
      </section>
      <div className="hidden gap-4 d:grid d:grid-cols-3">
        {panels.map((p) => (
          <section key={p.label} className="tuile">
            <div className="tuile-tete">
              <span className="tuile-num" aria-hidden="true">
                [{p.num}]
              </span>
              <h2 className="tuile-titre">{p.label}</h2>
              <span className="tuile-meta">{p.meta}</span>
            </div>
            {p.content}
          </section>
        ))}
      </div>
    </>
  );
}
