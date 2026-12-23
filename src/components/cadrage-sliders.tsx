"use client";

import { ZOOM_MAX, type Cadrage } from "@/lib/cadrage";

const REGLAGES = [
  ["zoom", "Zoom", 1, ZOOM_MAX],
  ["x", "Cadrage horizontal", 0, 1],
  ["y", "Cadrage vertical", 0, 1],
] as const;

export function CadrageSliders({ value, onChange }: { value: Cadrage; onChange: (c: Cadrage) => void }) {
  return REGLAGES.map(([k, label, min, max]) => (
    <label key={k} className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
      <span className="flex justify-between">
        {label}
        {k === "zoom" && <span className="text-gris">× {value.zoom.toFixed(1).replace(".", ",")}</span>}
      </span>
      <input type="range" min={min} max={max} step={0.01} value={value[k]} onChange={(e) => onChange({ ...value, [k]: Number(e.target.value) })} className="h-6 w-full accent-rose" />
    </label>
  ));
}
