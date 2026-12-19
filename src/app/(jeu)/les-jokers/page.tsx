import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { JokerBadge } from "@/components/carton";
import { Icon } from "@/components/icons";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { SeasonTabs } from "@/components/season-tabs";
import { getProfiles } from "@/lib/carton";
import { JOKER_LABEL, type JokerType } from "@/lib/carton-types";
import { jokerDeadlines } from "@/lib/calendar";
import { getCurrentProfile, getCurrentSeason, getOpenSeasons, getRuleSet, requireGameAccess, seasonFromParam } from "@/lib/data";
import { parisMoment } from "@/lib/dates";
import { shortName } from "@/lib/names";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";

const ORDER: JokerType[] = ["countdown", "creve", "complicite", "jeando"];
const SECTION: Record<JokerType, string> = { countdown: "Bernadette", creve: "Crève, salaud.e !", complicite: "Complicités", jeando: "Jeand'O" };
const fmtDate = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

interface Row {
  id: string;
  user_id: string;
  type: JokerType;
  predicted_date: string | null;
  selections: { user_id: string; personality_id: string; personalities: { display_name: string } } | null;
}

interface JokerLine {
  id: string;
  type: JokerType;
  author: string;
  name: string;
  dead: string | null;
  predictedDate: string | null;
  /** Joueur visé (Complicité, Jeand'O) : « Prénom N. » */
  target: string | null;
  targetsMe: boolean;
}

/**
 * Les jokers de tout le monde. S'ouvre quand le joueur a posé ses premiers jokers (Bernadette, Crève, Complicités),
 * ou une fois leur échéance passée. Le Jeand'O reste secret jusqu'au décès du candidat (RLS), le sien compris.
 */
export default async function LesJokersPage(props: PageProps<"/les-jokers">) {
  await requireGameAccess();
  const profile = await getCurrentProfile();
  const sp = await props.searchParams;
  const season = await seasonFromParam(sp.saison, await getCurrentSeason());
  const parJoker = sp.vue === "joker";
  const header = <ScreenHeader title="Les jokers" />;
  if (!season) {
    return (
      <Page>
        {header}
        <Body>
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        </Body>
      </Page>
    );
  }

  const supabase = await createClient();
  const isAdmin = profile.role === "admin";
  const [{ data: rows }, ruleSet, { data: events }, { data: parts }, { data: ranks }] = await Promise.all([
    readAll(() =>
      supabase
        .from("jokers")
        .select("id, user_id, type, predicted_date, selections!jokers_target_selection_id_fkey (user_id, personality_id, personalities (display_name))", { count: "exact" })
        .eq("season_id", season.id)
        .order("id"),
    ),
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    supabase.from("events").select("personality_id, death_date").eq("season_id", season.id).eq("status", "confirmed"),
    readAll(() => supabase.from("season_participants").select("user_id", { count: "exact" }).eq("season_id", season.id).in("list_status", ["validated", "locked"]).order("user_id")),
    supabase.from("current_ranking").select("user_id, rank").eq("season_id", season.id),
  ]);
  const all = rows as unknown as Row[];
  const dead = new Map((events ?? []).map((e) => [e.personality_id as string, e.death_date as string]));

  // Verrou : ses premiers jokers posés, ou leur échéance passée (admin : toujours ouvert)
  const deadline = jokerDeadlines(season).complicite;
  const mine = all.filter((j) => j.user_id === profile.id);
  const count = (t: JokerType) => mine.filter((j) => j.type === t).length;
  const complicites = ruleSet?.rules.complicitePerPlayer ?? 2;
  const todo: { type: JokerType; done: number; total: number }[] = [
    { type: "countdown", done: count("countdown"), total: 1 },
    { type: "creve", done: count("creve"), total: 1 },
    { type: "complicite", done: count("complicite"), total: complicites },
  ];
  const posted = todo.every((t) => t.done >= t.total);
  const open = isAdmin || posted || (!!deadline && new Date(deadline) <= new Date());

  if (!open) {
    return (
      <Page>
        {header}
        <Body className="pt-2 d:pt-0">
          <SeasonTabs path="/les-jokers" seasons={await getOpenSeasons()} year={season.year} />
          <section className="glass flex flex-col gap-4 p-5 d:max-w-[560px] d:p-7">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center border border-rose text-rose">
                <Icon name="cadenas" size={22} />
              </span>
              <h2 className="titre">Pose tes jokers d&apos;abord</h2>
            </div>
            <p className="text-sm text-gris">
              Les jokers des autres s&apos;affichent une fois les tiens posés{deadline ? `, ou le ${parisMoment(deadline)}` : ""}.
            </p>
            <ul className="flex flex-col border-t border-[rgba(120,140,220,.2)]">
              {todo.map((t) => (
                <li key={t.type} className="flex min-h-12 items-center gap-3 border-b border-[rgba(120,140,220,.2)]">
                  <JokerBadge type={t.type} size={20} />
                  <span className="flex-1 text-sm">{JOKER_LABEL[t.type]}</span>
                  {t.done >= t.total ? (
                    <span className="font-label text-xs uppercase tracking-[.08em] text-acide">Posé ✓</span>
                  ) : (
                    <span className="font-label text-xs uppercase tracking-[.08em] text-gris">
                      {t.total > 1 ? `${t.done} / ${t.total}` : "À poser"}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <Link href="/jokers" className="btn btn-rose">
              Poser mes jokers
            </Link>
          </section>
        </Body>
      </Page>
    );
  }

  const ids = new Set<string>([...parts.map((p) => p.user_id as string), ...all.map((j) => j.user_id), ...all.map((j) => j.selections?.user_id ?? "")]);
  ids.delete("");
  const profiles = await getProfiles([...ids]);
  const nameOf = (id: string) => {
    const p = profiles.get(id);
    return p ? shortName(p.first_name, p.last_name, p.pseudo) : "?";
  };
  const rankOf = new Map((ranks ?? []).map((r) => [r.user_id as string, Number(r.rank)]));

  const lines: JokerLine[] = all
    // Jeand'O : seulement une fois le candidat mort, même pour son auteur
    .filter((j) => j.type !== "jeando" || dead.has(j.selections?.personality_id ?? ""))
    .map((j) => {
      const targetId = j.selections?.user_id ?? null;
      const onOther = j.type === "complicite" || j.type === "jeando";
      return {
        id: j.id,
        type: j.type,
        author: j.user_id,
        name: j.selections?.personalities.display_name ?? "?",
        dead: dead.get(j.selections?.personality_id ?? "") ?? null,
        predictedDate: j.predicted_date,
        target: onOther && targetId ? nameOf(targetId) : null,
        targetsMe: onOther && targetId === profile.id,
      };
    });

  const players = [...ids]
    .filter((id) => parts.some((p) => p.user_id === id) || lines.some((l) => l.author === id))
    .sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999) || (profiles.get(a)?.pseudo ?? "").localeCompare(profiles.get(b)?.pseudo ?? "", "fr"));
  const total = lines.length;
  // Onglets d'affichage : gardent la saison choisie
  const q = season.year !== (await getCurrentSeason())?.year ? `saison=${season.year}` : "";

  return (
    <Page>
      <ScreenHeader
        title="Les jokers"
        right={
          <span className="font-titre text-xl leading-none d:text-[30px]" aria-label={`${total} jokers posés`}>
            {total} <span className="text-gris">posés</span>
          </span>
        }
      />
      <Body className="gap-3 pt-2 d:gap-6 d:pt-0">
        <SeasonTabs path="/les-jokers" seasons={await getOpenSeasons()} year={season.year} />
        <nav aria-label="Affichage" className="grid grid-cols-2 gap-1.5 d:flex">
          {[
            { href: `/les-jokers${q ? `?${q}` : ""}`, label: "Par joueur", on: !parJoker },
            { href: `/les-jokers?vue=joker${q ? `&${q}` : ""}`, label: "Par joker", on: parJoker },
          ].map((t) => (
            <Link key={t.label} href={t.href} aria-current={t.on ? "page" : undefined} className="onglet d:px-6">
              {t.label}
            </Link>
          ))}
        </nav>

        {parJoker ? (
          <div className="grid gap-3 d:grid-cols-2 d:items-start d:gap-6">
            {ORDER.map((type) => {
              const list = lines
                .filter((l) => l.type === type)
                .sort((a, b) =>
                  type === "countdown" ? (a.predictedDate ?? "").localeCompare(b.predictedDate ?? "") : a.name.localeCompare(b.name, "fr"),
                );
              return (
                <section key={type} className="glass flex flex-col">
                  <div className="flex items-center gap-2.5 px-4 pb-2 pt-3.5">
                    <JokerBadge type={type} size={20} />
                    <h2 className="titre flex-1">{SECTION[type]}</h2>
                    <span className="font-label text-xs uppercase tracking-[.08em] text-gris">{list.length}</span>
                  </div>
                  {list.length === 0 ? (
                    <p className="px-4 pb-4 text-sm text-gris">{type === "jeando" ? "Révélés au décès du candidat." : "Aucun pour l'instant."}</p>
                  ) : (
                    <ul className="flex flex-col pb-1.5">
                      {list.map((l) => (
                        <li key={l.id} className={`flex min-h-12 items-center gap-3 border-t border-[rgba(120,140,220,.15)] px-4 py-2 ${l.author === profile.id ? "bg-[rgba(255,63,164,.1)]" : ""}`}>
                          {type === "countdown" && (
                            <span className="w-[86px] shrink-0 font-titre text-[15px] uppercase leading-tight">{l.predictedDate ? fmtDate(l.predictedDate) : ""}</span>
                          )}
                          <span className="flex min-w-0 flex-1 flex-col">
                            <Candidate l={l} />
                            <span className="truncate text-xs text-gris">
                              {nameOf(l.author)}
                              {l.target && (
                                <>
                                  {" → "}
                                  <span className={l.targetsMe ? "text-rose" : undefined}>{l.targetsMe ? "toi" : l.target}</span>
                                </>
                              )}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <ul className="grid gap-2.5 d:grid-cols-2 d:items-start d:gap-4">
            {players.map((id) => {
              const p = profiles.get(id);
              const own = lines.filter((l) => l.author === id).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
              const me = id === profile.id;
              const rank = rankOf.get(id);
              return (
                <li key={id} className={`glass flex flex-col ${me ? "shadow-[inset_3px_0_0_var(--color-rose)]" : ""}`}>
                  <Link href={`/joueur/${id}`} className="ligne-lien flex min-h-14 items-center gap-3 px-4 py-2.5">
                    <Avatar pseudo={p?.pseudo ?? "?"} url={p?.avatar_path} size={32} />
                    <span className="min-w-0 flex-1 truncate font-bold">{p?.pseudo ?? "?"}</span>
                    {rank && <span className="font-titre text-lg leading-none text-gris">{rank}e</span>}
                  </Link>
                  {own.length === 0 ? (
                    <p className="border-t border-[rgba(120,140,220,.15)] px-4 py-3 text-sm text-gris">Aucun joker posé</p>
                  ) : (
                    <ul className="flex flex-col">
                      {own.map((l) => (
                        <li key={l.id} className="flex min-h-11 items-center gap-3 border-t border-[rgba(120,140,220,.15)] px-4 py-2">
                          <JokerBadge type={l.type} size={18} />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <Candidate l={l} />
                            <span className="truncate text-xs text-gris">
                              {l.type === "countdown" && l.predictedDate ? `Le ${fmtDate(l.predictedDate)}` : null}
                              {l.type === "creve" ? JOKER_LABEL.creve : null}
                              {l.target && (l.targetsMe ? <span className="text-rose">Chez toi</span> : `Chez ${l.target}`)}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Body>
    </Page>
  );
}

function Candidate({ l }: { l: JokerLine }) {
  return (
    <span className={`truncate text-sm ${l.dead ? "text-gris" : ""}`}>
      {l.name}
      {l.dead && <span className="font-label text-[11px] uppercase tracking-[.08em]"> · mort le {fmtDate(l.dead)}</span>}
    </span>
  );
}
