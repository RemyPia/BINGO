"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { PickerChips } from "@/components/candidate-panel";
import { Stele } from "@/components/stele";
import { ageAt, fmtPts } from "@/lib/carton-types";
import { birthLong } from "@/lib/identity";
import { deleteDeath, saveDeath, searchPersons, type DeathOption, type PersonHit } from "./actions";

export interface ModDef {
  code: string;
  label: string;
  description: string | null;
  multiplier: number | null;
  stackGroup: string | null;
  stackPolicy: "best" | "worst" | "stack";
}
/** Malus automatique à partir de `min` listes. */
export interface AutoModDef extends ModDef {
  min: number;
}
export interface BracketDef {
  label: string;
  minAge: number | null;
  maxAge: number | null;
  multiplier: number | null;
  stackGroup: string | null;
}

const fmtX = (n: number) => `×${String(Math.round(n * 100) / 100).replace(".", ",")}`;

/** Saison ouverte et son barème : la date du décès décide laquelle compte. */
export interface DeathSeason {
  id: string;
  year: number;
  start: string;
  end: string;
  mods: ModDef[];
  shared: AutoModDef[];
  /** Cheh, si le vote passe : ×multiplier pour qui a le candidat, +bonus pour tous les autres. */
  cheh: { label: string; multiplier: number; bonus: number } | null;
  /** Majorité du vote Cheh. */
  vote: { threshold: number; base: "players" | "voters" };
  /** Décès déjà confirmés (choix du proche pour « En famille »). */
  deaths: DeathOption[];
  brackets: BracketDef[];
  basePoints: number;
  combineMode: "multiply" | "add";
}

/** Formulaire Saisir / Modifier un décès, avec le calcul des points en direct. */
export function DeathForm({
  eventId,
  confirmed,
  person: initialPerson,
  date: initialDate,
  announced: initialAnnounced = "",
  relativeId: initialRelative = "",
  selected: initialSelected,
  cheh: initialCheh = false,
  chehResult = null,
  seasons,
}: {
  eventId?: string;
  confirmed?: boolean;
  person: PersonHit | null;
  date: string;
  announced?: string;
  relativeId?: string;
  selected: string[];
  /** Vote Cheh demandé. */
  cheh?: boolean;
  /** Résultat du vote : null tant qu'il n'est pas terminé. */
  chehResult?: boolean | null;
  /** Saison en cours, puis la suivante si elle se prépare. */
  seasons: DeathSeason[];
}) {
  const [person, setPerson] = useState<PersonHit | null>(initialPerson);
  const [searching, setSearching] = useState(!initialPerson);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PersonHit[]>([]);
  const [date, setDate] = useState(initialDate);
  const [announced, setAnnounced] = useState(initialAnnounced);
  const [relativeId, setRelativeId] = useState(initialRelative);
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [cheh, setCheh] = useState(initialCheh);
  const [last, setLast] = useState<string | null>(initialSelected[0] ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [confirmDel, setConfirmDel] = useState(false);

  const season = seasons.find((s) => date <= s.end) ?? seasons[seasons.length - 1];
  const { mods, shared, cheh: chehDef, deaths, brackets, basePoints, combineMode, start: seasonStart } = season;
  const listsOf = (p: PersonHit) => p.pickers[season.id]?.length ?? 0;

  useEffect(() => {
    if (!searching || q.trim().length < 2) return;
    const t = setTimeout(() => searchPersons(q).then(setHits), 250);
    return () => clearTimeout(t);
  }, [q, searching]);

  const age = person && date ? ageAt(person.birthDate, date) : null;
  const bracket = age !== null ? brackets.find((b) => (b.minAge === null || age >= b.minAge) && (b.maxAge === null || age <= b.maxAge)) : undefined;
  const toggle = (code: string) => {
    setSelected((s) => (s.includes(code) ? s.filter((c) => c !== code) : [...s, code]));
    setLast(code);
  };

  // Facteurs retenus (même logique que le moteur : groupes de cumul best / worst / stack)
  type F = { code: string; label: string; x: number; group: string | null; note?: string };
  const factors: F[] = [];
  if (bracket) factors.push({ code: "age", label: "Tranche d'âge", x: bracket.multiplier ?? 1, group: bracket.stackGroup, note: bracket.label });
  for (const m of mods) if (selected.includes(m.code) && m.multiplier !== null) factors.push({ code: m.code, label: m.label, x: m.multiplier, group: m.stackGroup });
  const chehPassed = cheh && chehResult === true;
  if (chehDef && chehPassed) factors.push({ code: "cheh", label: chehDef.label, x: chehDef.multiplier, group: null });
  // L'évidence même, Normie : ne se cumulent pas, seul le seuil le plus haut atteint compte
  const sharedHit = person ? shared.filter((m) => listsOf(person) >= m.min).sort((a, b) => b.min - a.min)[0] : undefined;
  if (person && sharedHit && sharedHit.multiplier !== null)
    factors.push({ code: sharedHit.code, label: sharedHit.label, x: sharedHit.multiplier, group: sharedHit.stackGroup, note: `dans ${listsOf(person)} listes` });
  const policies = new Map<string, string>();
  for (const m of [...mods, ...shared]) if (m.stackGroup) policies.set(m.stackGroup, m.stackPolicy);
  const kept: F[] = [];
  const groups = new Map<string, F[]>();
  for (const f of factors) {
    if (f.group) groups.set(f.group, [...(groups.get(f.group) ?? []), f]);
    else kept.push(f);
  }
  for (const [g, list] of groups) {
    const p = policies.get(g) ?? "best";
    if (p === "stack") kept.push(...list);
    else kept.push(list.reduce((a, b) => (p === "best" ? (b.x > a.x ? b : a) : b.x < a.x ? b : a)));
  }
  const xs = kept.map((f) => f.x);
  const mult = xs.includes(0) ? 0 : combineMode === "multiply" ? xs.reduce((a, b) => a * b, 1) : Math.max(0, 1 + xs.reduce((a, b) => a + (b - 1), 0));
  const zombie = !!date && date < seasonStart;
  const total = zombie ? 0 : Math.round(basePoints * mult * 100) / 100;
  const family = selected.includes("en_famille");
  const relatives = deaths.filter((d) => d.id !== eventId && d.date <= date && d.date >= seasonStart);
  const lastMod = mods.find((m) => m.code === last && selected.includes(m.code));

  const save = (confirm: boolean) =>
    start(async () => {
      setError(null);
      const res = await saveDeath({ id: eventId, personalityId: person?.id ?? "", date, announced, relativeId, modifiers: selected, cheh, confirm });
      if (res?.error) setError(res.error);
    });

  const fld = "flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]";

  return (
    <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[minmax(0,1fr)_400px] d:items-start d:gap-7">
      <div className="flex flex-col gap-[18px] d:gap-6">
        <section className="flex flex-col gap-3 d:glass d:gap-4 d:px-6 d:pb-6 d:pt-[22px]">
          <div className={fld}>
            <span className="d:hidden">Personnalité</span>
            <h2 className="titre hidden d:block d:text-[22px]">Personnalité</h2>
            {person && !searching ? (
              <div className="glass flex items-center gap-3 px-3 py-2 normal-case tracking-normal d:gap-4 d:px-4 d:py-3.5">
                <Stele photo={person.photo} name={person.name} w={34} h={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-sans text-[15px] font-bold">{person.name}</span>
                  <span className="block font-sans text-xs text-gris d:text-[13px]">
                    Dans {listsOf(person)} liste{listsOf(person) > 1 ? "s" : ""} · {birthLong(person.birthDate, person.sex)}
                  </span>
                </span>
                <button type="button" aria-label="Changer de personnalité" onClick={() => setSearching(true)} className="flex h-10 w-10 items-center justify-center border border-[rgba(120,140,220,.25)] hover:bg-[rgba(120,140,220,.14)]">
                  ✎
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 normal-case tracking-normal">
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une personnalité" className="champ" />
                {hits.length > 0 && (
                  <div className="glass max-h-72 overflow-y-auto">
                    {hits.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => (setPerson(h), setSearching(false), setHits([]), setQ(""))}
                        className="ligne ligne-lien flex w-full items-center gap-3 px-3 py-2 text-left font-sans"
                      >
                        <Stele photo={h.photo} name={h.name} w={30} h={35} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">{h.name}</span>
                          <span className="block text-xs text-gris">
                            Dans {listsOf(h)} liste{listsOf(h) > 1 ? "s" : ""} · {birthLong(h.birthDate, h.sex)}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          {person && !searching && <PickerChips pickers={person.pickers[season.id] ?? []} links={false} />}
          <div className="grid grid-cols-2 gap-2.5 d:gap-4">
            <label className={fld}>
              Date du décès
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="champ normal-case tracking-normal" />
            </label>
            <div className={fld}>
              Âge calculé
              <span className="champ flex items-center normal-case tracking-normal d:font-titre d:text-2xl">{age !== null ? `${age} ans` : "—"}</span>
            </div>
            <label className={fld}>
              Annonce officielle
              <input type="date" value={announced} min={date} onChange={(e) => setAnnounced(e.target.value)} className="champ normal-case tracking-normal" />
            </label>
            <p className="self-end pb-3 text-xs leading-tight text-gris d:text-[13px]">Si l&apos;annonce tombe un autre jour : elle compte aussi pour Le Bernadette.</p>
          </div>
          {seasons.length > 1 && <p className="text-[13px] text-gris">Compté dans la saison {season.year}.</p>}
          {zombie && <p className="border border-jaune px-3 py-2 text-sm text-jaune">Mort avant le début de la saison : aucun point de mort. Listes déjà validées : succès Précoce, sans malus. Les autres : malus Zombie.</p>}
        </section>

        <section className="flex flex-col gap-2.5 d:glass d:gap-4 d:px-6 d:pb-6 d:pt-[22px]">
          <h2 className="titre d:text-[22px]">Circonstances</h2>
          <div className="flex flex-wrap gap-1.5 d:gap-2.5">
            {mods.map((m) => {
              const on = selected.includes(m.code);
              return (
                <button
                  key={m.code}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(m.code)}
                  className={`min-h-9 border px-3 font-label text-[13px] uppercase tracking-[.06em] d:min-h-10 d:px-[18px] d:text-sm ${on ? "border-acide bg-acide text-[#0B1405] d:border-rose d:bg-rose" : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)] text-os hover:bg-[rgba(40,50,110,.7)]"}`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          {family && (
            <label className={fld}>
              Proche mort avant
              <select value={relativeId} onChange={(e) => setRelativeId(e.target.value)} className="champ normal-case tracking-normal">
                <option value="">Choisir</option>
                {relatives.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {lastMod && (
            <div className="glass flex items-center justify-between gap-3 border-acide px-3 py-2.5 text-[13px] d:border-0 d:bg-transparent d:px-0 d:py-0 d:text-sm">
              <span>
                <b>{lastMod.label}</b>
                {lastMod.description ? ` · ${lastMod.description}` : ""}
              </span>
              {lastMod.multiplier !== null && <span className="font-titre text-lg text-acide d:font-sans d:text-sm d:font-bold d:text-rose">{fmtX(lastMod.multiplier)}</span>}
            </div>
          )}
        </section>

        {chehDef && (
          <label className={`flex min-h-14 cursor-pointer items-center gap-3.5 border px-3.5 py-2.5 d:px-6 d:py-4 ${cheh ? "border-rose bg-rose text-[#160611]" : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)] hover:bg-[rgba(40,50,110,.7)]"}`}>
            <input type="checkbox" checked={cheh} onChange={(e) => setCheh(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#160611]" />
            <span className="min-w-0 flex-1">
              <span className="titre block d:text-[22px]">Lancer le vote Cheh</span>
              <span className={`block text-[13px] d:text-sm ${cheh ? "" : "text-gris"}`}>
                Si la majorité vote oui : {fmtX(chehDef.multiplier)} pour qui l&apos;a, +{fmtPts(chehDef.bonus)} pour tous les autres
              </span>
            </span>
          </label>
        )}
      </div>

      <div className="flex flex-col gap-3.5 d:sticky d:top-6">
        <section className="flex flex-col gap-2 d:glass d:gap-0 d:px-6 d:pb-6 d:pt-[22px]">
          <h2 className="titre d:mb-2 d:text-[22px]">Calcul des points</h2>
          <div className="glass px-3.5 py-1 d:border-0 d:bg-transparent d:p-0">
            <div className="ligne flex min-h-10 items-center justify-between text-[13px] d:min-h-[50px] d:text-[15px]">
              <b>Base</b>
              <span className="font-titre text-xl d:text-2xl">{fmtPts(basePoints)}</span>
            </div>
            {factors.map((f) => (
              <div key={f.code} className={`ligne flex min-h-10 items-center justify-between gap-2 text-[13px] d:min-h-[50px] d:text-[15px] ${kept.includes(f) ? "" : "opacity-50 line-through"}`}>
                <span>
                  <b>{f.label}</b>
                  {(f.note || f.code === "en_famille") && <span className="text-gris"> · {f.note ?? "joueurs qui ont les deux"}</span>}
                </span>
                <span className={`font-titre text-xl d:text-2xl ${f.x < 1 && shared.some((m) => m.code === f.code) ? "text-rose d:text-os" : ""}`}>{fmtX(f.x)}</span>
              </div>
            ))}
            {cheh && !chehPassed && (
              <div className="ligne flex min-h-10 items-center justify-between gap-2 text-[13px] d:min-h-[50px] d:text-[15px]">
                <span>
                  <b>Cheh</b> <span className="text-gris">· {chehResult === false ? "vote refusé" : "après le vote des joueurs"}</span>
                </span>
                <span className="whitespace-nowrap font-titre text-lg uppercase text-gris d:text-xl d:normal-case d:text-jaune">{chehResult === false ? "non" : "en attente"}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 pb-2 pt-3 d:pt-4">
              <span className="font-label text-[13px] uppercase leading-tight tracking-[.06em] d:text-gris">
                Total par
                <br />
                joueur
              </span>
              <span className="font-titre text-[34px] uppercase leading-[.95] text-acide d:text-[52px]">{fmtPts(total)} PTS</span>
            </div>
            {chehDef && chehPassed && !zombie && (
              <div className="flex items-center justify-between gap-3 border-t border-[rgba(120,140,220,.14)] py-2.5 text-[13px] d:text-[15px]">
                <b>Tous les autres joueurs</b>
                <span className="font-titre text-xl text-acide d:text-2xl">+{fmtPts(chehDef.bonus)}</span>
              </div>
            )}
          </div>
        </section>
        {error && (
          <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
            {error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          {eventId ? (
            <>
              <Link href="/admin/deces" className="btn btn-contour">
                Annuler
              </Link>
              <button type="button" className="btn btn-acide" disabled={pending} onClick={() => save(!!confirmed)}>
                Enregistrer
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-contour" disabled={pending} onClick={() => save(false)}>
                Enregistrer
              </button>
              <button type="button" className="btn btn-acide" disabled={pending} onClick={() => save(true)}>
                Confirmer
              </button>
            </>
          )}
        </div>
        {eventId && !confirmed && (
          <button type="button" className="btn btn-acide" disabled={pending} onClick={() => save(true)}>
            Confirmer le décès
          </button>
        )}
        {eventId && (
          <div className="flex flex-col items-center gap-2 pt-1 text-sm">
            {eventId && <p className="text-center text-xs text-gris">Les points de tous les joueurs sont recalculés à l&apos;enregistrement.</p>}
            {confirmDel ? (
              <span className="flex items-center gap-2">
                Supprimer définitivement ?
                <button type="button" className="btn btn-danger min-h-9 px-3 text-sm" disabled={pending} onClick={() => start(async () => setError((await deleteDeath(eventId))?.error ?? null))}>
                  Supprimer
                </button>
                <button type="button" className="text-gris underline" onClick={() => setConfirmDel(false)}>
                  Annuler
                </button>
              </span>
            ) : (
              <button type="button" className="text-rose underline" onClick={() => setConfirmDel(true)}>
                Supprimer ce décès
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
