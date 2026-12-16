import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile } from "@/lib/data";
import { shortName } from "@/lib/names";
import { CompteForm } from "./compte-form";

export default async function ComptePage() {
  const profile = await getCurrentProfile();
  return (
    <Page>
      <ScreenHeader title="Mon compte" back="/plus" backLabel="Plus" />
      <Body className="gap-3.5 d:gap-6">
        <CompteForm
          pseudo={profile.pseudo}
          firstName={profile.first_name ?? ""}
          lastName={profile.last_name ?? ""}
          fullName={shortName(profile.first_name, profile.last_name, "")}
          avatar={profile.avatar_path}
        />
      </Body>
    </Page>
  );
}
