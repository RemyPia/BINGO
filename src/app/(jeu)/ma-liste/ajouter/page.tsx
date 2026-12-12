import Link from "next/link";
import { RulesButton } from "@/components/rules-button";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getBaremeData } from "@/lib/bareme";
import { Stele } from "@/components/stele";
import type { CandidateView } from "@/lib/carton-types";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { getFullList, searchPersonalities } from "@/lib/lists";
import { Filters, Results } from "./results";

export default async function AjouterPage(props: PageProps<"/ma-liste/ajouter">) {
  const sp = await props.searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const replace = str("remplacer") || undefined;

  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  if (!season) return null;
  const [{ candidates }, { results, categories }, bareme] = await Promise.all([
    getFullList(season, profile.id),
    searchPersonalities(season, { q: str("q"), categoryId: str("cat") || undefined, age: str("age"), nat: str("nat"), sort: str("tri"), limit: 40 }),
    season.rule_set_id ? getBaremeData(season.rule_set_id) : null,
  ]);
  const inList = candidates.map((c) => c.personalityId);
  const replaced = replace ? candidates.find((c) => c.selectionId === replace) : undefined;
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
    dead: r.deathDate ? { eventId: null, date: r.deathDate, points: null } : null,
    deathIndex: 0,
  }));
  const slots = Array.from({ length: 20 }, (_, i) => candidates.find((c) => c.slot === i + 1) ?? null);
  const createHref = replace ? `/ma-liste/creer?remplacer=${replace}` : "/ma-liste/creer";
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
            <span className="border border-os px-[9px] py-1 font-label text-[13px] tracking-[.08em] d:hidden">{candidates.length}/20</span>
            <RulesButton data={bareme} />
          </>
        }
      />
      <Body className="gap-2.5 pt-2 d:pt-0">
        <div className="flex flex-col gap-2.5 d:grid d:grid-cols-[minmax(0,1fr)_320px] d:items-start d:gap-7">
          <div className="flex flex-col gap-2.5 d:gap-4">
            {replaced && (
              <p className="glass px-3 py-2 text-sm">
                À la place de <b>{replaced.name}</b>
              </p>
            )}
            <Filters categories={categories} values={{ q: str("q"), cat: str("cat"), age: str("age"), nat: str("nat"), tri: str("tri") }} replace={replace} />
            <Results items={views} inList={inList} replace={replace} />
            <div className="d:hidden">{notFound}</div>
          </div>
          <aside className="hidden flex-col gap-4 d:sticky d:top-6 d:flex">
            <section className="glass flex flex-col gap-3.5 px-5 pb-5 pt-[18px]">
              <div className="flex items-baseline justify-between">
                <h2 className="titre text-[22px]">Ma liste</h2>
                <span className="font-titre text-[32px] leading-none">
                  {candidates.length}
                  <span className="text-lg text-gris"> / 20</span>
                </span>
              </div>
              <div className="grid grid-cols-4 gap-px bg-anthracite">
                {slots.map((c, i) => (
                  <div key={i} className={`flex h-[58px] items-center justify-center ${c ? "bg-creme" : "bg-[#E9DFC6]"}`}>
                    {c ? (
                      <Stele photo={c.photo} name={c.name} w={34} h={40} />
                    ) : (
                      <span className="h-10 w-[34px] border-2 border-dashed border-[#B5AA90]" style={{ borderRadius: "18px 18px 2px 2px" }} />
                    )}
                  </div>
                ))}
              </div>
              <Link href="/ma-liste" className="btn btn-contour">
                Voir ma liste
              </Link>
            </section>
            {notFound}
          </aside>
        </div>
      </Body>
    </Page>
  );
}
