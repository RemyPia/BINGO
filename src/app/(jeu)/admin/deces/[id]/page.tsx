import { notFound } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { createClient } from "@/lib/supabase/server";
import { DeathForm } from "../death-form";
import { countBySeason } from "../count";
import { loadDeathContext } from "../load";

const hasPassed = (d: string) => new Date(d).getTime() <= Date.now();

export default async function ModifierDecesPage(props: PageProps<"/admin/deces/[id]">) {
  const { id } = await props.params;
  const ctx = await loadDeathContext();
  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("id, status, death_date, announced_on, relative_event_id, cheh_admin_checked, cheh_closes_at, season_id, personality_id, personalities (display_name, birth_date, photo_path, sex), event_modifiers (modifier_code)")
    .eq("id", id)
    .maybeSingle();
  if (!ev) notFound();
  const p = ev.personalities as unknown as { display_name: string; birth_date: string; photo_path: string | null; sex: "F" | "M" | "X" | null };
  const { data: sels } = await supabase.from("selections").select("season_id").in("season_id", ctx.ids).eq("personality_id", ev.personality_id);
  // Vote Cheh terminé : son résultat entre dans le calcul affiché
  const closed = !!ev.cheh_closes_at && hasPassed(ev.cheh_closes_at);
  const { data: tally } = closed ? await supabase.rpc("cheh_tally", { p_event_id: id }) : { data: null };
  const t = (tally as { yes: number; no: number; players: number }[] | null)?.[0];
  const rules = ctx.seasons.find((s) => s.id === ev.season_id)?.vote;
  const base = rules?.base === "voters" ? (t?.yes ?? 0) + (t?.no ?? 0) : (t?.players ?? 0);
  const chehResult = t && rules ? base > 0 && t.yes / base > rules.threshold : null;
  return (
    <Page>
      <ScreenHeader title="Modifier un décès" back="/admin/deces" backLabel="Décès" />
      <Body>
        <DeathForm
          eventId={ev.id}
          confirmed={ev.status === "confirmed"}
          person={{ id: ev.personality_id, name: p.display_name, birthDate: p.birth_date, photo: p.photo_path, sex: p.sex, lists: countBySeason(sels ?? []) }}
          date={ev.death_date}
          announced={ev.announced_on ?? ""}
          relativeId={ev.relative_event_id ?? ""}
          selected={((ev.event_modifiers ?? []) as { modifier_code: string }[]).map((m) => m.modifier_code)}
          cheh={ev.cheh_admin_checked === true}
          chehResult={chehResult}
          seasons={ctx.seasons}
        />
      </Body>
    </Page>
  );
}
