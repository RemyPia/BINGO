"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { voteCheh } from "@/app/(jeu)/_actions/cheh";

function remaining(to: string) {
  const s = Math.max(0, Math.floor((new Date(to).getTime() - Date.now()) / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

/** Bandeau rose « CHEH ! ⏳ [temps restant] — [Nom] méritait-il de mourir ? » avec OUI / NON. */
export function ChehBanner({ eventId, name, closesAt }: { eventId: string; name: string; closesAt: string }) {
  const [left, setLeft] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    const tick = () => setLeft(remaining(closesAt));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [closesAt]);
  const vote = (v: boolean) =>
    start(async () => {
      const res = await voteCheh(eventId, v);
      setDone(res.error ?? (v ? "Vote OUI enregistré." : "Vote NON enregistré."));
    });

  return (
    <section aria-label="Vote Cheh" className="flex items-center gap-2.5 bg-rose py-[9px] pl-3.5 pr-2.5 text-[#160611] d:gap-6 d:px-6 d:py-[18px]">
      <Link href={`/deces/${eventId}`} className="flex min-w-0 flex-1 flex-col text-[#160611] d:flex-row d:items-center d:gap-6">
        <span className="flex items-baseline gap-2 d:flex-col d:items-start d:gap-0">
          <span className="font-titre text-2xl uppercase leading-[1.05] d:text-[44px] d:leading-none">Cheh !</span>
          <span aria-label="Temps restant pour voter" className="font-label text-[13px] tracking-[.06em] d:text-[15px]" suppressHydrationWarning>
            ⏳ {left ?? "··:··:··"}
          </span>
        </span>
        <span className="block text-[13px] font-semibold leading-[1.3] d:text-[17px]">{done ?? `${name} méritait-il de mourir ?`}</span>
      </Link>
      {!done && (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() => vote(true)}
            className="min-h-11 w-[54px] cursor-pointer bg-[#160611] font-label text-base tracking-[.06em] text-rose d:min-h-12 d:w-[120px] d:font-titre d:text-xl"
          >
            OUI
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => vote(false)}
            className="min-h-11 w-[54px] cursor-pointer border-2 border-[#160611] font-label text-base tracking-[.06em] text-[#160611] d:min-h-12 d:w-[120px] d:font-titre d:text-xl"
          >
            NON
          </button>
        </>
      )}
    </section>
  );
}
