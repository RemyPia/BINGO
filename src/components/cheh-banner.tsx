"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Stele } from "./stele";

function remaining(to: string) {
  const s = Math.max(0, Math.floor((new Date(to).getTime() - Date.now()) / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

/** Bandeau rose avec la photo du mort : « CHEH ! ⏳ [temps restant] — [Nom] méritait-il de mourir ? ». VOTER mène à la page du décès, où se fait le vote. */
export function ChehBanner({ eventId, name, photo, closesAt }: { eventId: string; name: string; photo: string | null; closesAt: string }) {
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => setLeft(remaining(closesAt));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [closesAt]);

  return (
    <Link href={`/deces/${eventId}`} className="group flex items-center gap-3 bg-rose p-3 text-[#160611] d:gap-6 d:px-6 d:py-[18px]">
      <Stele photo={photo} name={name} dead w={56} h={66} />
      <span className="flex min-w-0 flex-1 flex-col d:flex-row d:items-center d:gap-6">
        <span className="flex items-baseline gap-[7px] whitespace-nowrap d:flex-col d:items-start d:gap-0">
          <span className="font-titre text-[22px] uppercase leading-[1.05] d:text-[44px] d:leading-none">Cheh !</span>
          <span aria-label="Temps restant pour voter" className="font-label text-[13px] tracking-[.06em] d:text-[15px]" suppressHydrationWarning>
            ⏳ {left ?? "··:··:··"}
          </span>
        </span>
        <span className="block text-[13px] font-semibold leading-[1.3] d:text-[17px]">{name} méritait-il de mourir ?</span>
      </span>
      <span className="flex min-h-11 shrink-0 items-center justify-center bg-[#160611] px-3 font-titre text-base uppercase tracking-[.04em] text-rose transition-colors group-hover:bg-[#33101F] d:min-h-12 d:px-10 d:text-xl">
        Voter
      </span>
    </Link>
  );
}
