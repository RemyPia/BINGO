import { ScreenHeader } from "@/components/screen-header";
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
  return (
    <main>
      <ScreenHeader
        title="Ma liste"
        right={
          <span className="font-titre text-2xl">
            {candidates.length}
            <span className="font-label text-sm text-gris"> / 20</span>
          </span>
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
