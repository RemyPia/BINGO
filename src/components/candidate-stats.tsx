import type { genderShares, nationalityCounts } from "@/lib/candidate-stats";

const GENDER_COLOR = { M: "bg-os", F: "bg-[#7C8FE6]", X: "bg-gris" };

/** Répartition hommes / femmes des candidats. */
export function GenderPanel({ groups }: { groups: ReturnType<typeof genderShares> }) {
  return (
    <section className="glass flex flex-col gap-3 px-3 py-4 d:px-4">
      <h3 className="font-titre text-base uppercase tracking-[.04em] d:text-[22px]">Hommes / Femmes</h3>
      {groups.length ? (
        <>
          <div aria-hidden="true" className="flex h-3 gap-0.5 d:h-4">
            {groups.map((g) => g.count > 0 && <span key={g.key} className={`min-w-1 ${GENDER_COLOR[g.key]}`} style={{ flex: `${g.count} 1 0` }} />)}
          </div>
          <ul className="flex flex-wrap justify-between gap-x-6 gap-y-2">
            {groups.map((g) => (
              <li key={g.key} className="flex flex-col gap-1">
                <span className="font-titre text-[28px] leading-none d:text-[34px]">{g.percent} %</span>
                <span className="flex items-center gap-2 text-[13px] text-gris">
                  <span aria-hidden="true" className={`h-2.5 w-2.5 ${GENDER_COLOR[g.key]}`} />
                  {g.label} · {g.count}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-gris">Aucun candidat.</p>
      )}
    </section>
  );
}

/** Les 10 pays les plus représentés. */
export function NationsPanel({ nations, total }: { nations: ReturnType<typeof nationalityCounts>; total: number }) {
  return (
    <section className="glass">
      <h3 className="flex items-baseline justify-between gap-3 px-3 pb-1.5 pt-4 font-titre text-base uppercase tracking-[.04em] d:px-4 d:text-[22px]">
        Nationalités
        {nations.length > 0 && <span className="label">{nations.length} pays</span>}
      </h3>
      {nations.length ? (
        nations.slice(0, 10).map((n, i) => (
          <div key={n.code} className="ligne flex min-h-[50px] items-center gap-3 px-3 d:px-4">
            <span className="w-6 shrink-0 text-center font-titre text-xl text-gris">{i + 1}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="truncate text-sm font-bold">{n.name}</span>
              <span aria-hidden="true" className="block h-1 bg-[rgba(120,140,220,.18)]">
                <span className="block h-full bg-os" style={{ width: `${(n.count * 100) / total}%` }} />
              </span>
            </span>
            <span className="w-11 shrink-0 text-right text-[13px] text-gris">{Math.round((n.count * 100) / total) || "< 1"} %</span>
            <span className="w-9 shrink-0 text-right font-titre text-xl d:text-[22px]">{n.count}</span>
          </div>
        ))
      ) : (
        <p className="px-4 py-3 text-sm text-gris">Aucune nationalité renseignée.</p>
      )}
    </section>
  );
}
