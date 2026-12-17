import Link from "next/link";

/** Onglets « Saison 2027 / Saison 2028 », affichés seulement quand la saison suivante se prépare. */
export function SeasonTabs({ path, seasons, year }: { path: string; seasons: { year: number }[]; year: number }) {
  if (seasons.length < 2) return null;
  return (
    <nav aria-label="Saison" className="grid grid-cols-2 gap-1.5 d:flex">
      {seasons.map((s) => (
        <Link key={s.year} href={`${path}?saison=${s.year}`} aria-current={s.year === year ? "page" : undefined} className="onglet d:px-6">
          Saison {s.year}
        </Link>
      ))}
    </nav>
  );
}
