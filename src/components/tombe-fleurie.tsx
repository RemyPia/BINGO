"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { deposerFleur, lireFleurs } from "@/app/(jeu)/_actions/fleurs";
import type { DernierParti } from "@/lib/accueil";
import { FLEUR_CODES, FLEURS, placerFleurs, TIGE, type FleurCode } from "@/lib/fleurs";
import { PierreTombale } from "./candidate-panel";

function Fleur({ code }: { code: FleurCode }) {
  return (
    <>
      <path d={TIGE} fill="none" stroke="#3E8F4A" strokeWidth="2.4" strokeLinecap="round" />
      {FLEURS[code].traits.map((t) => (
        <path key={t.d} d={t.d} fill={t.fill} />
      ))}
    </>
  );
}

/** Cimetière de nuit : la tombe, et les fleurs devant. La scène fait 390 × 500, dessinée plus large pour couvrir les côtés. */
export function SceneTombe({ last, autres, mienne, coup }: { last: DernierParti; autres: FleurCode[]; mienne: FleurCode | null; coup: number }) {
  const total = autres.length + (mienne ? 1 : 0);
  return (
    <div className="scene-tombe relative overflow-hidden bg-[#0A0F33]">
      <div className="scene-tombe-cadre absolute bottom-0 left-1/2 h-[500px] w-[720px]">
        <svg aria-hidden="true" width="720" height="500" viewBox="-165 0 720 500" className="absolute inset-0">
          <defs>
            <linearGradient id="nuit-tombe" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0A0F33" />
              <stop offset=".62" stopColor="#1D2B6E" />
              <stop offset=".7" stopColor="#2A3B86" />
            </linearGradient>
            <mask id="lune-tombe">
              <circle cx="66" cy="74" r="26" fill="#fff" />
              <circle cx="77" cy="67" r="23" fill="#000" />
            </mask>
          </defs>
          <rect x="-165" width="720" height="500" fill="url(#nuit-tombe)" />
          <circle cx="66" cy="74" r="26" fill="#ECE6D6" mask="url(#lune-tombe)" />
          <g fill="#ECE6D6">
            {[[24, 150, 1.2], [120, 38, 1.3], [178, 22, 1], [262, 34, 1.4], [318, 96, 1.1], [362, 160, 1.3], [44, 214, 1], [-20, 60, 1.2], [412, 70, 1.2]].map(([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
            ))}
          </g>
          <path d="M-165 345V250l14 -30 14 30 12 -52 12 52 14 -26 14 26 12 -44 12 44 14 -30 14 30 10 -20 12 20 11 -12 9 -34 9 34 8 -52 11 52 8 -28 9 28 10 -46 10 46 12 -22V345Z" fill="#070A1E" />
          <path d="M555 345V240l-14 -34 -14 34 -12 -48 -12 48 -14 -26 -14 26 -12 -50 -12 50 -14 -28 -14 28 -12 -18 -13 28 -10 -40 -10 40 -9 -28 -9 28 -9 -56 -12 56 -8 -24 -9 24 -14 -18V345Z" fill="#070A1E" />
          <path d="M-165 362C-60 344 70 312 195 312S450 344 555 362V500H-165Z" fill="#17331F" />
          <path d="M-165 384C-20 340 410 340 555 384V500H-165Z" fill="#1D4027" />
          <ellipse cx="195" cy="352" rx="150" ry="13" fill="rgba(3,8,10,.5)" />
        </svg>
        <div className="absolute left-1/2 top-[92px] -translate-x-1/2">
          <PierreTombale name={last.name} photo={last.photo} birthDate={last.birthDate} deathDate={last.deathDate} age={last.age} />
        </div>
        <svg role="img" aria-label={total ? `${total} fleur${total > 1 ? "s" : ""} devant la tombe` : "Aucune fleur devant la tombe"} width="720" height="500" viewBox="-165 0 720 500" className="absolute inset-0">
          {placerFleurs(autres).map((f) => (
            <g key={f.id} transform={`translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) rotate(${f.angle.toFixed(1)}) scale(${f.scale.toFixed(2)})`}>
              <Fleur code={f.code} />
            </g>
          ))}
          {mienne && (
            <g transform="translate(195 490) scale(1.5)">
              {/* Nouvelle clé à chaque dépôt : la fleur retombe */}
              <g key={coup} className={coup ? "fleur-tombe" : undefined}>
                <Fleur code={mienne} />
              </g>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

/** « Dernier parti » : la tombe, où chaque joueur dépose une fleur visible par tous. À monter à l'ouverture du panneau. */
export function TombeFleurie({ last }: { last: DernierParti }) {
  const [autres, setAutres] = useState<FleurCode[]>([]);
  const [mienne, setMienne] = useState<FleurCode | null>(null);
  const [etat, setEtat] = useState<"attente" | "pret" | "indisponible">("attente");
  const [coup, setCoup] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const enregistree = useRef<FleurCode | null>(null);

  useEffect(() => {
    let ferme = false;
    lireFleurs(last.eventId)
      .catch(() => null)
      .then((r) => {
        if (ferme) return;
        if (!r) return setEtat("indisponible");
        setAutres(r.autres);
        setMienne(r.mienne);
        enregistree.current = r.mienne;
        setEtat("pret");
      });
    return () => {
      ferme = true;
    };
  }, [last.eventId]);

  const poser = (code: FleurCode) => {
    if (code === mienne) return;
    setMsg(null);
    setMienne(code);
    setCoup((c) => c + 1);
    start(async () => {
      const res = await deposerFleur(last.eventId, code).catch(() => ({ error: "Ta fleur n'a pas été posée. Réessaie." }));
      if (res.error) {
        setMienne(enregistree.current);
        setMsg(res.error);
      } else enregistree.current = code;
    });
  };

  const total = autres.length + (mienne ? 1 : 0);
  return (
    <div className="flex flex-col">
      <div className="-mx-5 -mt-[18px] d:-mx-8 d:-mt-7">
        <SceneTombe last={last} autres={autres} mienne={mienne} coup={coup} />
      </div>
      <div className="flex items-baseline justify-between gap-3 pt-4">
        <h2 className={`font-titre text-base uppercase leading-[1.1] ${mienne ? "text-acide" : ""}`}>{mienne ? "Ta fleur est posée ✓" : "Dépose une fleur"}</h2>
        {etat === "pret" && (
          <span aria-live="polite" className="whitespace-nowrap font-label text-[13px] uppercase tracking-[.06em] text-gris">
            {total === 0 ? "Aucune fleur" : `${total} fleur${total > 1 ? "s" : ""}`}
          </span>
        )}
      </div>
      {etat === "indisponible" ? (
        <p role="status" className="pt-3 text-sm text-gris">
          Les fleurs sont indisponibles pour le moment.
        </p>
      ) : (
        <div className="grid grid-cols-5 gap-1.5 pt-3.5">
          {FLEUR_CODES.map((code) => (
            <button
              key={code}
              type="button"
              disabled={etat !== "pret" || pending}
              aria-pressed={code === mienne}
              onClick={() => poser(code)}
              className={`flex h-[98px] min-w-0 cursor-pointer flex-col items-center justify-between border pb-2 pt-1.5 hover:border-os disabled:cursor-default ${
                code === mienne ? "border-rose bg-[rgba(255,63,164,.22)]" : "border-[rgba(120,140,220,.45)] bg-[rgba(8,11,32,.62)]"
              } ${etat === "attente" ? "opacity-50" : ""}`}
            >
              <svg aria-hidden="true" width="44" height="62" viewBox="-20 -58 40 60">
                <Fleur code={code} />
              </svg>
              <span className="whitespace-nowrap font-label text-[10px] uppercase leading-none">{FLEURS[code].nom}</span>
            </button>
          ))}
        </div>
      )}
      {msg && (
        <p role="alert" className="pt-3 text-sm font-semibold text-rose">
          {msg}
        </p>
      )}
      <Link href={`/deces/${last.eventId}`} className="btn btn-contour mt-[18px] w-full">
        Détail du décès
      </Link>
    </div>
  );
}
