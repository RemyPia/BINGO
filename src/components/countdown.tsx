"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Countdown } from "@/lib/calendar";

const UNITS = ["J", "H", "MIN", "S"] as const;

function parts(to: string): number[] {
  const s = Math.max(0, Math.floor((new Date(to).getTime() - Date.now()) / 1000));
  return [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
}

/**
 * Compte à rebours jusqu'à la prochaine échéance de la saison (clôture des listes, révélation, jokers).
 * À zéro, la page se recharge et passe à l'échéance suivante.
 */
export function CountdownCard({ countdown }: { countdown: Countdown }) {
  const { label, detail, until, href } = countdown;
  const router = useRouter();
  const [left, setLeft] = useState<number[] | null>(null);
  const done = useRef(false);
  useEffect(() => {
    done.current = false;
    const tick = () => {
      const p = parts(until);
      setLeft(p);
      if (p.every((n) => n === 0) && !done.current) {
        done.current = true;
        setTimeout(() => router.refresh(), 1500);
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [until, router]);

  const body = (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-label text-[13px] uppercase tracking-[.06em] text-gris">{label}</span>
        {href && <span className="text-[13px] text-gris">›</span>}
      </span>
      <span role="timer" aria-label={`Temps restant : ${left ? `${left[0]} jours ${left[1]} heures ${left[2]} minutes` : "…"}`} className="flex gap-1.5 d:gap-2">
        {UNITS.map((u, i) => (
          <span key={u} className="flex min-w-0 flex-1 items-baseline justify-center gap-1 border border-[rgba(120,140,220,.25)] bg-[rgba(6,9,32,.45)] py-1.5 d:py-2.5">
            <span className="font-titre text-[28px] leading-none tabular-nums d:text-[40px]" suppressHydrationWarning>
              {left ? String(left[i]).padStart(2, "0") : "··"}
            </span>
            <span className="font-label text-[11px] tracking-[.06em] text-gris d:text-[13px]">{u}</span>
          </span>
        ))}
      </span>
      <span className="block text-[13px] font-semibold leading-snug d:text-sm">{detail}</span>
    </>
  );
  const cls = "glass flex flex-col gap-2 px-3.5 py-2.5 d:gap-3 d:px-6 d:py-4";
  return href ? (
    <Link href={href} className={`${cls} ligne-lien`}>
      {body}
    </Link>
  ) : (
    <section aria-label={label} className={cls}>
      {body}
    </section>
  );
}
