import { redirect } from "next/navigation";
import { AutoRecalc } from "@/components/auto-recalc";
import { InstallSheet } from "@/components/install-app";
import type { MenuProps } from "@/components/menu";
import { SideNav } from "@/components/side-nav";
import { TopBar } from "@/components/top-bar";
import { getCurrentProfile, getCurrentSeason, getListSeason, getNextSeason } from "@/lib/data";
import { isDemoMode } from "@/lib/demo";
import { isRecalcDue } from "@/lib/game";
import { createClient } from "@/lib/supabase/server";

export default async function JeuLayout({ children }: LayoutProps<"/">) {
  const profile = await getCurrentProfile();
  // Nouveau joueur : les règles d'abord, la liste ensuite
  if (!profile.onboarded_at) redirect("/bienvenue");
  const season = await getCurrentSeason();
  const listSeason = await getListSeason();
  const next = await getNextSeason();
  const supabase = await createClient();
  const isAdmin = profile.role === "admin";
  const [part, unread, toValidate, recalcDue, demo] = await Promise.all([
    season
      ? supabase.from("season_participants").select("list_status").eq("season_id", season.id).eq("user_id", profile.id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", profile.id).is("read_at", null),
    isAdmin && listSeason
      ? supabase.from("season_participants").select("user_id", { count: "exact", head: true }).eq("season_id", listSeason.id).eq("list_status", "submitted")
      : Promise.resolve({ count: 0 }),
    isAdmin && season ? isRecalcDue(season) : Promise.resolve(false),
    isAdmin ? isDemoMode() : Promise.resolve(false),
  ]);
  const status = part.data?.list_status;
  const listValidated = status === "validated" || status === "locked";
  const menu: MenuProps = {
    pseudo: profile.pseudo,
    avatarUrl: profile.avatar_path,
    isAdmin,
    listValidated,
    nextYear: next?.year ?? null,
    unread: unread.count ?? 0,
    toValidate: toValidate.count ?? 0,
    demo,
  };
  return (
    <>
      <SideNav {...menu} />
      <TopBar {...menu} />
      <div className="pb-10 d:pb-14 d:pl-[260px]">{children}</div>
      <InstallSheet />
      {recalcDue && <AutoRecalc />}
    </>
  );
}
