import { redirect } from "next/navigation";
import { Bareme } from "@/components/bareme";
import { ScreenHeader } from "@/components/screen-header";
import { getBaremeData } from "@/lib/bareme";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { activateRuleSet, newRuleSetVersion, saveRuleSet } from "../actions";
import { RecalculateButton } from "./recalculate-button";

const STATUS = {
  draft: { label: "Brouillon", cls: "bg-jaune text-[#1A1200]" },
  active: { label: "Actif", cls: "bg-acide text-[#0B1405]" },
  archived: { label: "Archivé", cls: "bg-ardoise text-os" },
};

export default async function AdminBaremePage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = await getCurrentSeason();
  const data = season?.rule_set_id ? await getBaremeData(season.rule_set_id) : null;
  const status = data ? STATUS[data.status] : null;

  return (
    <main>
      <ScreenHeader
        title={`Barème ${season?.year ?? ""}`}
        back="/plus"
        right={status && <span className={`tag text-xs ${status.cls}`}>{status.label}</span>}
      />
      <div className="flex flex-col gap-4 px-5">
        {!data ? (
          <p className="glass p-4 text-sm">Aucun barème pour la saison en cours.</p>
        ) : (
          <>
            <Bareme data={data} editable={data.status === "draft"} save={saveRuleSet} />
            {data.status === "draft" ? (
              <form action={activateRuleSet}>
                <input type="hidden" name="rule_set_id" value={data.ruleSetId} />
                <button type="submit" className="btn btn-contour w-full">
                  Activer et verrouiller
                </button>
              </form>
            ) : (
              <form action={newRuleSetVersion}>
                <input type="hidden" name="rule_set_id" value={data.ruleSetId} />
                <button type="submit" className="btn btn-contour w-full">
                  Nouvelle version
                </button>
              </form>
            )}
            <RecalculateButton />
          </>
        )}
      </div>
    </main>
  );
}
