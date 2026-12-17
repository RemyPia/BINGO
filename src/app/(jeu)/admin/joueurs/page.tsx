import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getCurrentSeason, getListSeason, getNextSeason, type Season } from "@/lib/data";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { DemoButtons } from "../demo-buttons";
import { AccessCode, ArchiveButton, CreateSeason, DateRow, PlayerMenu } from "./controls";

const LIST: Record<string, { label: string; cls: string }> = {
  validated: { label: "Validée", cls: "border border-acide text-acide" },
  locked: { label: "Validée", cls: "border border-acide text-acide" },
  submitted: { label: "À valider", cls: "bg-jaune text-[#1a1405]" },
  refused: { label: "Refusée", cls: "border border-rose text-rose" },
  draft: { label: "En cours", cls: "border border-[rgba(236,230,214,.3)] text-gris" },
  none: { label: "Pas de liste", cls: "border border-rose text-rose" },
};

const isPast = (d: string | null) => !!d && new Date(d).getTime() < Date.now();

/** Code de connexion. « ? » : compte créé avant que les codes soient gardés, rempli à sa prochaine connexion. */
function PlayerCode({ known, pin }: { known: boolean; pin?: string | null }) {
  if (pin) return <span className="font-titre text-xl tracking-[.08em] text-acide">{pin}</span>;
  return (
    <span className="text-gris">
      {known ? "?" : "—"}
    </span>
  );
}

export default async function AdminJoueursPage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const current = await getCurrentSeason();
  const next = await getNextSeason();
  // Code d'accès et état des listes : saison à venir si elle est ouverte
  const season = await getListSeason();
  const supabase = await createClient();
  const [{ data: players }, { data: seasonRow }, { data: parts }, { data: last }, { data: pins }] = await Promise.all([
    supabase.from("profiles").select("id, pseudo, first_name, last_name, avatar_path, role").order("pseudo"),
    season ? supabase.from("seasons").select("access_code_hash").eq("id", season.id).single() : Promise.resolve({ data: null }),
    season ? supabase.from("season_participants").select("user_id, list_status").eq("season_id", season.id) : Promise.resolve({ data: [] }),
    supabase.from("seasons").select("year").order("year", { ascending: false }).limit(1).maybeSingle(),
    supabase.rpc("admin_player_pins"),
  ]);
  const status = new Map((parts ?? []).map((p) => [p.user_id, p.list_status as string]));
  const codes = new Map(((pins ?? []) as { user_id: string; pin: string | null }[]).map((p) => [p.user_id, p.pin]));
  const list = (players ?? []).sort((a, b) => (a.role === b.role ? a.pseudo.localeCompare(b.pseudo, "fr") : a.role === "admin" ? -1 : 1));
  const admins = list.filter((p) => p.role === "admin").length;

  const calendar = (s: Season) => (
    <section key={s.id} className="flex flex-col gap-2 d:glass d:gap-1 d:px-6 d:pb-4 d:pt-[22px]">
      <h2 className="titre d:mb-1 d:text-[22px]">Calendrier · saison {s.year}</h2>
      <div className="glass d:border-0 d:bg-transparent">
        <DateRow seasonId={s.id} field="submission_deadline" label="Clôture des listes" value={s.submission_deadline} past={isPast(s.submission_deadline)} />
        <DateRow seasonId={s.id} field="reveal_at" label="Révélation des listes" value={s.reveal_at} past={isPast(s.reveal_at)} />
        <DateRow seasonId={s.id} field="starts_at" label="Début de la saison" value={s.starts_at} past={false} />
        <DateRow seasonId={s.id} field="complicite_deadline" label="Échéance Complicité" value={s.complicite_deadline} past={isPast(s.complicite_deadline)} />
        <DateRow seasonId={s.id} field="jeando_deadline" label="Échéance Jeand'O" value={s.jeando_deadline} past={isPast(s.jeando_deadline)} />
        <DateRow seasonId={s.id} field="ends_at" label="Fin de la saison" value={s.ends_at} past={false} />
      </div>
    </section>
  );

  return (
    <Page>
      <ScreenHeader title="Saison, joueurs et accès" />
      <Body>
        <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[420px_minmax(0,1fr)] d:items-start d:gap-7">
          <div className="flex flex-col gap-[18px] d:gap-6">
            {current && season ? (
              <>
                <section className="flex flex-col gap-2 d:glass d:gap-4 d:px-6 d:pb-5 d:pt-[22px]">
                  <h2 className="titre d:text-[22px]">Code d&apos;accès{next ? ` · saison ${next.year}` : ""}</h2>
                  <AccessCode key={season.id} registrationsOpen={season.registrations_open} hasCode={!!seasonRow?.access_code_hash} />
                </section>
                {next && calendar(next)}
                {calendar(current)}
                {!next && isPast(current.starts_at) && (
                  <section className="flex flex-col gap-3 d:glass d:px-6 d:pb-6 d:pt-[22px]">
                    <h2 className="titre d:text-[22px]">Saison suivante</h2>
                    <CreateSeason year={current.year + 1} preparing />
                  </section>
                )}
                <section className="flex flex-col gap-3 border-rose d:glass d:border d:px-6 d:pb-6 d:pt-[22px]">
                  <h2 className="titre hidden d:block d:text-[22px]">Fin de saison</h2>
                  <ArchiveButton year={current.year} ended={isPast(current.ends_at)} />
                </section>
              </>
            ) : (
              <section className="glass flex flex-col gap-3 p-4">
                <p className="text-sm">Aucune saison en cours.</p>
                <CreateSeason year={(last?.year ?? new Date().getFullYear()) + 1} />
              </section>
            )}
            <section className="flex flex-col gap-2 d:glass d:gap-3 d:px-6 d:pb-6 d:pt-[22px]">
              <h2 className="titre text-jaune d:text-[22px]">Données de démo</h2>
              <DemoButtons />
            </section>
          </div>

          <section className="flex flex-col gap-2 d:glass d:gap-0">
            <div className="flex items-baseline justify-between d:px-4 d:pb-2 d:pt-[18px]">
              <h2 className="titre d:text-[22px]">Joueurs</h2>
              <span className="label d:font-sans d:text-[13px] d:normal-case d:tracking-normal">
                {next ? `Listes ${next.year} · ` : ""}{list.length} joueurs · {admins} admin{admins > 1 ? "s" : ""}
              </span>
            </div>
            {/* Mobile */}
            <div className="glass d:hidden">
              {list.map((p) => {
                const st = LIST[status.get(p.id) ?? "none"];
                return (
                  <div key={p.id} className="ligne flex min-h-14 items-center gap-3 px-3.5 py-2.5">
                    <Avatar pseudo={p.pseudo} url={p.avatar_path} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">{p.pseudo}</span>
                      <span className="block text-xs text-gris">{shortName(p.first_name, p.last_name, "—")}</span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {p.role === "admin" && <span className="tag bg-acide text-[#0B1405]">Admin</span>}
                        {season && <span className={`tag ${st.cls}`}>{st.label}</span>}
                      </span>
                    </span>
                    <PlayerCode known={codes.has(p.id)} pin={codes.get(p.id)} />
                    <PlayerMenu userId={p.id} pseudo={p.pseudo} role={p.role} me={p.id === profile.id} />
                  </div>
                );
              })}
            </div>
            {/* Desktop */}
            <table className="hidden w-full border-collapse text-sm d:table">
              <thead>
                <tr className="border-b border-[rgba(120,140,220,.3)] text-left font-label text-xs uppercase tracking-[.08em] text-gris">
                  <th className="px-4 py-3 font-normal">Pseudo</th>
                  <th className="px-4 py-3 font-normal">Nom</th>
                  <th className="px-4 py-3 font-normal">Code</th>
                  <th className="px-4 py-3 font-normal">Rôle</th>
                  <th className="px-4 py-3 font-normal">Liste</th>
                  <th className="w-16 px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const st = LIST[status.get(p.id) ?? "none"];
                  return (
                    <tr key={p.id} className="border-b border-[rgba(120,140,220,.14)] last:border-b-0 hover:bg-[rgba(120,140,220,.08)]">
                      <td className="h-[53px] px-4">
                        <Link href={`/joueur/${p.id}`} className="flex items-center gap-3 font-bold hover:underline">
                          <Avatar pseudo={p.pseudo} url={p.avatar_path} size={32} />
                          {p.pseudo}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 text-[#C9C3B6]">{shortName(p.first_name, p.last_name, "—")}</td>
                      <td className="px-4">
                        <PlayerCode known={codes.has(p.id)} pin={codes.get(p.id)} />
                      </td>
                      <td className="px-4">{p.role === "admin" && <span className="tag bg-acide text-[#0B1405]">Admin</span>}</td>
                      <td className="px-4">{season && <span className={`tag ${st.cls}`}>{st.label}</span>}</td>
                      <td className="px-4">
                        <PlayerMenu userId={p.id} pseudo={p.pseudo} role={p.role} me={p.id === profile.id} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {[...codes.values()].includes(null) && (
              <p className="text-xs text-gris d:border-t d:border-[rgba(120,140,220,.14)] d:px-4 d:py-3">? : le code s&apos;affichera à la prochaine connexion du joueur.</p>
            )}
          </section>
        </div>
      </Body>
    </Page>
  );
}
