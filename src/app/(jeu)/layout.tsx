import { AutoRecalc } from "@/components/auto-recalc";
import { BottomNav } from "@/components/bottom-nav";
import { SideNav } from "@/components/side-nav";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { isRecalcDue } from "@/lib/game";
import { createClient } from "@/lib/supabase/server";

export default async function JeuLayout({ children }: LayoutProps<"/">) {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  const supabase = await createClient();
  const isAdmin = profile.role === "admin";
  const [part, unread, toValidate, recalcDue] = await Promise.all([
    season
      ? supabase.from("season_participants").select("list_status").eq("season_id", season.id).eq("user_id", profile.id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", profile.id).is("read_at", null),
    isAdmin && season
      ? supabase.from("season_participants").select("user_id", { count: "exact", head: true }).eq("season_id", season.id).eq("list_status", "submitted")
      : Promise.resolve({ count: 0 }),
    isAdmin && season ? isRecalcDue(season) : Promise.resolve(false),
  ]);
  const status = part.data?.list_status;
  const listValidated = status === "validated" || status === "locked";
  return (
    <>
      <SideNav
        pseudo={profile.pseudo}
        avatarUrl={profile.avatar_path}
        isAdmin={isAdmin}
        listValidated={listValidated}
        unread={unread.count ?? 0}
        toValidate={toValidate.count ?? 0}
      />
      <div className="pb-24 d:pb-14 d:pl-[260px]">{children}</div>
      {recalcDue && <AutoRecalc />}
      <BottomNav listValidated={listValidated} />
    </>
  );
}
