import Link from "next/link";
import { BernadetteList } from "@/components/bernadette-list";
import { Icon } from "@/components/icons";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { bernadettesAVenir, type Bernadette } from "@/lib/bernadette";
import { jokerDeadlines } from "@/lib/calendar";
import { getProfiles } from "@/lib/carton";
import { getCurrentProfile, getCurrentSeason, requireGameAccess, type Season } from "@/lib/data";
import { parisDay, parisMoment } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

interface Row {
  id: string;
  user_id: string;
  predicted_date: string | null;
  selections: { personality_id: string; personalities: { display_name: string; photo_path: string | null; birth_date: string } } | null;
}

async function getBernadettes(season: Season, today: string) {
  const supabase = await createClient();
  // Un Bernadette par joueur au plus : loin des 1 000 lignes d'une lecture
  const [jokers, events] = await Promise.all([
    supabase
      .from("jokers")
      .select("id, user_id, predicted_date, selections!jokers_target_selection_id_fkey (personality_id, personalities (display_name, photo_path, birth_date))")
      .eq("season_id", season.id)
      .eq("type", "countdown"),
    supabase.from("events").select("personality_id").eq("season_id", season.id).eq("status", "confirmed"),
  ]);
  // Une lecture ratée ne doit pas passer pour « aucun Bernadette »
  const failed = jokers.error ?? events.error;
  if (failed) throw new Error(failed.message);
  const rows = (jokers.data ?? []) as unknown as Row[];
  const profiles = await getProfiles([...new Set(rows.map((r) => r.user_id))]);
  const all = rows.flatMap((r): Bernadette[] => {
    if (!r.predicted_date || !r.selections) return [];
    const p = profiles.get(r.user_id);
    const { display_name, photo_path, birth_date } = r.selections.personalities;
    return [
      {
        id: r.id,
        date: r.predicted_date,
        personalityId: r.selections.personality_id,
        name: display_name,
        photo: photo_path,
        birthDate: birth_date,
        playerId: r.user_id,
        pseudo: p?.pseudo ?? "?",
        avatar: p?.avatar_path ?? null,
      },
    ];
  });
  return bernadettesAVenir(all, new Set((events.data ?? []).map((e) => e.personality_id as string)), today);
}

/**
 * Les Bernadette de tout le monde (demandé par Rémy le 31 déc.). Jusqu'à l'échéance des premiers jokers,
 * chacun ne voit que les siens, admins compris : la page reste fermée (la base n'envoie pas ceux des autres).
 */
export default async function BernadettePage() {
  await requireGameAccess();
  const [profile, season] = await Promise.all([getCurrentProfile(), getCurrentSeason()]);
  const today = parisDay();
  const deadline = season ? jokerDeadlines(season).countdown : null;
  const hidden = !!deadline && new Date(deadline) > new Date();
  const list = season && !hidden ? await getBernadettes(season, today) : null;

  return (
    <Page>
      <ScreenHeader title="Bernadette" />
      <Body className="gap-3.5 pt-2 d:pt-0">
        {list ? (
          <BernadetteList {...list} today={today} viewerId={profile.id} />
        ) : hidden ? (
          <section className="glass flex flex-col gap-4 p-5 d:max-w-[560px] d:p-7">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-rose text-rose">
                <Icon name="cadenas" size={22} />
              </span>
              <h2 className="titre">Jokers cachés</h2>
            </div>
            <p className="text-sm text-gris">Chacun ne voit que les siens jusqu&apos;au {parisMoment(deadline)}.</p>
            <Link href="/jokers" className="btn btn-rose">
              Mes jokers
            </Link>
          </section>
        ) : (
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        )}
      </Body>
    </Page>
  );
}
