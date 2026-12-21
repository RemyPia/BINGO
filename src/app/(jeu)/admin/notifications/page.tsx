import { redirect } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { SendForm } from "./send-form";

const SUBMITTED = ["submitted", "validated", "locked"];

export default async function AdminNotificationsPage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = await getListSeason();
  const supabase = await createClient();
  const [{ data: profiles }, { data: parts }] = await Promise.all([
    supabase.from("profiles").select("id, pseudo, first_name, last_name").is("deleted_at", null),
    season ? supabase.from("season_participants").select("user_id").eq("season_id", season.id).in("list_status", SUBMITTED) : Promise.resolve({ data: [] }),
  ]);
  const submitted = new Set((parts ?? []).map((p) => p.user_id as string));
  const list = (profiles ?? [])
    .map((p) => ({ id: p.id as string, label: `${p.pseudo}${p.first_name ? ` (${shortName(p.first_name, p.last_name, "")})` : ""}` }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));

  return (
    <Page>
      <ScreenHeader title="Envoyer une notif" />
      <Body className="d:max-w-[640px]">
        <SendForm list={list} notSubmitted={list.filter((p) => !submitted.has(p.id)).length} />
      </Body>
    </Page>
  );
}
