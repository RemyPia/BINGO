import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { parisDay } from "@/lib/dates";
import { DeathForm } from "../death-form";
import { loadDeathContext } from "../load";

export default async function SaisirDecesPage() {
  const ctx = await loadDeathContext();
  return (
    <Page>
      <ScreenHeader title="Saisir un décès" back="/admin/deces" backLabel="Décès" />
      <Body>
        <DeathForm person={null} date={parisDay()} selected={[]} mods={ctx.mods} shared={ctx.shared} deaths={ctx.deaths} seasonStart={ctx.seasonStart} brackets={ctx.brackets} basePoints={ctx.basePoints} combineMode={ctx.combineMode} />
      </Body>
    </Page>
  );
}
