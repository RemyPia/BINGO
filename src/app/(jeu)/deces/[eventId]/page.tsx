import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { PickerChips, PierreTombale } from "@/components/candidate-panel";
import { ChehVote } from "@/components/cheh-vote";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getPickers, getProfiles, latestRunId } from "@/lib/carton";
import { ageAt, fmtPts, JOKER_LABEL, type JokerType } from "@/lib/carton-types";
import { getCurrentProfile, getRuleSet } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

interface Line {
  userId: string;
  points: number;
  formula: string;
}

const fmtX = (n: number) => String(n).replace(".", ",");
const isFuture = (d: string | null) => !!d && new Date(d).getTime() > Date.now();

export default async function DecesPage(props: PageProps<"/deces/[eventId]">) {
  const { eventId } = await props.params;
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("id, season_id, personality_id, death_date, cheh_closes_at, status, personalities (display_name, birth_date, photo_path, description)")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev) notFound();
  const person = ev.personalities as unknown as { display_name: string; birth_date: string; photo_path: string | null; description: string | null };
  const { data: season } = await supabase.from("seasons").select("rule_set_id, reveal_at").eq("id", ev.season_id).single();
  const [ruleSet, runId, { data: tally }, { data: myVote }, { data: mods }, pickersByPerson] = await Promise.all([
    season?.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    latestRunId(ev.season_id),
    supabase.rpc("cheh_tally", { p_event_id: eventId }),
    supabase.from("cheh_votes").select("vote").eq("event_id", eventId).eq("user_id", profile.id).maybeSingle(),
    supabase.from("event_modifiers").select("modifier_code").eq("event_id", eventId),
    getPickers([ev.season_id], [ev.personality_id]),
  ]);
  const rules = ruleSet?.rules ?? null;
  // Avant la révélation, un joueur ne lit que sa propre liste : le compte serait faux, on ne montre rien
  const revealed = !!season?.reveal_at && new Date(season.reveal_at) <= new Date();
  const pickers = revealed || profile.role === "admin" ? (pickersByPerson.get(ev.personality_id)?.[ev.season_id] ?? []) : [];
  const { data: scores } = runId
    ? await supabase.from("scores").select("user_id, kind, base, multiplier, points, detail").eq("score_run_id", runId).eq("event_id", eventId)
    : { data: [] };
  const rows = (scores ?? []) as { user_id: string; kind: string; base: number; multiplier: number; points: number; detail: Record<string, unknown> }[];
  const profiles = await getProfiles([
    ...new Set(rows.flatMap((r) => [r.user_id, r.detail.jeandoBy as string | undefined, r.detail.holder as string | undefined]).filter((x): x is string => !!x)),
  ]);
  const name = (id?: string) => (id ? (profiles.get(id)?.pseudo ?? "?") : "?");

  // Étiquettes : tranche d'âge et circonstances retenues dans le calcul (malus en rose)
  const labelOf = (code: string) => rules?.ageBrackets.find((b) => b.code === code)?.label ?? rules?.modifiers.find((m) => m.code === code)?.label ?? code;
  const factorMap = new Map<string, number>();
  for (const r of rows) for (const f of ((r.detail.factors as { code: string; x: number }[]) ?? [])) factorMap.set(f.code, f.x);
  if (!factorMap.size) {
    const age = ageAt(person.birth_date, ev.death_date);
    const b = rules?.ageBrackets.find((br) => (br.minAge === null || age >= br.minAge) && (br.maxAge === null || age <= br.maxAge));
    if (b) factorMap.set(b.code, b.multiplier ?? 1);
    for (const m of mods ?? []) {
      const def = rules?.modifiers.find((mm) => mm.code === m.modifier_code);
      if (def) factorMap.set(def.code, def.multiplier ?? 1);
    }
  }
  const tags = [...factorMap.entries()];

  // Points par joueur
  const lines = new Map<string, Line>();
  for (const r of rows) {
    const cur = lines.get(r.user_id) ?? { userId: r.user_id, points: 0, formula: "" };
    cur.points += Number(r.points);
    if (r.kind === "death") {
      const factors = (r.detail.factors as { x: number }[]) ?? [];
      cur.formula = r.detail.jeandoBy
        ? `Annulé par le Jeand'O de ${name(r.detail.jeandoBy as string)}`
        : r.detail.replacedByCountdown
          ? "Remplacé par Le Bernadette"
          : [fmtX(Number(r.base)), ...factors.map((f) => fmtX(f.x))].join(" × ");
    } else if (r.kind === "joker" && r.detail.joker === "complicite") {
      cur.formula = cur.formula || `Complicité sur la liste de ${name(r.detail.holder as string)}`;
    } else if (r.kind === "joker" || r.kind === "special") {
      const bonus =
        r.kind === "special"
          ? (rules?.specialEvents.find((e) => e.code === r.detail.special)?.label ?? "Événement spécial")
          : JOKER_LABEL[r.detail.joker as JokerType];
      cur.formula = cur.formula ? `${cur.formula} + ${bonus}` : bonus;
    } else if (r.kind === "cheh_bonus" && !cur.formula) {
      cur.formula = "Bonus Cheh";
    }
    lines.set(r.user_id, cur);
  }
  const list = [...lines.values()].sort((a, b) => b.points - a.points);
  const open = isFuture(ev.cheh_closes_at);
  const t = (tally as { yes: number; no: number; players: number }[] | null)?.[0] ?? { yes: 0, no: 0, players: 0 };

  const tomb = (
    <section className="flex flex-col items-center gap-3.5 d:gap-6">
      <div className="d:hidden">
        <PierreTombale name={person.display_name} photo={person.photo_path} birthDate={person.birth_date} deathDate={ev.death_date} age={ageAt(person.birth_date, ev.death_date)} />
      </div>
      <div className="hidden d:block">
        <div className="origin-top scale-[1.17]">
          <PierreTombale name={person.display_name} photo={person.photo_path} birthDate={person.birth_date} deathDate={ev.death_date} age={ageAt(person.birth_date, ev.death_date)} size="lg" />
        </div>
        <div className="h-12" />
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {tags.map(([code, x]) => (
            <span key={code} className={`whitespace-nowrap border px-2 py-1 font-label text-xs uppercase tracking-[.06em] d:text-[13px] ${x < 1 ? "border-[rgba(255,63,164,.6)] text-rose" : "border-[rgba(236,230,214,.45)] text-os"}`}>
              {labelOf(code)} ×{fmtX(x)}
            </span>
          ))}
        </div>
      )}
      {person.description && <p className="text-center text-sm text-[#C9C3B6]">{person.description}</p>}
    </section>
  );

  return (
    <Page>
      <ScreenHeader title="Décès" back="/hall-of-fame" backLabel="Hall of Fame" />
      <Body className="gap-3.5 d:gap-6">
        <div className="flex flex-col gap-3.5 d:grid d:grid-cols-[440px_minmax(0,1fr)] d:items-start d:gap-7">
          <div className="flex flex-col gap-3.5 d:gap-[30px]">
            {tomb}
            <PickerChips pickers={pickers} />
            {ev.cheh_closes_at && (open || t.yes + t.no > 0) && (
              <ChehVote
                eventId={eventId}
                name={person.display_name}
                closesAt={open ? ev.cheh_closes_at : null}
                myVote={myVote ? myVote.vote : null}
                yes={t.yes}
                players={t.players}
                threshold={rules?.chehThreshold ?? 0.5}
              />
            )}
          </div>
          <section className="flex flex-col gap-2 d:glass d:gap-0">
            <h2 className="titre d:px-4 d:pb-2 d:pt-[18px] d:text-[22px]">Points par joueur</h2>
            <div className="glass d:border-0 d:bg-transparent">
              {list.length === 0 && <p className="px-3 py-3 text-sm text-gris">Les points apparaîtront au prochain calcul.</p>}
              {list.map((l) => {
                const me = l.userId === profile.id;
                return (
                  <Link
                    key={l.userId}
                    href={`/joueur/${l.userId}`}
                    className={`ligne ligne-lien flex min-h-12 items-center gap-3 px-3 d:min-h-[65px] d:px-4 ${me ? "bg-[rgba(255,63,164,.16)] d:bg-[rgba(255,63,164,.32)] d:shadow-[inset_4px_0_0_#FF3FA4]" : ""}`}
                  >
                    <Avatar pseudo={name(l.userId)} url={profiles.get(l.userId)?.avatar_path} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold d:text-[15px]">
                        {name(l.userId)}
                        {me && " · toi"}
                      </span>
                      <span className="block truncate text-xs text-gris d:text-[13px]">{l.formula}</span>
                    </span>
                    <span className={`whitespace-nowrap font-titre text-lg uppercase d:text-2xl ${l.points > 0 ? "text-acide" : "text-gris"}`}>{l.points > 0 ? `+${fmtPts(l.points)}` : "0"}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </Body>
    </Page>
  );
}
