"use client";

import { useEffect, useState, useTransition } from "react";
import { voteCheh } from "@/app/(jeu)/_actions/cheh";

function remaining(to: string) {
  const s = Math.max(0, Math.floor((new Date(to).getTime() - Date.now()) / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

/** Bloc Cheh de l'écran Décès : vote OUI / NON, jauge des votes avec le seuil (50 %). */
export function ChehVote({
  eventId,
  name,
  closesAt,
  myVote,
  yes,
  players,
  threshold,
}: {
  eventId: string;
  name: string;
  closesAt: string | null;
  myVote: boolean | null;
  yes: number;
  players: number;
  threshold: number;
}) {
  const [left, setLeft] = useState<string | null>(null);
  const [vote, setVote] = useState<boolean | null>(myVote);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [count, setCount] = useState(yes);
  useEffect(() => {
    if (!closesAt) return;
    const tick = () => setLeft(remaining(closesAt));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [closesAt]);
  const send = (v: boolean) =>
    start(async () => {
      const res = await voteCheh(eventId, v);
      if (res.error) setMsg(res.error);
      else {
        setVote(v);
        if (v) setCount((c) => c + 1);
      }
    });
  const pct = players ? Math.min(100, (count / players) * 100) : 0;
  const btn = "flex-1 min-h-11 cursor-pointer font-titre text-base uppercase tracking-[.04em] d:min-h-12 d:text-xl";

  return (
    <section aria-label="Vote Cheh" className="flex flex-col gap-2.5 bg-rose px-3.5 py-3 text-[#160611] d:gap-4 d:px-[22px] d:pb-[22px] d:pt-5">
      <div className="flex items-baseline gap-2">
        <span className="font-titre text-2xl uppercase leading-[1.05] d:text-[44px] d:leading-none">Cheh !</span>
        {closesAt ? (
          <span className="font-label text-[13px] uppercase tracking-[.06em] d:text-[15px]" suppressHydrationWarning>
            ⏳ {left ?? "··:··:··"}
          </span>
        ) : (
          <span className="font-label text-[13px] uppercase tracking-[.06em]">Vote clos</span>
        )}
      </div>
      <span className="text-sm font-semibold leading-[1.3] d:text-[17px]">{name} méritait-il de mourir ?</span>
      {closesAt && vote === null && (
        <div className="flex gap-2">
          <button type="button" disabled={pending} onClick={() => send(true)} className={`${btn} border-none bg-[#160611] text-rose`}>
            Oui
          </button>
          <button type="button" disabled={pending} onClick={() => send(false)} className={`${btn} border-2 border-[#160611] text-[#160611]`}>
            Non
          </button>
        </div>
      )}
      {vote !== null && <span className="font-label text-sm uppercase tracking-[.06em]">Ton vote : {vote ? "oui" : "non"} ✓</span>}
      {msg && <span className="text-sm font-semibold">{msg}</span>}
      <div className="flex flex-col gap-1">
        <div className="relative h-2 bg-[rgba(22,6,17,.25)]">
          <div className="h-2 bg-[#160611]" style={{ width: `${pct}%` }} />
          <span aria-hidden="true" className="absolute -bottom-[3px] -top-[3px] w-0.5 bg-os" style={{ left: `${threshold * 100}%` }} />
        </div>
        <span className="text-xs font-semibold d:text-[13px]">
          {count} oui sur {players} joueurs · bonus au-delà de {Math.round(threshold * 100)} %
        </span>
      </div>
    </section>
  );
}
