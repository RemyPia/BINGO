import { CountdownCard } from "@/components/countdown";
import { RulesButton } from "@/components/rules-button";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getBaremeData } from "@/lib/bareme";
import { isLateDraft, lateCountdown, listEditable, MALUS_RETARD, nextCountdown } from "@/lib/calendar";
import { getCarton } from "@/lib/carton";
import { getCurrentProfile, getListSeason, getNextSeason } from "@/lib/data";
import { getListMessage, seasonRefDate, selectionPoints, selectionProgress } from "@/lib/lists";
import { MaListe } from "./ma-liste";

export default async function MaListePage() {
  const profile = await getCurrentProfile();
  const season = await getListSeason();
  if (!season) {
    return (
      <Page>
        <ScreenHeader title="Ma liste" />
        <Body>
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        </Body>
      </Page>
    );
  }
  const next = await getNextSeason();
  const [{ items, candidates, participant, rules, categories }, message] = await Promise.all([
    getCarton(season, profile.id),
    getListMessage(season, profile.id),
  ]);
  // Clôture puis révélation des listes (les jokers ont leur propre compte à rebours)
  const countdown = lateCountdown(participant.status, season) ?? nextCountdown(season, { countdown: 0, creve: 0, complicite: 0, jeando: 0 });
  const late = isLateDraft(participant.status, season) ? MALUS_RETARD : 0;
  const points = selectionPoints(rules, candidates, categories.length, seasonRefDate(season));
  const bonuses = selectionProgress(rules, candidates, categories, seasonRefDate(season));
  const bareme = season.rule_set_id ? await getBaremeData(season.rule_set_id) : null;
  const categoryOf = Object.fromEntries(candidates.map((c) => [c.selectionId!, c.categoryId ?? ""]));
  const nationalityOf = Object.fromEntries(candidates.map((c) => [c.selectionId!, c.chosenNationality ?? ""]));
  return (
    <Page>
      <ScreenHeader title={next ? `Ma liste ${next.year}` : "Ma liste"} right={<RulesButton data={bareme} />} />
      <MaListe
        items={items}
        categoryOf={categoryOf}
        nationalityOf={nationalityOf}
        status={participant.status}
        rejectionReason={participant.rejectionReason}
        message={message}
        categories={categories}
        selectionPoints={points.total - late}
        late={late}
        bonuses={bonuses}
        editable={listEditable(participant.status, season)}
        countdown={countdown && <CountdownCard countdown={{ ...countdown, href: undefined }} />}
      />
    </Page>
  );
}
