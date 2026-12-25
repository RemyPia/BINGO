"use client";

import { useState } from "react";
import { DeadPanelContent } from "@/components/candidate-panel";
import { Sheet } from "@/components/sheet";
import { Stele } from "@/components/stele";
import { fmtPts, type PlayerChip } from "@/lib/carton-types";

export interface HofDeath {
  id: string;
  name: string;
  photo: string | null;
  /** Absent de la base : pas de page du décès, la fiche mène à Wikipédia. */
  wiki?: string;
  /** null : inconnue. */
  birthDate: string | null;
  description: string | null;
  /** Joueurs qui l'avaient ; vide tant que les listes sont secrètes. */
  chips: PlayerChip[];
  /** null : naissance inconnue. */
  age: number | null;
  /** AAAA-MM-JJ */
  date: string;
  pickers: number;
  /** Cité : points gagnés par les joueurs. Non cité : points perdus (base × tranche d'âge). */
  points: number;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const SHORT = ["Janv", "Fév", "Mars", "Avr", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;
const dayLabel = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const ageDay = (d: HofDeath) => `${d.age === null ? "Âge inconnu" : `${d.age} ans`} · ${dayLabel(d.date)}`;

function GroupHead({ left, right, color }: { left: string; right: string; color: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-0.5 pb-2 font-label text-[13px] uppercase tracking-[.08em]">
      <h3 style={{ color }}>{left}</h3>
      <span style={{ color }}>{right}</span>
    </div>
  );
}

function CitedRow({ d, onOpen }: { d: HofDeath; onOpen: () => void }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={onOpen} className="ligne-lien flex min-h-16 w-full cursor-pointer items-center gap-3 border-b border-[rgba(120,140,220,.16)] px-3.5 text-left last:border-b-0">
      <Stele photo={d.photo} name={d.name} dead w={40} h={47} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold">{d.name}</span>
        <span className="block text-[13px] text-gris">
          {ageDay(d)}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
        <b className="font-titre text-2xl font-normal leading-none text-acide">+{fmtPts(d.points)}</b>
        <span className="font-label text-[11px] uppercase tracking-[.06em] text-gris">{plural(d.pickers, "joueur")}</span>
      </span>
    </button>
  );
}

/** `lost` : faux avant la saison, aucun point en jeu. */
function LostRow({ d, lost = true, onOpen }: { d: HofDeath; lost?: boolean; onOpen: () => void }) {
  const cls = "ligne-lien flex min-h-[50px] w-full cursor-pointer items-center gap-3 border-b border-[rgba(120,140,220,.16)] px-3.5 text-left text-[#C9C3B6] last:border-b-0";
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{d.name}</span>
        <span className="block text-[13px] text-[#8F8A9E]">{ageDay(d)}</span>
      </span>
      {lost && (
        <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
          <b className="font-titre text-xl font-normal leading-none text-rose">{fmtPts(d.points)}</b>
          <span className="font-label text-[11px] uppercase tracking-[.06em] text-gris">pts</span>
        </span>
      )}
    </>
  );
  return (
    <button type="button" aria-haspopup="dialog" onClick={onOpen} className={cls}>
      {content}
    </button>
  );
}

/** Mort en décembre, juste avant la saison : aucun point en jeu. */
function BeforeRow({ d, showPickers, onOpen }: { d: HofDeath; showPickers: boolean; onOpen: () => void }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={onOpen} className="ligne-lien flex min-h-16 w-full cursor-pointer items-center gap-3 border-b border-[rgba(120,140,220,.16)] px-3.5 text-left last:border-b-0">
      <Stele photo={d.photo} name={d.name} dead w={40} h={47} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold">{d.name}</span>
        <span className="block text-[13px] text-gris">
          {ageDay(d)}
        </span>
      </span>
      {showPickers && d.pickers > 0 && <span className="label shrink-0 text-[13px]">{plural(d.pickers, "joueur")}</span>}
    </button>
  );
}

/** Bilan de la saison : morts, cités, points perdus. */
export function HofSummary({ deaths, className = "" }: { deaths: HofDeath[]; className?: string }) {
  const items = [
    { n: String(deaths.length), l: "Morts", c: "" },
    { n: String(deaths.filter((d) => d.pickers > 0).length), l: "Cités", c: "text-acide" },
    { n: fmtPts(deaths.filter((d) => d.pickers === 0).reduce((s, d) => s + d.points, 0)), l: "Pts perdus", c: "text-rose" },
  ];
  return (
    <section aria-label="Bilan de la saison" className={`glass grid-cols-3 ${className}`}>
      {items.map((k, i) => (
        <div key={k.l} className={`flex flex-col items-center justify-center gap-1 px-1 py-3 text-center ${i ? "border-l border-[rgba(120,140,220,.2)]" : ""}`}>
          <span className={`font-titre text-[30px] leading-none ${k.c}`}>{k.n}</span>
          <span className="label">{k.l}</span>
        </div>
      ))}
    </section>
  );
}

/**
 * 12 mois (un seul affiché à la fois) et, pour le mois choisi, les cités puis ceux que personne n'avait.
 * `before` : morts de décembre, juste avant la saison (mois -1, hors bilan) ; absent = pas de case.
 * `showPickers` : faux tant que les listes sont secrètes (le compte serait faux).
 * `lastMonth` : dernier mois ouvert (les suivants sont à venir) ; `initial` : mois affiché d'abord.
 */
export function HallOfFame({
  year,
  deaths,
  before,
  showPickers,
  lastMonth,
  initial,
}: {
  year: number;
  deaths: HofDeath[];
  before?: HofDeath[];
  showPickers: boolean;
  lastMonth: number;
  initial: number;
}) {
  const [month, setMonth] = useState(initial);
  const [open, setOpen] = useState<HofDeath | null>(null);
  const isBefore = month === -1;
  const name = MONTHS[isBefore ? 11 : month];
  const list = (isBefore ? (before ?? []) : deaths.filter((d) => Number(d.date.slice(5, 7)) - 1 === month)).toSorted(
    // Décembre : ceux de la base d'abord
    (a, b) => (isBefore ? Number(!!a.wiki) - Number(!!b.wiki) : 0) || b.date.localeCompare(a.date),
  );
  const won = list.filter((d) => d.pickers > 0);
  const missed = list.filter((d) => d.pickers === 0);

  return (
    <div className="flex flex-col gap-4 d:gap-6">

      <nav aria-label="Mois" className={`grid grid-cols-6 gap-1 d:gap-1.5 ${before ? "d:grid-cols-13" : "d:grid-cols-12"}`}>
        {before && (
          <button
            type="button"
            aria-pressed={isBefore}
            aria-label={`Décembre ${year - 1}`}
            onClick={() => setMonth(-1)}
            className={`col-span-6 flex min-h-10 cursor-pointer items-center justify-center whitespace-nowrap border font-label text-[13px] uppercase tracking-[.06em] d:col-span-1 ${isBefore ? "border-rose bg-rose text-[#0B0E26]" : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)] text-os hover:bg-[rgba(40,50,110,.7)]"}`}
          >
            Déc {String(year - 1).slice(2)}
          </button>
        )}
        {SHORT.map((label, m) =>
          m > lastMonth ? (
            <span key={m} aria-disabled="true" aria-label={`${cap(MONTHS[m])} : à venir`} className="flex min-h-10 items-center justify-center border border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.3)] font-label text-[13px] uppercase tracking-[.06em] text-[#5A6199]">
              {label}
            </span>
          ) : (
            <button
              key={m}
              type="button"
              aria-pressed={m === month}
              aria-label={cap(MONTHS[m])}
              onClick={() => setMonth(m)}
              className={`flex min-h-10 cursor-pointer items-center justify-center border font-label text-[13px] uppercase tracking-[.06em] ${m === month ? "border-rose bg-rose text-[#0B0E26]" : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)] text-os hover:bg-[rgba(40,50,110,.7)]"}`}
            >
              {label}
            </button>
          ),
        )}
      </nav>

      <section aria-live="polite" className="flex flex-col gap-[18px] d:gap-[22px]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-titre text-2xl uppercase leading-none tracking-[.03em] d:text-[30px]">
            {name} {isBefore ? year - 1 : year}
          </h2>
          <span className="label">{plural(list.length, "mort")}</span>
        </div>
        {list.length === 0 ? (
          <p className="glass p-4 text-sm text-gris">Aucun mort en {name}.</p>
        ) : isBefore ? (
          <section>
            <GroupHead left="Avant la saison" right="Aucun point" color="#A39E92" />
            <div className="glass d:grid d:grid-cols-2">
              {list.map((d) => (d.wiki ? <LostRow key={d.id} d={d} lost={false} onOpen={() => setOpen(d)} /> : <BeforeRow key={d.id} d={d} showPickers={showPickers} onOpen={() => setOpen(d)} />))}
            </div>
          </section>
        ) : (
          <div className="flex flex-col gap-[18px] d:grid d:grid-cols-2 d:items-start d:gap-7">
            {won.length > 0 && (
              <section>
                <GroupHead left={`Cités · ${won.length}`} right={`+${fmtPts(won.reduce((s, d) => s + d.points, 0))} pts`} color="#6CFF4F" />
                <div className="glass">
                  {won.map((d) => (
                    <CitedRow key={d.id} d={d} onOpen={() => setOpen(d)} />
                  ))}
                </div>
              </section>
            )}
            {missed.length > 0 && (
              <section>
                <GroupHead left={`Personne ne l'avait · ${missed.length}`} right={`${fmtPts(missed.reduce((s, d) => s + d.points, 0))} pts perdus`} color="#FF8FC8" />
                <div className="border border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.42)]">
                  {missed.map((d) => (
                    <LostRow key={d.id} d={d} onOpen={() => setOpen(d)} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </section>

      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.name ?? "Candidat"}>
        {open && (
          <DeadPanelContent
            d={{ name: open.name, photo: open.photo, birthDate: open.birthDate, deathDate: open.date, age: open.age, description: open.description, pickers: open.chips, eventId: open.wiki ? null : open.id, wiki: open.wiki }}
          />
        )}
      </Sheet>
    </div>
  );
}
