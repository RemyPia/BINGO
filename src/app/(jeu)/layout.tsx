import { redirect } from "next/navigation";
import { AutoRecalc } from "@/components/auto-recalc";
import { BottomBar } from "@/components/bottom-bar";
import { InstallSheet } from "@/components/install-app";
import type { MenuProps } from "@/components/menu";
import { SideNav } from "@/components/side-nav";
import { TopBar } from "@/components/top-bar";
import { canSeeGame, getCurrentProfile, getCurrentSeason, getListSeason, getNextSeason } from "@/lib/data";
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
  const [part, unread, toValidate, recalcDue, demo, seesGame, listPart, listCount, me] = await Promise.all([
    season
      ? supabase.from("season_participants").select("list_status").eq("season_id", season.id).eq("user_id", profile.id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", profile.id).is("read_at", null),
    isAdmin && listSeason
      ? supabase.from("season_participants").select("user_id", { count: "exact", head: true }).eq("season_id", listSeason.id).eq("list_status", "submitted")
      : Promise.resolve({ count: 0 }),
    isAdmin && season ? isRecalcDue(season) : Promise.resolve(false),
    isAdmin ? isDemoMode() : Promise.resolve(false),
    canSeeGame(),
    // Liste en préparation (saison à venir, ou en cours) : son avancement s'affiche dans le menu
    listSeason
      ? supabase.from("season_participants").select("list_status").eq("season_id", listSeason.id).eq("user_id", profile.id).maybeSingle()
      : Promise.resolve({ data: null }),
    listSeason
      ? supabase.from("selections").select("id", { count: "exact", head: true }).eq("season_id", listSeason.id).eq("user_id", profile.id)
      : Promise.resolve({ count: 0 }),
    season
      ? supabase.from("current_ranking").select("rank, total_points").eq("season_id", season.id).eq("user_id", profile.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const status = part.data?.list_status;
  const listValidated = status === "validated" || status === "locked";
  const listStatus = listPart.data?.list_status ?? "draft";
  const listOpen = listStatus === "draft" || listStatus === "refused";
  const n = listCount.count ?? 0;
  const subtitle =
    listValidated && me.data
      ? `${me.data.rank}e · ${Number(me.data.total_points)} pts`
      : listStatus === "submitted"
        ? "Liste soumise"
        : listStatus === "refused"
          ? "Liste à corriger"
          : listOpen
            ? `Liste ${n} / 20`
            : null;
  const menu: MenuProps = {
    pseudo: profile.pseudo,
    avatarUrl: profile.avatar_path,
    subtitle,
    isAdmin,
    listValidated,
    seesGame,
    listProgress: listOpen && n < 20 ? `${n}/20` : null,
    nextYear: next?.year ?? null,
    unread: unread.count ?? 0,
    toValidate: toValidate.count ?? 0,
    demo,
  };
  return (
    <>
      <SideNav {...menu} />
      <TopBar {...menu} />
      <div className="pb-[calc(104px+env(safe-area-inset-bottom))] d:pb-14 d:pl-[260px]">{children}</div>
      <BottomBar seesGame={seesGame} listValidated={listValidated} isAdmin={isAdmin} unread={menu.unread} />
      <InstallSheet />
      {recalcDue && <AutoRecalc />}
    </>
  );
}
