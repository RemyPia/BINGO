import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { parisDay } from "@/lib/dates";
import { DeathForm } from "../death-form";
import { loadDeathContext } from "../load";

export default async function SaisirDecesPage() {
  const ctx = await loadDeathContext();
  return (
    <Page>
      <ScreenHeader title="Saisir un décès" back="/admin/deces" backLabel="Cimetière" />
      <Body>
        <DeathForm person={null} date={parisDay()} selected={[]} seasons={ctx.seasons} />
      </Body>
    </Page>
  );
}
