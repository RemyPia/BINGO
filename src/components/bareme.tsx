"use client";

import { useState } from "react";

export interface BaremeData {
  basePoints: number;
  selectionCap: number | null;
  countdownPoints: number;
  creveBonus: number;
  creveMalus: number;
  complicitePerPlayer: number;
  jeandoMaxPerList: number;
  brackets: {
    id: string;
    label: string;
    minAge: number | null;
    maxAge: number | null;
    multiplier: number | null;
  }[];
  modifiers: {
    id: string;
    code: string;
    label: string;
    description: string | null;
    multiplier: number | null;
    source: string;
    params: Record<string, number>;
  }[];
  criteria: {
    id: string;
    code: string;
    label: string;
    description: string | null;
    points: number;
    evaluation: string;
    params: Record<string, number>;
  }[];
  specials: {
    id: string;
    code: string;
    label: string;
    description: string | null;
    emoji: string | null;
    points: number;
  }[];
}

const TABS = ["Âge", "Circonst.", "Sélection", "Jokers", "Spécial"] as const;
export const fr = (n: number | null) =>
  n === null ? "" : String(n).replace(".", ",");
/** « +5 », « -10 ». */
const signedPrefix = (n: number) => (n > 0 ? "+" : "");
export const ageLabel = (min: number | null, max: number | null) =>
  min === null
    ? `Moins de ${(max ?? 0) + 1} ans`
    : max === null
      ? `${min} ans et plus`
      : `${min} à ${max} ans`;

function Row({
  label,
  hint,
  value,
  prefix = "×",
}: {
  label: string;
  hint?: string | null;
  value: number | null;
  prefix?: string;
}) {
  return (
    <div className="ligne flex min-h-12 items-center gap-2.5 px-3 py-1.5 d:min-h-[59px] d:px-4">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold d:text-[15px]">{label}</span>
        {hint && (
          <span className="text-xs leading-tight text-gris d:text-[13px]">
            {hint}
          </span>
        )}
      </span>
      <span
        className={`whitespace-nowrap font-titre text-lg d:text-2xl ${value === null ? "text-jaune" : ""}`}
      >
        {prefix}
        {value === null ? "[?]" : fr(value)}
      </span>
    </div>
  );
}

function Section({
  title,
  children,
  note,
}: {
  title: string;
  children: React.ReactNode;
  note?: string;
}) {
  return (
    <section className="flex flex-col gap-2 d:glass d:gap-3 d:pb-4 d:pt-[18px] d:[&_.glass]:border-0 d:[&_.glass]:bg-transparent">
      <h2 className="titre d:px-4 d:text-[22px]">{title}</h2>
      {children}
      {note && (
        <p className="text-[13px] leading-normal text-gris d:border-t d:border-[rgba(120,140,220,.18)] d:px-4 d:pt-4">
          {note}
        </p>
      )}
    </section>
  );
}

/** Barème de la saison en lecture seule (Règles du jeu). Ses valeurs se changent par migration SQL. */
export function Bareme({ data }: { data: BaremeData }) {
  const [tab, setTab] = useState(0);

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Barème" className="flex gap-1.5 d:hidden">
        {TABS.map((t, i) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === i}
            onClick={() => setTab(i)}
            className={`h-[34px] flex-auto border px-1 font-label text-[13px] uppercase tracking-[.03em] ${
              tab === i
                ? "border-rose bg-rose text-[#0B0E26]"
                : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)]"
            }`}
          >
            {t}
          </button>
        ))}
      </nav>

      <div className="flex flex-col gap-4 d:grid d:grid-cols-2 d:items-start d:gap-7">
        <div className="flex flex-col gap-4 d:gap-7">
          <div
            className={`${tab === 0 ? "flex" : "hidden"} flex-col gap-4 d:flex d:gap-7`}
          >
            <Section title="Points par décès">
              <div className="glass">
                <Row
                  label="Base"
                  hint="Avant multiplicateurs"
                  value={data.basePoints}
                  prefix=""
                />
              </div>
            </Section>
            <Section
              title="Tranches d'âge au décès"
              note="Une seule tranche s'applique : celle de l'âge au jour du décès."
            >
              <div className="glass">
                {data.brackets.map((b) => (
                  <Row
                    key={b.id}
                    label={b.label}
                    hint={ageLabel(b.minAge, b.maxAge)}
                    value={b.multiplier}
                  />
                ))}
              </div>
            </Section>
          </div>

          <div
            className={`${tab === 3 ? "flex" : "hidden"} flex-col gap-4 d:flex d:gap-7`}
          >
            <Section
              title="Joker ⌚ Le Bernadette"
            >
              <div className="glass">
                <Row
                  label="Date exacte"
                  hint="Un.e candidat.e de ta liste, au jour réel du décès ou de l'annonce officielle"
                  value={data.countdownPoints}
                  prefix=""
                />
              </div>
            </Section>
            <Section title="Joker 😡 Crève, salaud.e !">
              <div className="glass">
                <Row label="S'il ou elle meurt" hint="Un.e candidat.e de ta liste" value={data.creveBonus} prefix={signedPrefix(data.creveBonus)} />
                <Row label="S'il ou elle finit l'année" value={data.creveMalus} prefix="" />
              </div>
            </Section>
            <Section title="Joker 🤝 Complicité">
              <div className="glass">
                <Row
                  label="Par joueur.se"
                  hint="Tu touches les mêmes points que le ou la titulaire, bonus et malus compris"
                  value={data.complicitePerPlayer}
                  prefix=""
                />
              </div>
            </Section>
            <Section title="Joker ¿ Syndrome Jeand'O" note="Les jokers sont posés en début de partie et ne peuvent plus être changés.">
              <div className="glass">
                <Row
                  label="Maximum par liste"
                  hint="Secret jusqu'au décès, puis les points ne comptent pas. Interdit sur un Bernadette ou une Complicité"
                  value={data.jeandoMaxPerList}
                  prefix=""
                />
              </div>
            </Section>
          </div>

          <div className={`${tab === 4 ? "flex" : "hidden"} flex-col gap-4 d:flex d:gap-7`}>
            <Section title="Événements spéciaux" note="Les ex æquo gagnent tous. À égalité au classement : points de mort, puis nombre de morts, puis goal-average.">
              <div className="glass">
                {data.specials.map((e) => (
                  <Row
                    key={e.id}
                    label={`${e.emoji ?? ""} ${e.label}`.trim()}
                    hint={e.description}
                    value={e.points}
                    prefix={signedPrefix(e.points)}
                  />
                ))}
              </div>
            </Section>
          </div>
        </div>
        <div className="flex flex-col gap-4 d:gap-7">
          <div
            className={`${tab === 1 ? "flex" : "hidden"} flex-col gap-4 d:flex d:gap-7`}
          >
            <Section
              title="Circonstances"
              note="Les bonus se combinent. Malus d'âge et Trou de la sécu : seul le plus pénalisant compte. L'évidence même et Normie se combinent avec eux."
            >
              <div className="glass">
                {data.modifiers
                  .filter((m) => m.code !== "cheh")
                  .map((m) => (
                    <Row
                      key={m.id}
                      label={m.label}
                      hint={m.description}
                      value={m.multiplier}
                    />
                  ))}
              </div>
            </Section>
            <Section title="Cheh">
              <div className="glass">
                {data.modifiers
                  .filter((m) => m.code === "cheh")
                  .map((m) => (
                    <Row
                      key={m.id}
                      label={m.label}
                      hint={m.description}
                      value={m.multiplier}
                    />
                  ))}
              </div>
            </Section>
          </div>

          <div
            className={`${tab === 2 ? "flex" : "hidden"} flex-col gap-4 d:flex d:gap-7`}
          >
            <Section title="Points de sélection">
              <div className="glass">
                {data.criteria.map((c) => (
                  <Row
                    key={c.id}
                    label={c.label}
                    hint={c.description}
                    value={c.points}
                    prefix={signedPrefix(c.points)}
                  />
                ))}
              </div>
            </Section>
            <Section title="Plafond">
              <div className="glass">
                <Row
                  label="Plafond des points de sélection"
                  value={data.selectionCap}
                  prefix=""
                />
              </div>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
