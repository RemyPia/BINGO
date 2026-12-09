import { BottomNav } from "@/components/bottom-nav";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function JeuLayout({ children }: LayoutProps<"/">) {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  let listValidated = false;
  if (season) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("season_participants")
      .select("list_status")
      .eq("season_id", season.id)
      .eq("user_id", profile.id)
      .maybeSingle();
    listValidated = data?.list_status === "validated" || data?.list_status === "locked";
  }
  return (
    <>
      <div className="pb-24">{children}</div>
      <BottomNav listValidated={listValidated} />
    </>
  );
}
