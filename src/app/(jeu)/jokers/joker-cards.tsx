"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { JokerBadge } from "@/components/carton";
import { JokerPoints, JokersTotal } from "@/components/joker-points";
import { Stele } from "@/components/stele";
import type { PlayerJoker } from "@/lib/carton";
import { fmtPts, JOKER_LABEL, type JokerType } from "@/lib/carton-types";
import { parisDay, parisLabel } from "@/lib/dates";
import { changeJoker, playJoker } from "./actions";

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

const fmt = (d: string) => parisLabel(d);
const TEXTS: Record<JokerType, string> = {
  countdown: "Un candidat de ta liste, une date de décès prédite.",
  creve: "Un candidat de ta liste : il meurt, tu gagnes ; il finit l'année, tu perds.",
  complicite: "Mise sur le candidat d'un autre joueur : s'il meurt, tu touches ses points aussi.",
  jeando: "Maudis en secret le candidat d'un autre joueur : s'il meurt, ce joueur ne marque rien. 3 au maximum par carton, jamais sur une Complicité ni un Crève, salaud.e !",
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
        <h2 className="titre d:hidden">{JOKER_LABEL[type]}</h2>
        {badge}
      </div>
      <h2 className="hidden font-titre text-[32px] uppercase leading-[1.05] tracking-[.02em] d:block">{JOKER_LABEL[type]}</h2>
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
  photos,
  own,
  targets,
  shielded,
  fullLists,
  rules,
  deadlines,
  jeandoOpensAt,
  season,
}: {
  played: PlayerJoker[];
  /** Photo de mes candidats, par sélection. */
  photos: Record<string, string | null>;
  own: Option[];
  targets: TargetPlayer[];
  /** Candidats qui portent une Complicité ou un Crève, salaud.e ! : interdits au Jeand'O. */
  shielded: string[];
  /** Joueurs dont la liste a déjà ses 3 Jeand'O : plus proposés au Jeand'O. */
  fullLists: string[];
  rules: { countdown: number; creveBonus: number; creveMalus: number; complicites: number };
  deadlines: Record<JokerType, string | null>;
  /** Le Jeand'O n'ouvre qu'après la clôture des Complicités. */
  jeandoOpensAt: string | null;
  season: { start: string; end: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<Partial<Record<JokerType, string>>>({});
  const [form, setForm] = useState<Record<string, string>>({});
  const [now] = useState(() => Date.now());
  /** Joker posé en cours de modification : un seul à la fois. */
  const [editing, setEditing] = useState<string | null>(null);
  const set = (patch: Record<string, string>) => setForm((f) => ({ ...f, ...patch }));
  const submit = (type: JokerType) =>
    start(async () => {
      const current = played.find((j) => j.id === editing && j.type === type);
      const res = current
        ? await changeJoker(current.id, type, form[`${type}-c`], form[`${type}-d`])
        : await playJoker(type, form[`${type}-c`], form[`${type}-d`]);
      setError((e) => ({ ...e, [type]: res.error }));
      if (!res.error) {
        clear(type);
        if (current) setEditing(null);
        router.refresh();
      }
    });
  const clear = (type: JokerType) => {
    set({ [`${type}-c`]: "", [`${type}-p`]: "", [`${type}-d`]: "" });
    setError((e) => ({ ...e, [type]: undefined }));
  };
  const edit = (j: PlayerJoker) => {
    setEditing(j.id);
    clear(j.type);
    set({ [`${j.type}-c`]: j.selectionId, [`${j.type}-p`]: j.targetPlayerId ?? "", [`${j.type}-d`]: j.predictedDate ?? "" });
  };
  const today = parisDay();
  const pts = (n: number) => `${n > 0 ? "+" : ""}${fmtPts(n)}`;

  const detail = (j: PlayerJoker) => {
    if (j.type === "countdown") return `Prédit le ${j.predictedDate ? fmt(j.predictedDate) : "?"} · ${fmtPts(rules.countdown)} pts si c'est le bon jour`;
    if (j.type === "creve") return `${pts(rules.creveBonus)} s'il meurt · ${pts(rules.creveMalus)} s'il finit l'année`;
    return `chez ${j.targetPlayer ?? "?"}${j.secret ? " · secret jusqu'à sa mort" : ""}`;
  };
  const playedCard = (j: PlayerJoker) => (
    <div key={j.id} className="flex items-center gap-3 d:border d:border-[rgba(120,140,220,.25)] d:px-3.5 d:py-3">
      <Stele photo={photos[j.selectionId] ?? null} name={j.name} w={40} h={46} />
      <span className="flex-1">
        <span className="block text-[15px] font-bold">{j.name}</span>
        <span className="text-[13px] text-gris">{detail(j)}</span>
      </span>
      {j.points !== null && <JokerPoints points={j.points} className="text-2xl" />}
      {canEdit(j) && (
        <button type="button" className="min-h-11 shrink-0 border border-rose bg-[rgba(255,63,164,.12)] px-3 font-titre text-base uppercase tracking-[.04em] text-rose" disabled={pending} onClick={() => edit(j)}>
          Modifier
        </button>
      )}
    </div>
  );
  const isClosed = (t: JokerType) => !!deadlines[t] && new Date(deadlines[t]!).getTime() < now;
  // Modifiable jusqu'à l'échéance, sauf si le pari est déjà joué (la base le revérifie)
  const canEdit = (j: PlayerJoker) =>
    !isClosed(j.type) &&
    !(j.type === "jeando" && jeandoOpensAt) &&
    !j.deathDate &&
    !(j.type === "countdown" && !!j.predictedDate && j.predictedDate <= today) &&
    (j.type === "countdown" || j.type === "creve" || targets.length > 0);
  const select = (label: string, key: string, options: { id: string; label: string }[], disabled: boolean, also: Record<string, string> = {}) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
      {label}
      <select className={selectCls} style={arrow} value={form[key] ?? ""} onChange={(e) => set({ [key]: e.target.value, ...also })} disabled={disabled}>
        <option value="">Choisir</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );

  const card = (type: JokerType, max: number) => {
    const mine = played.filter((j) => j.type === type);
    const onOwn = type === "countdown" || type === "creve";
    const notOpen = type === "jeando" && !!jeandoOpensAt;
    const disabled = isClosed(type) || notOpen;
    const full = mine.length >= max;
    const current = mine.find((j) => j.id === editing);
    const d = deadlines[type];
    const badge = full ? (
      <Tag tone="acide">{onOwn ? "Posé ✓" : "Joué ✓"}</Tag>
    ) : notOpen ? (
      <Tag tone="os">Après le {fmt(jeandoOpensAt!)}</Tag>
    ) : isClosed(type) ? (
      <Tag tone="os">Clos</Tag>
    ) : max > 1 ? (
      <Tag tone="os">
        {mine.length} / {max}
        {d ? ` · avant le ${fmt(d)}` : ""}
      </Tag>
    ) : d ? (
      <Tag tone="os">Avant le {fmt(d)}</Tag>
    ) : null;
    // Jeand'O : 3 au maximum par liste, jamais sur une Complicité ni un Crève, salaud.e !
    const players =
      type === "jeando" ? targets.filter((t) => (!fullLists.includes(t.id) || t.id === current?.targetPlayerId) && t.candidates.some((c) => !shielded.includes(c.id))) : targets;
    const player = players.find((t) => t.id === form[`${type}-p`]);
    const choices = (player?.candidates ?? []).filter((c) => type !== "jeando" || !shielded.includes(c.id));
    const ready = !!form[`${type}-c`] && (type !== "countdown" || !!form[`${type}-d`]);
    return (
      <Card type={type} badge={badge}>
        <p className={`text-sm leading-[1.4] d:block d:text-[15px] d:leading-normal d:text-[#C9C3B6] ${full ? "hidden" : ""}`}>{TEXTS[type]}</p>
        {mine.filter((j) => j !== current).map(playedCard)}
        {(!full || current) &&
          (!onOwn && targets.length === 0 ? (
            <p className="text-[13px] text-gris">Les listes des autres joueurs seront visibles à la révélation.</p>
          ) : (
            <>
              <div className="flex gap-2 d:gap-4">
                {onOwn ? (
                  select("Candidat", `${type}-c`, own, disabled)
                ) : (
                  <>
                    {select("Joueur", `${type}-p`, players, disabled, { [`${type}-c`]: "" })}
                    {select("Candidat", `${type}-c`, choices, disabled || !player)}
                  </>
                )}
                {type === "countdown" && (
                  <label className="flex min-w-0 flex-1 flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
                    Date
                    <input type="date" className="champ" min={today > season.start ? today : season.start} max={season.end} value={form["countdown-d"] ?? ""} onChange={(e) => set({ "countdown-d": e.target.value })} disabled={disabled} />
                  </label>
                )}
              </div>
              {error[type] && (
                <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
                  {error[type]}
                </p>
              )}
              {current ? (
                <div className="flex gap-2 d:gap-4">
                  <button type="button" className="btn btn-contour flex-1" disabled={pending} onClick={() => (clear(type), setEditing(null))}>
                    Annuler
                  </button>
                  <button type="button" className="btn btn-rose flex-1" disabled={pending || disabled || !ready} onClick={() => submit(type)}>
                    Enregistrer
                  </button>
                </div>
              ) : (
                <button type="button" className="btn btn-rose" disabled={pending || disabled || !ready} onClick={() => submit(type)}>
                  Confirmer
                </button>
              )}
            </>
          ))}
      </Card>
    );
  };

  return (
    <div className="flex flex-col gap-2.5 d:grid d:grid-cols-2 d:items-start d:gap-7">
      <JokersTotal jokers={played} className="d:col-span-2" />
      {card("countdown", 1)}
      {card("creve", 1)}
      {card("complicite", rules.complicites)}
      {card("jeando", 1)}
    </div>
  );
}
