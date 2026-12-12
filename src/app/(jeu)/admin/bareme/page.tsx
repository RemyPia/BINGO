import Link from "next/link";
import { redirect } from "next/navigation";
import { Bareme } from "@/components/bareme";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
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
  const actions = data && (
    <>
      <Link href="/regles" className="btn btn-contour w-full d:w-auto">
        Aperçu
      </Link>
      {data.status === "draft" ? (
        <form action={activateRuleSet} className="w-full d:w-auto">
          <input type="hidden" name="rule_set_id" value={data.ruleSetId} />
          <button type="submit" className="btn btn-acide w-full">
            Activer
          </button>
        </form>
      ) : (
        <form action={newRuleSetVersion} className="w-full d:w-auto">
          <input type="hidden" name="rule_set_id" value={data.ruleSetId} />
          <button type="submit" className="btn btn-contour w-full">
            Nouvelle version
          </button>
        </form>
      )}
    </>
  );

  return (
    <Page>
      <ScreenHeader
        title={`Barème ${season?.year ?? ""}`}
        back="/plus"
        backLabel="Plus"
        right={
          <>
            {status && <span className={`tag text-xs d:text-[13px] ${status.cls}`}>{status.label}</span>}
            <span className="hidden items-center gap-3 d:flex">{actions}</span>
          </>
        }
      />
      <Body className="gap-4">
        {!data ? (
          <p className="glass p-4 text-sm">Aucun barème pour la saison en cours.</p>
        ) : (
          <>
            <p className="hidden border border-jaune px-[18px] py-3 text-sm text-[#C9C3B6] d:block">Modifiable jusqu&apos;au début de la saison, verrouillé dès la soumission des listes.</p>
            <Bareme data={data} editable={data.status === "draft"} save={saveRuleSet} />
            <p className="text-center text-[13px] text-gris d:hidden">Modifiable jusqu&apos;au début de la saison, verrouillé dès la soumission des listes.</p>
            <div className="grid grid-cols-2 gap-2.5 d:hidden">{actions}</div>
            <RecalculateButton />
          </>
        )}
      </Body>
    </Page>
  );
}
