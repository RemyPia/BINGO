import Link from "next/link";
import { RulesButton } from "@/components/rules-button";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getBaremeData } from "@/lib/bareme";
import type { CandidateView } from "@/lib/carton-types";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { getFullList, searchPersonalities } from "@/lib/lists";
import { Results, SearchBar } from "./results";

export default async function AjouterPage(
  props: PageProps<"/ma-liste/ajouter">,
) {
  const sp = await props.searchParams;
  const str = (k: string) =>
    typeof sp[k] === "string" ? (sp[k] as string) : "";
  const replace = str("remplacer") || undefined;

  const profile = await getCurrentProfile();
  const season = await getListSeason();
  if (!season) return null;
  const [{ candidates }, { results }, bareme] = await Promise.all([
    getFullList(season, profile.id),
    searchPersonalities(season, { q: str("q"), limit: 40 }),
    season.rule_set_id ? getBaremeData(season.rule_set_id) : null,
  ]);
  const inList = candidates.map((c) => c.personalityId);
  const replaced = replace
    ? candidates.find((c) => c.selectionId === replace)
    : undefined;
  const views: CandidateView[] = results.map((r, i) => ({
    selectionId: r.personalityId,
    slot: i + 1,
    personalityId: r.personalityId,
    name: r.name,
    photo: r.photo,
    categoryName: r.categoryName,
    countries: r.nationalities,
    birthDate: r.birthDate,
    sex: r.sex,
    age: r.age,
    multiplier: r.multiplier,
    potential: r.points,
    description: r.description,
    isInsider: false,
    jokers: [],
    pickers: [],
    pickCount: 0,
    dead: r.deathDate
      ? { eventId: null, date: r.deathDate, points: null }
      : null,
    deathIndex: 0,
  }));
  const createHref = replace
    ? `/ma-liste/creer?remplacer=${replace}`
    : "/ma-liste/creer";
  const notFound = (
    <section className="glass flex flex-col gap-2.5 p-3.5 d:gap-3 d:px-5 d:py-5">
      <span className="text-sm">Tu ne la trouves pas ?</span>
      <Link href={createHref} className="btn btn-contour">
        Créer un candidat
      </Link>
    </section>
  );

  return (
    <Page>
      <ScreenHeader
        title={replaced ? "Remplacer" : "Ajouter un candidat"}
        back="/ma-liste"
        backLabel="Ma liste"
        right={
          <>
            <span className="border border-os px-[9px] py-1 font-label text-[13px] tracking-[.08em] d:px-3 d:py-2 d:text-base">
              {candidates.length}/20
            </span>
            <RulesButton data={bareme} />
          </>
        }
      />
      <Body className="gap-2.5 pt-2 d:pt-0">
        <div className="flex flex-col gap-2.5 d:max-w-[860px] d:gap-4">
          {replaced && (
            <p className="glass px-3 py-2 text-sm">
              À la place de <b>{replaced.name}</b>
            </p>
          )}
          <SearchBar q={str("q")} replace={replace} />
          {notFound}
          <Results items={views} inList={inList} replace={replace} />
        </div>
      </Body>
    </Page>
  );
}
