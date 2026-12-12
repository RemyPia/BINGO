import Link from "next/link";
import { RulesButton } from "@/components/rules-button";
import { ScreenHeader } from "@/components/screen-header";
import { Stele } from "@/components/stele";
import { getBaremeData } from "@/lib/bareme";
import { birthShort, countries } from "@/lib/identity";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { formatPts, getFullList, searchPersonalities } from "@/lib/lists";
import { AddButton } from "./add-button";

export default async function AjouterPage(props: PageProps<"/ma-liste/ajouter">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const cat = typeof sp.cat === "string" ? sp.cat : "";
  const replace = typeof sp.remplacer === "string" ? sp.remplacer : undefined;

  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  if (!season) return null;
  const [{ candidates }, { results, categories }, bareme] = await Promise.all([
    getFullList(season, profile.id),
    searchPersonalities(season, { q, categoryId: cat || undefined, limit: 40 }),
    season.rule_set_id ? getBaremeData(season.rule_set_id) : null,
  ]);
  const inList = new Set(candidates.map((c) => c.personalityId));
  const replaced = replace ? candidates.find((c) => c.selectionId === replace) : undefined;

  return (
    <main>
      <ScreenHeader
        title={replaced ? "Remplacer" : "Ajouter un candidat"}
        back="/ma-liste"
        right={
          <div className="flex items-center gap-3">
            <span className="font-label text-sm text-gris">{candidates.length}/20</span>
            <RulesButton data={bareme} />
          </div>
        }
      />
      <div className="flex flex-col gap-3 px-5">
        {replaced && (
          <p className="glass px-3 py-2 text-sm">
            À la place de <b>{replaced.name}</b>
          </p>
        )}
        <form className="flex flex-col gap-2.5" role="search">
          {replace && <input type="hidden" name="remplacer" value={replace} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Rechercher une personnalité"
            aria-label="Rechercher une personnalité"
            className="champ"
            autoComplete="off"
          />
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <select name="cat" defaultValue={cat} aria-label="Catégorie" className="champ">
              <option value="">Toutes les catégories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-rose min-h-12 px-5">
              Chercher
            </button>
          </div>
        </form>

        <ul className="glass">
          {results.length === 0 && <li className="p-4 text-sm text-gris">Aucune personnalité trouvée.</li>}
          {results.map((r) => (
            <li key={r.personalityId} className="ligne flex items-center gap-3 px-3 py-2.5">
              <Stele photo={r.photo} name={r.name} dead={!!r.deathDate} w={44} h={52} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{r.name}</p>
                {r.categoryName && <p className="truncate text-xs text-gris">{r.categoryName}</p>}
                <p className="truncate text-xs text-gris">
                  {[`${birthShort(r.birthDate)} (${r.age} ans)`, countries(r.nationalities)].filter(Boolean).join(" · ")}
                </p>
                <p className="font-label text-xs text-rose">{formatPts(r.points)} PTS POTENTIELS</p>
              </div>
              {inList.has(r.personalityId) ? (
                <span className="tag text-acide">✓ Dans ta liste</span>
              ) : (
                <AddButton personalityId={r.personalityId} replace={replace} />
              )}
            </li>
          ))}
        </ul>

        <div className="flex flex-col items-center gap-2 py-2">
          <p className="text-sm text-gris">Tu ne la trouves pas ?</p>
          <Link href={replace ? `/ma-liste/creer?remplacer=${replace}` : "/ma-liste/creer"} className="btn btn-contour w-full">
            Créer un candidat
          </Link>
        </div>
      </div>
    </main>
  );
}
