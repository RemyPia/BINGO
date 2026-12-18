"use client";

import { useState, useTransition, type ReactNode } from "react";
import { GameRules } from "@/components/game-rules";
import { LogoMenu } from "@/components/menu";
import { ageLabel, fr, type BaremeData } from "@/lib/bareme-data";
import { finishOnboarding } from "./actions";

const Point = ({ children }: { children: ReactNode }) => (
  <li className="flex gap-3 text-[15px] leading-snug">
    <span aria-hidden="true" className="mt-[7px] h-2 w-2 shrink-0 rotate-45 bg-rose" />
    <span>{children}</span>
  </li>
);

const Big = ({ value, unit, children }: { value: string; unit: string; children: ReactNode }) => (
  <div className="glass flex items-center gap-4 px-4 py-3.5">
    <span className="font-titre text-[44px] leading-none text-acide">
      {value}
      <span className="ml-1 font-label text-sm tracking-[.06em]">{unit}</span>
    </span>
    <span className="text-sm leading-snug text-[#C9C3B6]">{children}</span>
  </div>
);

/**
 * Les règles en 4 écrans, avant de composer sa première liste. Les nombres viennent du barème de la saison :
 * un changement de barème se répercute ici sans toucher au texte.
 */
export function Onboarding({ pseudo, year, data, again }: { pseudo: string; year: number | null; data: BaremeData | null; again: boolean }) {
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const finish = () => start(() => finishOnboarding(again));

  const zombie = data?.criteria.find((c) => c.code === "zombie");
  const evidence = data?.modifiers.find((m) => m.code === "evidence");
  const bonuses = [...(data?.criteria ?? [])].filter((c) => c.points > 0).sort((a, b) => b.points - a.points);
  const bestBonuses = bonuses.slice(0, 3);

  const steps: { title: string; body: ReactNode }[] = [
    {
      title: again ? "Le principe" : `Bienvenue, ${pseudo}`,
      body: (
        <>
          <p className="text-[15px] leading-snug">
            Le Bingo de la Mort, c&apos;est un pari sur l&apos;année {year ?? "qui vient"}. Tu choisis <b>20 personnalités</b>. Chaque fois que l&apos;une
            d&apos;elles meurt pendant la saison, tu marques des points.
          </p>
          {data && (
            <Big value={fr(data.basePoints)} unit="PTS">
              par décès, multipliés ensuite selon l&apos;âge et les circonstances de la mort.
            </Big>
          )}
          <p className="text-[15px] leading-snug text-[#C9C3B6]">À la fin de l&apos;année, celui ou celle qui a le plus de points gagne.</p>
        </>
      ),
    },
    {
      title: "L'âge fait tout",
      body: (
        <>
          <p className="text-[15px] leading-snug">Plus ils et elles meurent jeunes, plus ça rapporte. C&apos;est l&apos;âge au jour du décès qui compte.</p>
          {data && (
            <ul className="glass">
              {data.brackets.map((b) => (
                <li key={b.id} className="ligne flex items-center justify-between gap-3 px-3.5 py-2">
                  <span className="text-sm">
                    <b>{ageLabel(b.minAge, b.maxAge)}</b>
                    <span className="text-gris"> · {b.label}</span>
                  </span>
                  <span className={`font-titre text-lg leading-none ${(b.multiplier ?? 1) > 1 ? "text-acide" : (b.multiplier ?? 1) < 1 ? "text-rose" : "text-os"}`}>
                    ×{fr(b.multiplier ?? 1)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ),
    },
    {
      title: "Ta liste",
      body: (
        <ul className="flex flex-col gap-3">
          <Point>Tu ajoutes tes 20 candidats l&apos;un après l&apos;autre. Tu peux en changer tant que tu n&apos;as pas soumis ta liste.</Point>
          <Point>
            Pour chacun, tu choisis <b>sa catégorie</b> dans la liste déroulante. S&apos;il a deux nationalités, tu choisis <b>celle qui compte</b>.
          </Point>
          {bestBonuses.length > 0 && (
            <Point>
              Ta composition rapporte des bonus, même sans aucun mort : {bestBonuses.map((c) => `${c.label} (+${fr(c.points)})`).join(", ")}… Tu suis leur
              avancement sous ta liste.
            </Point>
          )}
          {evidence?.multiplier != null && evidence.multiplier < 1 && (
            <Point>Un nom choisi par plusieurs joueurs rapporte moins : sors des sentiers battus.</Point>
          )}
          {zombie && zombie.points < 0 && (
            <Point>
              Vérifie qu&apos;ils sont encore en vie : un candidat déjà mort te coûte {fr(-zombie.points)} point{-zombie.points > 1 ? "s" : ""}.
            </Point>
          )}
        </ul>
      ),
    },
    {
      title: "Et ensuite",
      body: (
        <>
          <ul className="flex flex-col gap-3">
            <Point>Tu soumets ta liste, un admin la valide.</Point>
            <Point>
              Ta <b>planche de bingo</b> est alors tirée au hasard : tes 20 candidats sur une grille. Une ligne complète, c&apos;est une quine.
            </Point>
            <Point>Les jokers, le classement, les stats et les listes des autres joueurs s&apos;ouvrent à ce moment-là.</Point>
          </ul>
          {data && (
            <details className="group">
              <summary className="ligne-lien flex min-h-11 cursor-pointer list-none items-center gap-2 font-label text-sm uppercase tracking-[.08em] text-gris hover:text-os [&::-webkit-details-marker]:hidden">
                <span aria-hidden="true" className="transition-transform group-open:rotate-90">
                  ›
                </span>
                Toutes les règles
              </summary>
              <div className="pt-3">
                <GameRules data={data} />
              </div>
            </details>
          )}
        </>
      ),
    },
  ];

  const last = step === steps.length - 1;
  const current = steps[step];

  return (
    <main className="flex min-h-dvh flex-col px-5 pb-8 pt-6 d:items-center d:justify-center d:px-12 d:py-12">
      <div className="flex w-full flex-1 flex-col gap-6 d:max-w-[560px] d:flex-none">
        <div className="flex items-center justify-between gap-4">
          <LogoMenu compact />
          {!last && (
            <button type="button" onClick={finish} disabled={pending} className="min-h-11 px-1 font-label text-sm uppercase tracking-[.08em] text-gris hover:text-os">
              Passer
            </button>
          )}
        </div>

        <ol aria-label={`Étape ${step + 1} sur ${steps.length}`} className="flex gap-1.5">
          {steps.map((s, i) => (
            <li key={s.title} className={`h-1.5 flex-1 ${i <= step ? "bg-rose" : "bg-[rgba(236,230,214,.15)]"}`} />
          ))}
        </ol>

        <section key={step} aria-live="polite" className="flex flex-1 flex-col gap-4 d:flex-none">
          <h1 className="titre-ecran !text-[28px] d:!text-[36px]">{current.title}</h1>
          {current.body}
          {!data && step === 0 && <p className="text-sm text-gris">Le barème de la saison n&apos;est pas encore en ligne.</p>}
        </section>

        <div className="flex gap-2.5">
          {step > 0 && (
            <button type="button" className="btn btn-contour flex-1" onClick={() => setStep(step - 1)} disabled={pending}>
              Retour
            </button>
          )}
          {last ? (
            <button type="button" className="btn btn-rose flex-[2]" onClick={finish} disabled={pending}>
              {again ? "Retour aux règles" : "Composer ma liste"}
            </button>
          ) : (
            <button type="button" className="btn btn-rose flex-[2]" onClick={() => setStep(step + 1)}>
              Suivant
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
