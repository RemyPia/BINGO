import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile } from "@/lib/data";
import { isDemoMode } from "@/lib/demo";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { CompteForm } from "./compte-form";

export default async function ComptePage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const [{ data }, demo] = await Promise.all([supabase.auth.getUser(), isDemoMode()]);
  return (
    <Page>
      <ScreenHeader title="Mon compte" back="/plus" backLabel="Plus" />
      <Body className="gap-3.5 d:gap-6">
        <CompteForm
          pseudo={profile.pseudo}
          firstName={profile.first_name ?? ""}
          lastName={profile.last_name ?? ""}
          fullName={shortName(profile.first_name, profile.last_name, "")}
          email={data.user?.email ?? ""}
          avatar={profile.avatar_path}
          demo={demo}
        />
      </Body>
    </Page>
  );
}
