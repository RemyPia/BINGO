import { redirect } from "next/navigation";
import { getBaremeData } from "@/lib/bareme";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { Onboarding } from "./onboarding";

/** Onboarding d'un nouveau joueur : les règles en quelques écrans, puis sa liste. `?revoir` : depuis « Règles du jeu ». */
export default async function BienvenuePage(props: PageProps<"/bienvenue">) {
  const again = (await props.searchParams).revoir !== undefined;
  const profile = await getCurrentProfile();
  if (profile.onboarded_at && !again) redirect("/accueil");
  const season = await getListSeason();
  const data = season?.rule_set_id ? await getBaremeData(season.rule_set_id) : null;
  return <Onboarding pseudo={profile.pseudo} year={season?.year ?? null} data={data} again={again} />;
}
