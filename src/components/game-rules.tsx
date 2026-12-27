"use client";

import type { ReactNode } from "react";
import { ageLabel, fr, type BaremeData } from "@/lib/bareme-data";
import { CHOICE_CODES, CRITERIA_GROUPS, explain, groupByCode } from "@/lib/explications";

/** « ×1,5 » ou « +3 PTS » : vert si ça rapporte, rose si ça coûte. */
function Value({ n, unit }: { n: number | null; unit: "mult" | "pts" }) {
  if (n === null) return <span className="shrink-0 font-titre text-lg text-jaune">[?]</span>;
  const neutral = unit === "mult" ? 1 : 0;
  return (
    <span className={`shrink-0 whitespace-nowrap font-titre text-lg leading-none ${n > neutral ? "text-acide" : n < neutral ? "text-rose" : "text-os"}`}>
      {unit === "mult" ? <span className="mr-0.5 font-sans text-base font-bold">×</span> : n > 0 ? "+" : ""}
      {fr(n)}
      {unit === "pts" && <span className="ml-1 font-label text-xs tracking-[.06em]">PTS</span>}
    </span>
  );
}

function Rule({ label, hint, children }: { label: string; hint?: string | null; children?: ReactNode }) {
  return (
    <li className="ligne flex items-center gap-4 px-3.5 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold leading-snug">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] leading-snug text-[#C9C3B6]">{hint.replace(/ ([:!?])/g, "\u00a0$1")}</span>}
      </span>
      {children}
    </li>
  );
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="border-t border-[rgba(120,140,220,.25)]">
      {title && <h4 className="label bg-[rgba(120,140,220,.1)] px-3.5 py-2 text-[13px] text-os">{title}</h4>}
      <ul>{children}</ul>
    </div>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="border-t border-[rgba(120,140,220,.25)] px-3.5 py-3 text-[13px] leading-snug text-[#C9C3B6]">{children}</p>
);

/** Section repliée : le titre et une phrase suffisent à savoir s'il faut l'ouvrir. */
function Section({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    <details className="glass group">
      <summary className="ligne-lien flex min-h-[60px] cursor-pointer list-none items-center gap-3 px-3.5 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <h3 className="titre !text-base">{title}</h3>
          <p className="mt-1 text-[13px] leading-snug text-[#C9C3B6]">{summary}</p>
        </div>
        <span aria-hidden="true" className="mr-1 h-2.5 w-2.5 shrink-0 -translate-y-0.5 rotate-45 border-b-2 border-r-2 border-os transition-transform group-open:translate-y-0.5 group-open:-rotate-[135deg]" />
      </summary>
      {children}
    </details>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <h2 className="label text-sm text-rose">{title}</h2>
    {children}
  </section>
);

/**
 * Règles du jeu, page « Règles du jeu » et bouton « Règles » de Ma liste : comment on marque, puis ce qui sert
 * à choisir, puis ce qui se joue ensuite. `wide` : les deux parties côte à côte en desktop (page entière).
 */
export function GameRules({ data, wide = false }: { data: BaremeData; wide?: boolean }) {
  const { basePoints, selectionCap } = data;
  const example = data.brackets.find((b) => (b.minAge ?? 0) <= 45 && (b.maxAge ?? 200) >= 45)?.multiplier;
  const sample = example == null ? "" : ` Mort à 45 ans : ${fr(basePoints)} × ${fr(example)} = ${fr(Math.round(basePoints * example * 100) / 100)} points.`;

  const byPoints = [...data.criteria].sort((a, b) => b.points - a.points);
  const circumstances = data.modifiers.filter((m) => !CHOICE_CODES.includes(m.code)).sort((a, b) => (b.multiplier ?? 0) - (a.multiplier ?? 0));
  type Choice = { id: string; code: string; label: string; description: string | null; params?: Record<string, number>; n: number | null; unit: "mult" | "pts" };
  const choices = CHOICE_CODES.flatMap((code): Choice[] => {
    const m = data.modifiers.find((x) => x.code === code);
    if (m) return [{ ...m, n: m.multiplier, unit: "mult" }];
    const e = data.specials.find((x) => x.code === code);
    return e ? [{ ...e, label: `${e.emoji ?? ""} ${e.label}`.trim(), n: e.points, unit: "pts" }] : [];
  });
  const modifierRow = (m: BaremeData["modifiers"][number]) => (
    <Rule key={m.id} label={m.label} hint={explain(m.code, m.params, m.description)}>
      <Value n={m.multiplier} unit="mult" />
    </Rule>
  );

  return (
    <div className={`flex flex-col gap-6 ${wide ? "d:grid d:grid-cols-2 d:items-start d:gap-x-7 d:gap-y-8" : ""}`}>
      <section className={`border border-rose bg-[rgba(255,63,164,.08)] ${wide ? "d:col-span-2" : ""}`}>
        <h2 className="titre px-3.5 pb-1 pt-3.5 !text-base">Comment on marque</h2>
        <ul>
          <Rule label="Un.e candidat.e de ta liste meurt" hint={`Ces points sont multipliés selon son âge et les circonstances.${sample}`}>
            <Value n={basePoints} unit="pts" />
          </Rule>
        </ul>
      </section>

      <Part title="Pour faire ta liste">
        <Section title="L'âge" summary="Plus ils et elles meurent jeunes, plus ça rapporte.">
          <Group>
            {data.brackets.map((b) => (
              <Rule key={b.id} label={ageLabel(b.minAge, b.maxAge)} hint={b.label}>
                <Value n={b.multiplier} unit="mult" />
              </Rule>
            ))}
          </Group>
          <Note>C&apos;est l&apos;âge au jour du décès qui compte.</Note>
        </Section>
        {data.categories.length > 0 && (
          <Section title={`Les ${data.categories.length} catégories`} summary="Pour chaque candidat.e de ta liste, tu choisis sa catégorie.">
            <ol>
              {data.categories.map((name, i) => (
                <li key={name} className="ligne flex items-center gap-3 px-3.5 py-2.5">
                  <span className="w-6 shrink-0 text-center font-titre text-lg leading-none text-gris">{i + 1}</span>
                  <span className="text-sm font-bold">{name}</span>
                </li>
              ))}
            </ol>
            <Note>Les catégories comptent pour les bonus Panel, Monomaniaque et Entresoi.</Note>
          </Section>
        )}
        <Section title="Qui tu choisis" summary="Un nom pris par d'autres rapporte moins, un.e proche rapporte plus.">
          <Group>
            {choices.map((c) => (
              <Rule key={c.id} label={c.label} hint={explain(c.code, c.params, c.description)}>
                <Value n={c.n} unit={c.unit} />
              </Rule>
            ))}
          </Group>
        </Section>
        <Section title="Les bonus de sélection" summary="Des points gagnés sans aucun décès, selon la composition de ta liste.">
          {groupByCode(byPoints, CRITERIA_GROUPS).map((g) => (
            <Group key={g.title} title={g.title}>
              {g.items.map((c) => (
                <Rule key={c.id} label={c.label} hint={explain(c.code, c.params, c.description)}>
                  <Value n={c.points} unit="pts" />
                </Rule>
              ))}
            </Group>
          ))}
          {selectionCap !== null && <Note>{fr(selectionCap)} points au maximum.</Note>}
        </Section>
      </Part>

      <Part title="Pendant la partie">
        <Section title="Les circonstances" summary="La façon de mourir multiplie ou réduit les points.">
          <Group title="Ça rapporte plus">{circumstances.filter((m) => (m.multiplier ?? 2) >= 1).map(modifierRow)}</Group>
          <Group title="Ça rapporte moins">{circumstances.filter((m) => (m.multiplier ?? 2) < 1).map(modifierRow)}</Group>
          <Note>Les bonus se combinent. Trou de la sécu et malus d&apos;âge : seul le plus pénalisant compte.</Note>
        </Section>
        <Section title="Les jokers" summary="À poser en début de partie, modifiables jusqu'à la date limite.">
          <Group title="Sur ta liste">
            <Rule label="⌚ Le Bernadette" hint="Tu paries sur la date du décès d'un.e candidat.e. Bon jour, celui du décès ou de l'annonce officielle : ces points s'ajoutent à ceux du décès">
              <Value n={data.countdownPoints} unit="pts" />
            </Rule>
            <Rule label="😡 Crève, salaud.e !" hint="Tu désignes un.e candidat.e de ta liste : tu gagnes s'il ou elle meurt, tu perds s'il ou elle finit l'année">
              <span className="flex shrink-0 flex-col items-end gap-1.5">
                <Value n={data.creveBonus} unit="pts" />
                <Value n={data.creveMalus} unit="pts" />
              </span>
            </Rule>
          </Group>
          <Group title="Sur la liste d'un.e autre">
            <Rule label={`🤝 Complicité (${data.complicitePerPlayer} par joueur.se)`} hint="Tu mises sur son ou sa candidat.e : en cas de décès, tu touches les mêmes points, bonus et malus compris" />
            <Rule
              label="¿ Syndrome Jeand'O"
              hint={`Tu maudis son ou sa candidat.e en secret : en cas de décès, l'autre ne touche pas les points. ${data.jeandoMaxPerList} au maximum par liste, interdit sur une Complicité ou un Crève, salaud.e !`}
            />
          </Group>
        </Section>
        <Section title="Les événements spéciaux" summary="Des points en plus à certains moments de l'année.">
          <Group>
            {data.specials
              .filter((e) => !CHOICE_CODES.includes(e.code))
              .map((e) => (
                <Rule key={e.id} label={`${e.emoji ?? ""} ${e.label}`.trim()} hint={explain(e.code, {}, e.description)}>
                  <Value n={e.points} unit="pts" />
                </Rule>
              ))}
          </Group>
          <Note>Les ex æquo gagnent tous. À égalité au classement : points de mort, puis nombre de morts, puis goal-average.</Note>
        </Section>
      </Part>
    </div>
  );
}
