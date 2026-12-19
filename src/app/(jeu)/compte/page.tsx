import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile } from "@/lib/data";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { CompteForm } from "./compte-form";

/** Date de naissance modifiable une fois par an : « 19 décembre 2027 » tant qu'elle est bloquée, sinon null. */
function lockedUntil(changedAt: string | null) {
  if (!changedAt) return null;
  const unlock = new Date(changedAt);
  unlock.setFullYear(unlock.getFullYear() + 1);
  if (unlock.getTime() <= Date.now()) return null;
  return unlock.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
}

export default async function ComptePage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { data: birth } = await supabase.from("profiles").select("birth_date, birth_date_changed_at").eq("id", profile.id).single();
  return (
    <Page>
      <ScreenHeader title="Mon compte" />
      <Body className="gap-3.5 d:gap-6">
        <CompteForm
          pseudo={profile.pseudo}
          firstName={profile.first_name ?? ""}
          lastName={profile.last_name ?? ""}
          fullName={shortName(profile.first_name, profile.last_name, "")}
          avatar={profile.avatar_path}
          birthDate={birth?.birth_date ?? ""}
          birthDateLockedUntil={lockedUntil(birth?.birth_date_changed_at ?? null)}
        />
      </Body>
    </Page>
  );
}
