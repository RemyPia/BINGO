"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "@/app/(jeu)/admin/actions";

export interface BaremeData {
  ruleSetId: string;
  status: "draft" | "active" | "archived";
  basePoints: number;
  combineMode: "multiply" | "add";
  selectionCap: number | null;
  countdownPoints: number;
  countdownAddsToDeath: boolean;
  creveBonus: number;
  creveMalus: number;
  complicitePerPlayer: number;
  jeandoMaxPerList: number;
  chehThreshold: number;
  chehBase: "players" | "voters";
  chehBonusIncludesHolder: boolean;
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
  }[];
  criteria: {
    id: string;
    label: string;
    description: string | null;
    points: number;
    evaluation: string;
  }[];
  specials: {
    id: string;
    label: string;
    description: string | null;
    emoji: string | null;
    points: number;
  }[];
}

const TABS = ["Âge", "Circonst.", "Sélection", "Jokers", "Spécial"] as const;
const fr = (n: number | null) =>
  n === null ? "" : String(n).replace(".", ",");
/** « +5 », « −10 » en lecture ; la valeur brute dans un champ. */
const signedPrefix = (n: number, editable: boolean) => (!editable && n > 0 ? "+" : "");
const ageLabel = (min: number | null, max: number | null) =>
  min === null
    ? `Moins de ${(max ?? 0) + 1} ans`
    : max === null
      ? `${min} ans et plus`
      : `${min} à ${max} ans`;

function Row({
  label,
  hint,
  name,
  value,
  prefix = "×",
  editable,
}: {
  label: string;
  hint?: string | null;
  name: string;
  value: number | null;
  prefix?: string;
  editable: boolean;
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
      {editable ? (
        <label className="flex items-center gap-1 font-titre text-lg">
          <span aria-hidden="true">{prefix}</span>
          <span className="sr-only">{label}</span>
          <input
            name={name}
            defaultValue={fr(value)}
            inputMode={value !== null && value < 0 ? "text" : "decimal"}
            placeholder="?"
            className="champ h-10 min-h-0 w-16 px-2 text-center font-titre text-lg d:w-20 d:text-xl"
          />
        </label>
      ) : (
        <span
          className={`whitespace-nowrap font-titre text-lg d:text-2xl ${value === null ? "text-jaune" : ""}`}
        >
          {prefix}
          {value === null ? "[?]" : fr(value)}
        </span>
      )}
    </div>
  );
}

function Choice({
  name,
  value,
  options,
  editable,
}: {
  name: string;
  value: string;
  options: [string, string][];
  editable: boolean;
}) {
  const [current, setCurrent] = useState(value);
  return (
    <div className="flex gap-1.5 d:mx-4 d:gap-0" role="radiogroup">
      {options.map(([v, label]) => (
        <label
          key={v}
          className={`flex h-[38px] flex-1 items-center justify-center border font-label text-[13px] uppercase tracking-[.06em] d:h-[42px] d:font-titre d:text-base ${
            current === v
              ? "border-acide bg-acide text-[#0B1405] d:border-os d:bg-os"
              : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)] d:border-[rgba(236,230,214,.5)] d:bg-transparent"
          } ${editable ? "cursor-pointer" : ""}`}
        >
          <input
            type="radio"
            name={name}
            value={v}
            checked={current === v}
            disabled={!editable && current !== v}
            onChange={() => setCurrent(v)}
            className="sr-only"
          />
          {label}
        </label>
      ))}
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

export function Bareme({
  data,
  editable,
  save,
}: {
  data: BaremeData;
  editable: boolean;
  save?: (state: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const [tab, setTab] = useState(0);
  const [state, action, pending] = useActionState(
    save ?? (async () => undefined),
    undefined,
  );

  const content = (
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
                  name="base_points"
                  value={data.basePoints}
                  prefix=""
                  editable={editable}
                />
              </div>
            </Section>
            {/* Réglage réservé à l'écran Barème des admins : absent des Règles du jeu */}
            {save && (
              <Section title="Combinaison des multiplicateurs">
                <Choice
                  name="combine_mode"
                  value={data.combineMode}
                  options={[
                    ["multiply", "Multiplier"],
                    ["add", "Additionner"],
                  ]}
                  editable={editable}
                />
              </Section>
            )}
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
                    name={`bracket:${b.id}`}
                    value={b.multiplier}
                    editable={editable}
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
                  name="countdown_points"
                  value={data.countdownPoints}
                  prefix=""
                  editable={editable}
                />
              </div>
              {save && (
                <Choice
                  name="countdown_adds_to_death"
                  value={String(data.countdownAddsToDeath)}
                  options={[
                    ["true", "S'ajoute au décès"],
                    ["false", "Remplace le décès"],
                  ]}
                  editable={editable}
                />
              )}
            </Section>
            <Section title="Joker 😡 Crève, salaud.e !">
              <div className="glass">
                <Row label="S'il ou elle meurt" hint="Un.e candidat.e de ta liste" name="creve_bonus" value={data.creveBonus} prefix={signedPrefix(data.creveBonus, editable)} editable={editable} />
                <Row label="S'il ou elle finit l'année" name="creve_malus" value={data.creveMalus} prefix="" editable={editable} />
              </div>
            </Section>
            <Section title="Joker 🤝 Complicité">
              <div className="glass">
                <Row
                  label="Par joueur.se"
                  hint="Tu touches les mêmes points que le ou la titulaire, bonus et malus compris"
                  name="complicite_per_player"
                  value={data.complicitePerPlayer}
                  prefix=""
                  editable={editable}
                />
              </div>
            </Section>
            <Section title="Joker ¿ Syndrome Jeand'O" note="Les jokers sont posés en début de partie et ne peuvent plus être changés.">
              <div className="glass">
                <Row
                  label="Maximum par liste"
                  hint="Secret jusqu'au décès, puis les points ne comptent pas. Interdit sur un Bernadette ou une Complicité"
                  name="jeando_max_per_list"
                  value={data.jeandoMaxPerList}
                  prefix=""
                  editable={editable}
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
                    name={`special:${e.id}`}
                    value={e.points}
                    prefix={signedPrefix(e.points, editable)}
                    editable={editable}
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
                      name={`modifier:${m.id}`}
                      value={m.multiplier}
                      editable={editable}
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
                      name={`modifier:${m.id}`}
                      value={m.multiplier}
                      editable={editable}
                    />
                  ))}
                {save && (
                  <Row
                    label="Seuil de oui"
                    hint="Le Cheh passe strictement au-dessus"
                    name="cheh_threshold"
                    value={data.chehThreshold}
                    prefix=""
                    editable={editable}
                  />
                )}
              </div>
              {/* Réglages des admins : absents des Règles du jeu */}
              {save && (
                <>
                  <Choice
                    name="cheh_base"
                    value={data.chehBase}
                    options={[
                      ["players", "% des joueurs"],
                      ["voters", "% des votants"],
                    ]}
                    editable={editable}
                  />
                  <Choice
                    name="cheh_bonus_includes_holder"
                    value={String(data.chehBonusIncludesHolder)}
                    options={[
                      ["true", "+1 pour tous"],
                      ["false", "Sauf titulaires"],
                    ]}
                    editable={editable}
                  />
                </>
              )}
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
                    name={`criterion:${c.id}`}
                    value={c.points}
                    prefix={signedPrefix(c.points, editable)}
                    editable={editable}
                  />
                ))}
              </div>
            </Section>
            <Section title="Plafond">
              <div className="glass">
                <Row
                  label="Plafond des points de sélection"
                  hint={editable ? "Vide = pas de plafond" : null}
                  name="selection_cap"
                  value={data.selectionCap}
                  prefix=""
                  editable={editable}
                />
              </div>
            </Section>
          </div>
        </div>
      </div>

      {state?.error && (
        <p
          role="alert"
          className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm"
        >
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p
          role="status"
          className="border border-acide bg-[rgba(108,255,79,.1)] px-3 py-2 text-sm"
        >
          {state.ok}
        </p>
      )}
      {editable && (
        <button
          type="submit"
          className="btn btn-acide d:self-end"
          disabled={pending}
        >
          {pending ? "…" : "Enregistrer"}
        </button>
      )}
    </div>
  );

  if (!editable) return content;
  return (
    <form action={action}>
      <input type="hidden" name="rule_set_id" value={data.ruleSetId} />
      {content}
    </form>
  );
}
