import { RulesButton } from "@/components/rules-button";
import { ScreenHeader } from "@/components/screen-header";
import { getBaremeData } from "@/lib/bareme";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { getFullList, selectionPoints } from "@/lib/lists";
import { MaListe } from "./ma-liste";

export default async function MaListePage() {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  if (!season) {
    return (
      <main>
        <ScreenHeader title="Ma liste" />
        <p className="glass mx-5 p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
      </main>
    );
  }
  const { candidates, participant, rules, categories } = await getFullList(season, profile.id);
  const points = selectionPoints(rules, candidates, categories.length);
  const bareme = season.rule_set_id ? await getBaremeData(season.rule_set_id) : null;
  return (
    <main>
      <ScreenHeader
        title="Ma liste"
        right={
          <div className="flex items-center gap-3">
            <span className="font-titre text-2xl">
              {candidates.length}
              <span className="font-label text-sm text-gris"> / 20</span>
            </span>
            <RulesButton data={bareme} />
          </div>
        }
      />
      <MaListe
        candidates={candidates}
        status={participant.status}
        rejectionReason={participant.rejectionReason}
        categories={categories}
        selectionPoints={points.total}
      />
    </main>
  );
}
