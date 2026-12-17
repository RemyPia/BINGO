import { notFound } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { createClient } from "@/lib/supabase/server";
import { DeathForm } from "../death-form";
import { countBySeason } from "../count";
import { loadDeathContext } from "../load";

export default async function ModifierDecesPage(props: PageProps<"/admin/deces/[id]">) {
  const { id } = await props.params;
  const ctx = await loadDeathContext();
  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("id, status, death_date, announced_on, relative_event_id, cheh_admin_checked, personality_id, personalities (display_name, birth_date, photo_path, sex), event_modifiers (modifier_code)")
    .eq("id", id)
    .maybeSingle();
  if (!ev) notFound();
  const p = ev.personalities as unknown as { display_name: string; birth_date: string; photo_path: string | null; sex: "F" | "M" | "X" | null };
  const { data: sels } = await supabase.from("selections").select("season_id").in("season_id", ctx.ids).eq("personality_id", ev.personality_id);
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
          seasons={ctx.seasons}
        />
      </Body>
    </Page>
  );
}
