"use client";

import { useOptimistic, useTransition } from "react";
import { setSetting } from "./actions";

const LABELS: [string, string][] = [
  ["deaths", "Morts de ma liste"],
  ["all_deaths", "Toutes les morts"],
  ["cheh", "Votes Cheh"],
  ["jokers", "Jokers joués sur mes candidats"],
  ["points", "Points gagnés"],
  ["deadlines", "Échéances"],
  ["ranking", "Classement"],
];

export function Settings({ values }: { values: Record<string, boolean> }) {
  const [state, set] = useOptimistic(values, (s, [k, v]: [string, boolean]) => ({ ...s, [k]: v }));
  const [, start] = useTransition();
  return (
    <div className="glass">
      {LABELS.map(([k, label]) => (
        <label key={k} className="ligne flex min-h-[52px] cursor-pointer items-center gap-3.5 px-4 text-[15px]">
          <span className="flex-1">{label}</span>
          <input
            type="checkbox"
            className="interrupteur"
            checked={!!state[k]}
            onChange={(e) => {
              const v = e.target.checked;
              start(async () => {
                set([k, v]);
                await setSetting(k, v);
              });
            }}
          />
        </label>
      ))}
    </div>
  );
}
