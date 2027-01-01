import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { Stele } from "@/components/stele";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { birthLong, countries, countryName } from "@/lib/identity";
import { formatPts, getFullList, getListMessage, seasonRefDate, selectionPoints } from "@/lib/lists";
import { CROSS_LIST_CRITERIA, LIST_MALUS, REBOOT } from "@/lib/scoring/criteria";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { fmtDay, getQueue, Queue, STATUS } from "../queue";
import { AwardToggle, DecisionForm, MalusCheck } from "./decision";

function Check({ ok, warn, children }: { ok: boolean; warn?: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-start gap-2.5 py-[3px] text-sm d:items-center d:gap-3 d:py-0 d:text-[15px] ${ok ? "" : warn ? "text-jaune d:text-os" : "text-rose d:text-os"}`}>
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center font-bold d:h-6 d:w-6 d:text-sm ${ok ? "text-acide d:bg-acide d:text-[#0B1405]" : warn ? "text-jaune d:bg-jaune d:text-[#1a1405]" : "text-rose d:bg-rose d:text-[#160611]"}`}
      >
        {ok ? "✓" : "⚠"}
      </span>
      <span>{children}</span>
    </li>
  );
}

export default async function ValiderListePage(props: PageProps<"/admin/listes/[userId]">) {
  const { userId } = await props.params;
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = await getListSeason();
  if (!season) redirect("/admin");
  const supabase = await createClient();
  const { data: player } = await supabase.from("profiles").select("pseudo, first_name, last_name, avatar_path").eq("id", userId).maybeSingle();
  if (!player) notFound();

  const [{ candidates, participant, rules, categories }, { data: awardRows }, queue, message] = await Promise.all([
    getFullList(season, userId, { showZombies: true }),
    supabase.from("selection_bonus_awards").select("criterion_code, awarded").eq("season_id", season.id).eq("user_id", userId),
    getQueue(season.id),
    getListMessage(season, userId),
  ]);
  const awards = (awardRows ?? []).map((a) => ({ userId, criterionCode: a.criterion_code, awarded: a.awarded }));
  const points = selectionPoints(rules, candidates, categories.length, seasonRefDate(season), awards);

  const created = candidates.filter((c) => c.createdByPlayer);
  const dead = candidates.filter((c) => c.deathDate);
  const zombies = dead.filter((c) => !c.falseStart);
  const insider = candidates.filter((c) => c.isInsider);
  const toCheck = candidates.filter((c) => c.createdByPlayer || c.deathDate || c.isInsider || c.isPrivate || !c.photo);
  const adminCriteria = (rules?.criteria ?? []).filter((c) => c.evaluation === "admin" && !LIST_MALUS.includes(c.code));
  const malus = (rules?.criteria ?? []).filter((c) => LIST_MALUS.includes(c.code));
  const later = (rules?.criteria ?? []).filter((c) => CROSS_LIST_CRITERIA.includes(c.code)).map((c) => c.label);
  const decided = participant.status !== "submitted";
  const st = STATUS[participant.status];
  const position = queue.findIndex((r) => r.user_id === userId) + 1;
  const name = shortName(player.first_name, player.last_name, "");

  return (
    <Page>
      <ScreenHeader title="Valider une liste" back="/admin/listes" backLabel="Valider les listes" right={<span className="font-label text-sm tracking-[.06em] text-gris d:hidden">{position} / {queue.length}</span>} />
      <Body className="gap-[18px] d:gap-6">
        <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[350px_minmax(0,1fr)] d:items-start d:gap-7">
          <div className="hidden d:sticky d:top-6 d:block">
            <Queue rows={queue} current={userId} />
          </div>
          <div className="flex flex-col gap-[18px] d:gap-5">
            <section className="glass flex items-center gap-3 px-3.5 py-3 d:gap-4 d:px-6 d:py-5">
              <span className="d:hidden">
                <Avatar pseudo={player.pseudo} url={player.avatar_path} size={44} />
              </span>
              <span className="hidden d:block">
                <Avatar pseudo={player.pseudo} url={player.avatar_path} size={52} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-titre text-[22px] uppercase leading-none [overflow-wrap:anywhere] d:text-[34px]">{player.pseudo}</p>
                <p className="mt-1 text-xs text-gris d:text-sm">
                  {[name, participant.submittedAt ? `soumise le ${fmtDay(participant.submittedAt)}` : ""].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className={`tag d:hidden ${st.cls}`}>{st.label}</span>
              <Link href={`/joueur/${userId}?saison=${season.year}`} className="btn btn-contour hidden d:flex">
                Voir les 20 ›
              </Link>
            </section>

            {message && (
              <section className="border border-jaune bg-[rgba(255,201,77,.1)] px-3.5 py-3 d:px-6 d:py-5">
                <h2 className="titre text-jaune d:text-[22px]">Message du joueur</h2>
                <p className="mt-1.5 whitespace-pre-line break-words text-sm d:text-[15px]">{message}</p>
              </section>
            )}

            <section className="flex flex-col gap-2 d:glass d:gap-4 d:px-6 d:pb-6 d:pt-[22px]">
              <h2 className="titre d:text-[22px]">Contrôles automatiques</h2>
              <ul className="glass flex flex-col gap-0.5 px-3.5 py-2.5 d:grid d:grid-cols-2 d:gap-x-8 d:gap-y-3 d:border-0 d:bg-transparent d:p-0">
                <Check ok={candidates.length === 20}>{candidates.length} candidats{candidates.length !== 20 ? " sur 20" : ""}</Check>
                <Check ok>Aucun doublon</Check>
                <Check ok={created.length === 0} warn>
                  {created.length === 0 ? "Fiches complètes" : `${created.length} personnalité${created.length > 1 ? "s" : ""} créée${created.length > 1 ? "s" : ""} par le joueur à vérifier`}
                </Check>
                <Check ok={dead.length === 0} warn>
                  {dead.length === 0 ? "Aucun candidat décédé" : `${dead.length} candidat${dead.length > 1 ? "s" : ""} déjà décédé${dead.length > 1 ? "s" : ""} (${zombies.length ? "malus Zombie" : "Précoce, sans malus"}, la liste reste valable)`}
                </Check>
                <Check ok={insider.length <= 1}>{insider.length === 0 ? "Pas de délit d'initié" : `Délit d'initié : ${insider[0].name}`}</Check>
              </ul>
            </section>

            <section className="flex flex-col gap-2 d:glass d:gap-3.5 d:px-6 d:pb-6 d:pt-[22px]">
              <div className="flex items-baseline justify-between">
                <h2 className="titre d:text-[22px]">Points de sélection</h2>
                <span className="font-titre text-xl text-rose d:text-[28px] d:text-acide">{formatPts(points.total)} PTS</span>
              </div>
              <ul className="glass flex flex-col gap-1 px-3.5 py-2.5 d:gap-3 d:border-0 d:bg-transparent d:p-0">
                {points.awarded.length === 0 && adminCriteria.length === 0 && <li className="text-sm text-gris">Aucun critère rempli.</li>}
                {points.awarded
                  .filter((a) => !adminCriteria.some((c) => c.code === a.code))
                  .map((a) => (
                  <li key={a.code} className="flex items-center gap-2.5 text-sm d:gap-3 d:text-[15px]">
                    <span
                      aria-hidden="true"
                      className={`font-bold d:flex d:h-6 d:w-6 d:items-center d:justify-center d:text-sm ${a.points < 0 ? "text-rose d:bg-rose d:text-[#160611]" : "text-acide d:bg-acide d:text-[#0B1405]"}`}
                    >
                      {a.points < 0 ? "−" : "✓"}
                    </span>
                    <span className="flex-1">{a.label}</span>
                    <span className={`font-titre text-lg d:text-[22px] ${a.points < 0 ? "text-rose" : "text-acide"}`}>
                      {a.points > 0 ? "+" : ""}
                      {formatPts(a.points)}
                    </span>
                  </li>
                ))}
                {adminCriteria.map((c) => (
                  <AwardToggle key={c.code} userId={userId} code={c.code} label={c.label} hint={(c as typeof c & { description?: string | null }).description ?? null} points={c.points} awarded={awards.some((a) => a.criterionCode === c.code && a.awarded)} />
                ))}
              </ul>
              {later.length > 0 && <p className="text-xs text-gris d:text-[13px]">{later.join(", ")} : calculés une fois toutes les listes validées.</p>}
            </section>

            <section className="flex flex-col gap-2 d:glass d:gap-0">
              <div className="flex items-baseline justify-between d:px-4 d:pb-2 d:pt-[18px]">
                <h2 className="titre d:text-[22px]">Candidats à vérifier</h2>
                <Link href={`/joueur/${userId}?saison=${season.year}`} className="text-[13px] text-gris underline d:hidden">
                  Voir les 20 ›
                </Link>
              </div>
              <ul className="glass d:border-0 d:bg-transparent">
                {toCheck.length === 0 && <li className="px-3.5 py-2.5 text-sm text-gris">Rien à signaler.</li>}
                {toCheck.map((c) => (
                  <li key={c.personalityId} className="ligne flex items-center gap-3 px-3.5 py-2 d:min-h-[69px] d:px-4">
                    <Stele photo={c.photo} name={c.name} dead={!!c.deathDate} w={34} h={40} />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold d:text-[15px]">
                        {c.name}
                        {c.createdByPlayer && <span className="tag bg-jaune text-[10px] text-[#1a1405] d:text-xs">Nouvelle fiche</span>}
                        {c.deathDate && <span className="tag bg-parti text-[10px] text-anthracite d:text-xs">Décédé</span>}
                        {c.isInsider && <span className="tag bg-acide text-[10px] text-[#0b1405] d:text-xs">Initié</span>}
                        {!c.photo && <span className="tag bg-ardoise text-[10px] text-os d:text-xs">Sans photo</span>}
                      </p>
                      <p className="truncate text-xs text-gris d:text-[13px]">
                        {[c.isPrivate ? "Personne privée" : null, c.categoryName, birthLong(c.birthDate, c.sex), c.chosenNationality && c.nationalities.length > 1 ? `${countryName(c.chosenNationality)} (choisie)` : countries(c.nationalities)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <Link href={`/admin/personnalites/${c.personalityId}`} className="btn btn-contour min-h-9 px-2.5 text-sm d:min-h-10 d:px-4 d:text-lg">
                      Vérifier
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {malus.map((m) => (
              <MalusCheck
                key={m.code}
                userId={userId}
                code={m.code}
                label={m.label}
                hint={m.code === REBOOT ? "Avait déjà une liste validée et a recréé un compte" : "Soumise après la clôture, coché tout seul"}
                points={m.points}
                checked={awards.some((a) => a.criterionCode === m.code && a.awarded)}
              />
            ))}

            {decided ? (
              <p className="glass px-3.5 py-3 text-sm">
                Liste {participant.status === "validated" || participant.status === "locked" ? "validée" : participant.status === "refused" ? "refusée" : "en cours de composition"}.
                {participant.rejectionReason ? ` Motif : ${participant.rejectionReason}` : ""}
              </p>
            ) : (
              <DecisionForm userId={userId} />
            )}
          </div>
        </div>
      </Body>
    </Page>
  );
}
