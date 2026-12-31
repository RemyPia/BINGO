import Link from "next/link";
import type { ReactNode } from "react";
import { Stele } from "@/components/stele";
import { AGE_BINS } from "@/lib/stats-dashboard";

/** Nombre à la française, 1 décimale : 81,4 */
export const dec = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** Tuile du tableau de bord. */
export function Tile({ num, title, meta, children, pad: padded = true }: { num: string; title: string; meta?: string; children: ReactNode; pad?: boolean }) {
  return (
    <section className="tuile">
      <div className="tuile-tete">
        <span className="tuile-num" aria-hidden="true">
          [{num}]
        </span>
        <h2 className="tuile-titre">{title}</h2>
        {meta && <span className="tuile-meta">{meta}</span>}
      </div>
      {padded ? <div className="p-3.5">{children}</div> : children}
    </section>
  );
}

export function Big({ value, unit, className = "text-[36px] d:text-[64px]" }: { value: string; unit: string; className?: string }) {
  return (
    <div className="flex items-end gap-2">
      <span className={`font-mono font-bold leading-[.95] tracking-[-.03em] ${className}`}>{value}</span>
      <span className="pb-1 font-mono text-[13px] text-gris">{unit}</span>
    </div>
  );
}

/** 30 derniers jours : une case par jour, rose s'il y a eu un décès, aujourd'hui entouré de vert. */
export function DaysStrip({ days }: { days: boolean[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div role="img" aria-label={`Décès sur les 30 derniers jours : ${days.filter(Boolean).length}`} className="grid gap-0.5" style={{ gridTemplateColumns: "repeat(30, minmax(0, 1fr))" }}>
        {days.map((on, i) => (
          <i key={i} className={`h-3.5 ${on ? "bg-rose" : "bg-[rgba(120,140,220,.22)]"} ${i === days.length - 1 ? "outline outline-1 outline-offset-1 outline-acide" : ""}`} />
        ))}
      </div>
      <div className="cap flex justify-between">
        <span>J-30</span>
        <span>AUJ.</span>
      </div>
    </div>
  );
}

/** Barre en cases : `on` cases roses sur `total`. */
export function Segments({ on, total, label }: { on: number; total: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex gap-0.5">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={`h-3 flex-1 ${i < on ? "bg-rose" : "bg-[rgba(120,140,220,.22)]"}`} />
      ))}
    </div>
  );
}

/** Histogramme des âges : candidats choisis (os) et morts (rose), en % par tranche, avec les deux moyennes. */
export function AgeHistogram({ chosen, dead, meanChosen, meanDead }: { chosen: number[]; dead: number[]; meanChosen: number | null; meanDead: number | null }) {
  const W = 340,
    H = 190,
    x0 = 30,
    x1 = 336,
    y0 = 12,
    y1 = 156;
  const max = Math.max(50, Math.ceil(Math.max(...chosen, ...dead) / 10) * 10);
  const bw = (x1 - x0) / AGE_BINS.length;
  const y = (v: number) => y1 - ((y1 - y0) * v) / max;
  const xAge = (a: number) => x0 + bw * ((Math.min(110, Math.max(30, a)) - 30) / 10);
  const grid = Array.from({ length: max / 10 + 1 }, (_, k) => k * 10);
  const mono = "Space Mono, monospace";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Répartition par tranche d'âge des candidats choisis et des morts de la saison" className="block">
      {grid.map((v) => (
        <g key={v}>
          <line x1={x0} x2={x1} y1={y(v)} y2={y(v)} stroke="rgba(120,140,220,.28)" strokeDasharray={v ? "2 3" : undefined} />
          <text x={x0 - 6} y={y(v) + 3} textAnchor="end" fontFamily={mono} fontSize="9" fill="#8B90B8">
            {v}%
          </text>
        </g>
      ))}
      {AGE_BINS.map((b, i) => {
        const cx = x0 + bw * i + bw / 2;
        return (
          <g key={b}>
            {chosen[i] > 0 && <rect x={cx - 14} y={y(chosen[i])} width="13" height={y1 - y(chosen[i])} fill="#ECE6D6" />}
            {dead[i] > 0 && <rect x={cx + 1} y={y(dead[i])} width="13" height={y1 - y(dead[i])} fill="#FF3FA4" />}
            <text x={cx} y={y1 + 16} textAnchor="middle" fontFamily={mono} fontSize="9" fill="#A39E92">
              {b}
            </text>
          </g>
        );
      })}
      {[
        { v: meanChosen, c: "#ECE6D6", k: 0 },
        { v: meanDead, c: "#FF3FA4", k: 1 },
      ].map(
        ({ v, c, k }) =>
          v !== null && (
            <g key={k}>
              <line x1={xAge(v)} x2={xAge(v)} y1={y0} y2={y1} stroke={c} strokeDasharray="1 2" />
              <text x={xAge(v) + 4} y={y0 + 8 + k * 11} fontFamily={mono} fontSize="9" fill={c}>
                μ {dec(v)}
              </text>
            </g>
          ),
      )}
      <text x={x1} y={H - 2} textAnchor="end" fontFamily={mono} fontSize="9" fill="#8B90B8">
        ÂGE (ANS)
      </text>
    </svg>
  );
}

export const Legend = ({ items }: { items: { color: string; label: string }[] }) => (
  <div className="mb-2 flex gap-4">
    {items.map((it) => (
      <span key={it.label} className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-[#C9C3B6]">
        <b className="inline-block h-2.5 w-2.5" style={{ background: it.color }} />
        {it.label}
      </span>
    ))}
  </div>
);

/** Ligne de top 10 : rang, stèle, nom, sous-titre, valeur. */
export function CandidateRow({ rank, name, photo, sub, value, onOpen }: { rank: number; name: string; photo: string | null; sub: string; value: string; onOpen: () => void }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={onOpen} className="ligne-lien flex min-h-[46px] w-full cursor-pointer items-center gap-3 border-b border-[rgba(120,140,220,.14)] px-3.5 text-left last:border-b-0">
      <span className="w-5 shrink-0 font-mono text-[13px] text-[#8B90B8]">{pad(rank)}</span>
      <Stele photo={photo} name={name} w={30} h={35} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{name}</span>
        <span className="block text-xs text-gris">{sub}</span>
      </span>
      <span className="whitespace-nowrap font-mono text-[13px] font-bold uppercase">{value}</span>
    </button>
  );
}

/** Hommes / femmes en grille de 100 cases. */
export function Waffle({ groups }: { groups: { key: "M" | "F" | "X"; label: string; count: number; percent: number }[] }) {
  const COLOR = { M: "#ECE6D6", F: "#FF3FA4", X: "#A39E92" };
  const cells = groups.flatMap((g) => Array.from({ length: g.percent }, () => COLOR[g.key]));
  const unit = (g: { key: string; count: number }) => (g.key === "F" ? `CANDIDATE${g.count > 1 ? "S" : ""}` : `CANDIDAT${g.count > 1 ? "S" : ""}`);
  return (
    <div className="flex items-center gap-[22px]">
      <div role="img" aria-label={groups.map((g) => `${g.percent} % ${g.label.toLowerCase()}`).join(", ")} className="grid w-[150px] shrink-0 grid-cols-10 gap-[3px] d:w-[180px]">
        {cells.map((c, i) => (
          <i key={i} className="aspect-square" style={{ background: c }} />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-3.5">
        {groups.map((g) => (
          <div key={g.key}>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-[#C9C3B6]">
              <b className="inline-block h-2.5 w-2.5" style={{ background: COLOR[g.key] }} />
              {g.label}
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-[30px] font-bold leading-[.95] tracking-[-.03em]">{g.percent}</span>
              <span className="font-mono text-[13px] text-gris">%</span>
            </div>
            <span className="cap">
              {g.count} {unit(g)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Ligne du classement projeté. */
export function ProjectionRow({
  r,
  me,
  max,
}: {
  r: { userId: string; pseudo: string; points: number; projected: number; projectedRank: number; delta: number; expectedDeaths: number };
  me: boolean;
  max: number;
}) {
  const delta =
    r.delta > 0 ? (
      <span className="text-acide" aria-label={`gagne ${r.delta} places`}>
        ▲{r.delta}
      </span>
    ) : r.delta < 0 ? (
      <span className="text-[#FF6FBA]" aria-label={`perd ${-r.delta} places`}>
        ▼{-r.delta}
      </span>
    ) : (
      <span className="text-[#8B90B8]" aria-label="même place">
        =
      </span>
    );
  return (
    <Link
      href={`/joueur/${r.userId}`}
      prefetch={false}
      className={`proj-ligne grid min-h-[38px] items-center gap-x-2.5 border-b border-[rgba(120,140,220,.14)] px-3.5 font-mono text-[13px] last:border-b-0 ${me ? "bg-[rgba(255,63,164,.16)]" : "hover:bg-[rgba(120,140,220,.1)]"}`}
    >
      <span className="text-[#8B90B8]">{pad(r.projectedRank)}</span>
      <span className="text-right">{delta}</span>
      <span className={`truncate font-sans text-sm font-bold ${me ? "text-[#FF8FC8]" : ""}`}>
        {r.pseudo}
        {me && " · toi"}
      </span>
      <span className="hidden text-right text-[#8B90B8] d:block">{dec(r.expectedDeaths)}</span>
      <span className="text-right text-[#8B90B8]">{r.points}</span>
      <span aria-hidden="true" className="text-center text-[#8B90B8] d:hidden">
        →
      </span>
      <span className="text-right font-bold">{r.projected}</span>
      <span aria-hidden="true" className="relative hidden h-2.5 bg-[rgba(120,140,220,.16)] d:block">
        <i className="absolute inset-y-0 left-0 bg-[rgba(255,63,164,.45)]" style={{ width: `${(r.projected * 100) / max}%` }} />
        <i className={`absolute inset-y-0 left-0 ${me ? "bg-rose" : "bg-os"}`} style={{ width: `${(r.points * 100) / max}%` }} />
      </span>
    </Link>
  );
}
