import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { DeathForm } from "../death-form";
import { loadDeathContext } from "../load";

export default async function SaisirDecesPage() {
  const ctx = await loadDeathContext();
  return (
    <Page>
      <ScreenHeader title="Saisir un décès" back="/admin/deces" backLabel="Décès" />
      <Body>
        <DeathForm person={null} date={new Date().toISOString().slice(0, 10)} selected={[]} mods={ctx.mods} evidence={ctx.evidence} brackets={ctx.brackets} basePoints={ctx.basePoints} combineMode={ctx.combineMode} />
      </Body>
    </Page>
  );
}
