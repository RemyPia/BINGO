"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { JokerBadge } from "@/components/carton";
import { Stele } from "@/components/stele";
import type { PlayerJoker } from "@/lib/carton";
import type { JokerType } from "@/lib/carton-types";
import { playJoker } from "./actions";

export interface Option {
  id: string;
  label: string;
  photo: string | null;
}
export interface TargetPlayer {
  id: string;
  label: string;
  candidates: Option[];
}

const fmt = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
const TITLES: Record<JokerType, string> = { countdown: "Compte à rebours", complicite: "Complicité", jeando: "Syndrome Jeand'O" };
const TEXTS: Record<JokerType, string> = {
  countdown: "Un candidat de ta liste, une date de décès prédite.",
  complicite: "Mise sur le candidat d'un autre joueur : s'il meurt, tu touches ses points aussi.",
  jeando: "Maudis le candidat d'un autre joueur : s'il meurt, ce joueur ne marque rien.",
};
const selectCls = "champ appearance-none pr-9";
const arrow = { backgroundImage: "linear-gradient(45deg,transparent 50%,#ECE6D6 50%),linear-gradient(135deg,#ECE6D6 50%,transparent 50%)", backgroundPosition: "calc(100% - 20px) 50%, calc(100% - 15px) 50%", backgroundSize: "5px 5px", backgroundRepeat: "no-repeat" };

function Card({ type, badge, children }: { type: JokerType; badge: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="glass flex flex-col gap-2.5 px-3.5 py-3 d:gap-4 d:px-6 d:pb-6 d:pt-[22px]">
      <div className="flex items-center justify-between gap-2.5 d:items-start">
        <span className="hidden d:block">
          <JokerBadge type={type} size={34} />
        </span>
        <h2 className="titre d:hidden">{TITLES[type]}</h2>
        {badge}
      </div>
      <h2 className="hidden font-titre text-[32px] uppercase leading-[1.05] tracking-[.02em] d:block">{TITLES[type]}</h2>
      {children}
    </section>
  );
}

const Tag = ({ children, tone }: { children: React.ReactNode; tone: "acide" | "os" | "jaune" }) => (
  <span
    className={`whitespace-nowrap px-2 py-[3px] font-label text-xs uppercase tracking-[.08em] ${
      tone === "acide" ? "border border-acide text-acide d:bg-acide d:text-[#0B1405]" : tone === "jaune" ? "border border-jaune text-jaune" : "border border-os text-os d:border-jaune d:text-jaune"
    }`}
  >
    {children}
  </span>
);

export function JokerCards({
  played,
  countdownPhoto,
  own,
  targets,
  countdownPoints,
  deadlines,
  season,
}: {
  played: PlayerJoker[];
  countdownPhoto: string | null;
  own: Option[];
  targets: TargetPlayer[];
  countdownPoints: number | null;
  deadlines: Record<JokerType, string | null>;
  season: { start: string; end: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<Partial<Record<JokerType, string>>>({});
  const [form, setForm] = useState<Record<string, string>>({});
  const [now] = useState(() => Date.now());
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const submit = (type: JokerType, sel: string, date?: string) =>
    start(async () => {
      const res = await playJoker(type, sel, date);
      setError((e) => ({ ...e, [type]: res.error }));
      if (!res.error) router.refresh();
    });
  const today = new Date().toISOString().slice(0, 10);

  const playedCard = (j: PlayerJoker, photo: string | null) => (
    <div className="flex items-center gap-3 d:border d:border-[rgba(120,140,220,.25)] d:px-3.5 d:py-3">
      <Stele photo={photo} name={j.name} w={40} h={46} />
      <span className="flex-1">
        <span className="block text-[15px] font-bold">{j.name}</span>
        <span className="text-[13px] text-gris">
          {j.type === "countdown"
            ? `Prédit le ${j.predictedDate ? fmt(j.predictedDate) : "?"}${countdownPoints !== null ? ` · ${countdownPoints} pts si c'est le bon jour` : ""}`
            : `chez ${j.targetPlayer ?? "?"}`}
        </span>
      </span>
    </div>
  );
  const err = (t: JokerType) =>
    error[t] && (
      <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
        {error[t]}
      </p>
    );
  const deadlineTag = (t: JokerType) => {
    const d = deadlines[t];
    if (!d) return null;
    return new Date(d).getTime() < now ? <Tag tone="os">Clos</Tag> : <Tag tone="os">Avant le {fmt(d)}</Tag>;
  };

  const cd = played.find((j) => j.type === "countdown");
  const targetCard = (type: "complicite" | "jeando") => {
    const j = played.find((p) => p.type === type);
    if (j) return <Card type={type} badge={<Tag tone="acide">Joué ✓</Tag>}>{playedCard(j, null)}</Card>;
    const closed = !!deadlines[type] && new Date(deadlines[type]!).getTime() < now;
    const player = targets.find((t) => t.id === form[`${type}-p`]);
    return (
      <Card type={type} badge={deadlineTag(type)}>
        <p className="text-sm leading-[1.4] d:text-[15px] d:leading-normal d:text-[#C9C3B6]">{TEXTS[type]}</p>
        {targets.length === 0 ? (
          <p className="text-[13px] text-gris">Les listes des autres joueurs seront visibles à la révélation.</p>
        ) : (
          <>
            <div className="flex gap-2 d:flex-col d:gap-4">
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
                Joueur
                <select className={selectCls} style={arrow} value={form[`${type}-p`] ?? ""} onChange={(e) => (set(`${type}-p`, e.target.value), set(`${type}-c`, ""))} disabled={closed}>
                  <option value="">Choisir</option>
                  {targets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
                Candidat
                <select className={selectCls} style={arrow} value={form[`${type}-c`] ?? ""} onChange={(e) => set(`${type}-c`, e.target.value)} disabled={closed || !player}>
                  <option value="">Choisir</option>
                  {player?.candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {err(type)}
            <button type="button" className="btn btn-rose" disabled={pending || closed || !form[`${type}-c`]} onClick={() => submit(type, form[`${type}-c`])}>
              Confirmer
            </button>
          </>
        )}
      </Card>
    );
  };

  return (
    <div className="flex flex-col gap-2.5 d:grid d:grid-cols-3 d:items-start d:gap-7">
      {cd ? (
        <Card type="countdown" badge={<Tag tone="acide">Posé ✓</Tag>}>
          <p className="hidden text-[15px] leading-normal text-[#C9C3B6] d:block">{TEXTS.countdown}</p>
          {playedCard(cd, countdownPhoto)}
        </Card>
      ) : (
        <Card type="countdown" badge={deadlineTag("countdown")}>
          <p className="text-sm leading-[1.4] d:text-[15px] d:leading-normal d:text-[#C9C3B6]">{TEXTS.countdown}</p>
          <div className="flex gap-2 d:flex-col d:gap-4">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
              Candidat
              <select className={selectCls} style={arrow} value={form["cd-c"] ?? ""} onChange={(e) => set("cd-c", e.target.value)}>
                <option value="">Choisir</option>
                {own.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
              Date
              <input type="date" className="champ" min={today > season.start ? today : season.start} max={season.end} value={form["cd-d"] ?? ""} onChange={(e) => set("cd-d", e.target.value)} />
            </label>
          </div>
          {err("countdown")}
          <button type="button" className="btn btn-rose" disabled={pending || !form["cd-c"] || !form["cd-d"]} onClick={() => submit("countdown", form["cd-c"], form["cd-d"])}>
            Confirmer
          </button>
        </Card>
      )}
      {targetCard("complicite")}
      {targetCard("jeando")}
    </div>
  );
}
