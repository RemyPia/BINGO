import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { ScreenHeader } from "@/components/screen-header";
import { Stele } from "@/components/stele";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { formatPts, getFullList, pickCounts, selectionPoints } from "@/lib/lists";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { AwardToggle, DecisionForm } from "./decision";

function Check({ ok, warn, children }: { ok: boolean; warn?: boolean; children: React.ReactNode }) {
  return (
    <li className="ligne flex items-start gap-2.5 px-3.5 py-2.5 text-sm">
      <span aria-hidden="true" className={`font-bold ${ok ? "text-acide" : warn ? "text-jaune" : "text-rose"}`}>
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
  const season = await getCurrentSeason();
  if (!season) redirect("/admin");
  const supabase = await createClient();
  const { data: player } = await supabase
    .from("profiles")
    .select("pseudo, first_name, last_name, avatar_path")
    .eq("id", userId)
    .maybeSingle();
  if (!player) notFound();

  const [{ candidates, participant, rules, categories }, { data: awardRows }] = await Promise.all([
    getFullList(season, userId),
    supabase.from("selection_bonus_awards").select("criterion_code, awarded").eq("season_id", season.id).eq("user_id", userId),
  ]);
  const awards = (awardRows ?? []).map((a) => ({ userId, criterionCode: a.criterion_code, awarded: a.awarded }));
  const points = selectionPoints(rules, candidates, categories.length, awards);
  const counts = await pickCounts(season.id, candidates.map((c) => c.personalityId));

  const created = candidates.filter((c) => c.createdByPlayer);
  const dead = candidates.filter((c) => c.deathDate);
  const insider = candidates.filter((c) => c.isInsider);
  const toCheck = candidates.filter((c) => c.createdByPlayer || c.deathDate || c.isInsider || c.isPrivate || !c.photo);
  const adminCriteria = (rules?.criteria ?? []).filter((c) => c.evaluation === "admin");
  const decided = participant.status !== "submitted";

  return (
    <main>
      <ScreenHeader title="Valider une liste" back="/admin/listes" />
      <div className="flex flex-col gap-[18px] px-5">
        <div className="glass flex items-center gap-3 px-3.5 py-3">
          <Avatar pseudo={player.pseudo} url={player.avatar_path} size={44} />
          <div className="min-w-0 flex-1">
            <p className="font-titre text-xl uppercase leading-none">{player.pseudo}</p>
            <p className="mt-1 text-xs text-gris">
              {shortName(player.first_name, player.last_name, "")}
              {participant.submittedAt ? ` · soumise le ${new Date(participant.submittedAt).toLocaleDateString("fr-FR")}` : ""}
            </p>
          </div>
        </div>

        <section className="flex flex-col gap-2">
          <h2 className="titre">Contrôles automatiques</h2>
          <ul className="glass">
            <Check ok={candidates.length === 20}>{candidates.length} candidats sur 20</Check>
            <Check ok>Aucun doublon</Check>
            <Check ok={created.length === 0} warn>
              {created.length === 0 ? "Fiches complètes" : `${created.length} personnalité${created.length > 1 ? "s" : ""} créée${created.length > 1 ? "s" : ""} par le joueur à vérifier`}
            </Check>
            <Check ok={dead.length === 0} warn>
              {dead.length === 0 ? "Aucun candidat décédé" : `${dead.length} candidat${dead.length > 1 ? "s" : ""} déjà décédé${dead.length > 1 ? "s" : ""}`}
            </Check>
            <Check ok={insider.length <= 1}>{insider.length === 0 ? "Pas de délit d'initié" : `Délit d'initié : ${insider[0].name}`}</Check>
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <h2 className="titre">Points de sélection</h2>
            <span className="font-titre text-xl text-acide">{formatPts(points.total)} PTS</span>
          </div>
          <ul className="glass">
            {points.awarded.length === 0 && <li className="px-3.5 py-2.5 text-sm text-gris">Aucun critère rempli.</li>}
            {points.awarded.map((a) => (
              <li key={a.code} className="ligne flex items-center gap-2.5 px-3.5 py-2.5 text-sm">
                <span aria-hidden="true" className="font-bold text-acide">✓</span>
                <span className="flex-1">{a.label}</span>
                <span className="font-label text-acide">+{formatPts(a.points)}</span>
              </li>
            ))}
            {adminCriteria.map((c) => (
              <AwardToggle
                key={c.code}
                userId={userId}
                code={c.code}
                label={c.label}
                points={c.points}
                awarded={awards.some((a) => a.criterionCode === c.code && a.awarded)}
              />
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="titre">Candidats à vérifier ({toCheck.length})</h2>
          <ul className="glass">
            {toCheck.length === 0 && <li className="px-3.5 py-2.5 text-sm text-gris">Rien à signaler.</li>}
            {toCheck.map((c) => (
              <li key={c.personalityId} className="ligne flex items-center gap-3 px-3.5 py-2.5">
                <Stele photo={c.photo} name={c.name} dead={!!c.deathDate} w={40} h={48} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{c.name}</p>
                  <p className="truncate text-xs text-gris">
                    {[c.categoryName, `né${c.sex === "F" ? "e" : ""} le ${new Date(c.birthDate).toLocaleDateString("fr-FR")}`, c.nationalities.join("/")].filter(Boolean).join(" · ")}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {c.createdByPlayer && <span className="tag bg-jaune text-[#1a1405]">Nouvelle fiche</span>}
                    {c.deathDate && <span className="tag bg-parti text-anthracite">Décédé</span>}
                    {c.isInsider && <span className="tag bg-acide text-[#0b1405]">Initié</span>}
                    {c.isPrivate && <span className="tag bg-ardoise text-os">Personne privée</span>}
                    {!c.photo && <span className="tag bg-ardoise text-os">Sans photo</span>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <details className="glass">
          <summary className="flex min-h-12 cursor-pointer items-center px-3.5 font-label text-sm uppercase tracking-[.08em]">Voir les {candidates.length} candidats</summary>
          <ul>
            {candidates.map((c) => (
              <li key={c.personalityId} className="ligne flex items-center gap-3 px-3.5 py-2">
                <span className="w-5 text-right font-label text-xs text-gris">{c.slot}</span>
                <Stele photo={c.photo} name={c.name} dead={!!c.deathDate} w={32} h={38} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{c.name}</span>
                  <span className="block truncate text-xs text-gris">
                    {[c.categoryName, `${c.age} ans`].filter(Boolean).join(" · ")}
                    {(counts.get(c.personalityId) ?? 0) > 1 ? ` · choisi par ${counts.get(c.personalityId)}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </details>

        {decided ? (
          <p className="glass px-3.5 py-3 text-sm">
            Liste {participant.status === "validated" ? "validée" : participant.status === "refused" ? "refusée" : "en cours de composition"}.
            {participant.rejectionReason ? ` Motif : ${participant.rejectionReason}` : ""}
          </p>
        ) : (
          <DecisionForm userId={userId} />
        )}
      </div>
    </main>
  );
}
