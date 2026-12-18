import Link from "next/link";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { latestRunId } from "@/lib/carton";
import { ageAt, fmtPts } from "@/lib/carton-types";
import { getCurrentSeason, getRuleSet, requireGameAccess } from "@/lib/data";
import { potential } from "@/lib/lists";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const SHORT = ["Janv", "Fév", "Mars", "Avr", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"];

interface Death {
  id: string;
  name: string;
  photo: string | null;
  age: number;
  date: string;
  pickers: number;
  points: number;
}

function Silhouette({ big }: { big?: boolean }) {
  return (
    <span aria-hidden="true" className={`block shrink-0 overflow-hidden bg-[#2A2F5E] ${big ? "h-11 w-[38px]" : "h-[35px] w-[30px]"}`} style={{ borderRadius: "16px 16px 2px 2px" }}>
      <svg viewBox="0 0 100 100" className="block h-full w-full">
        <circle cx="50" cy="40" r="17" fill="#5A6199" />
        <path d="M16 104c0-22 15-36 34-36s34 14 34 36z" fill="#5A6199" />
      </svg>
    </span>
  );
}

function DeathRow({ d }: { d: Death }) {
  const cited = d.pickers > 0;
  const day = new Date(d.date);
  return (
    <Link href={`/deces/${d.id}`} className={`ligne ligne-lien flex items-center gap-2.5 py-[5px] d:min-h-[59px] d:gap-3.5 d:px-4 d:py-0 ${cited ? "text-os" : "text-gris"}`}>
      {cited && d.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.photo} alt="" className="block h-[35px] w-[30px] shrink-0 object-cover object-top grayscale d:h-11 d:w-[38px]" style={{ borderRadius: "16px 16px 2px 2px" }} />
      ) : (
        <>
          <span className="d:hidden">
            <Silhouette />
          </span>
          <span className="hidden d:block">
            <Silhouette big />
          </span>
        </>
      )}
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[13px] font-bold d:text-[15px] ${cited ? "" : "text-[#C9C3B6]"}`}>{d.name}</span>
        <span className="block truncate text-[11px] text-gris d:text-[13px]">
          {d.age} ans · {day.getDate()} {MONTHS[day.getMonth()]} · {cited ? `choisi par ${d.pickers} joueur${d.pickers > 1 ? "s" : ""}` : "non cité"}
        </span>
      </span>
      {cited ? (
        <span className="whitespace-nowrap font-titre text-sm text-acide d:text-[22px]">+{fmtPts(d.points)} PTS</span>
      ) : (
        <span className="whitespace-nowrap font-titre text-sm text-rose line-through d:text-[22px]">{fmtPts(d.points)} PTS</span>
      )}
    </Link>
  );
}

export default async function HallOfFamePage() {
  await requireGameAccess();
  const season = await getCurrentSeason();
  if (!season) {
    return (
      <Page>
        <ScreenHeader title="Hall of Fame" />
        <Body>
          <p className="glass p-4 text-sm">Aucune saison n&apos;est ouverte pour le moment.</p>
        </Body>
      </Page>
    );
  }
  const supabase = await createClient();
  const [{ data: events }, ruleSet, runId] = await Promise.all([
    supabase
      .from("events")
      .select("id, personality_id, death_date, personalities (display_name, birth_date, photo_path)")
      .eq("season_id", season.id)
      .eq("status", "confirmed")
      .order("death_date", { ascending: false }),
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    latestRunId(season.id),
  ]);
  const evs = (events ?? []) as unknown as { id: string; personality_id: string; death_date: string; personalities: { display_name: string; birth_date: string; photo_path: string | null } }[];
  const ids = evs.map((e) => e.personality_id);
  const [{ data: picks }, { data: scores }] = await Promise.all([
    ids.length ? readAll(() => supabase.from("selections").select("personality_id", { count: "exact" }).eq("season_id", season.id).in("personality_id", ids).order("id")) : Promise.resolve({ data: [] }),
    runId && evs.length ? readAll(() => supabase.from("scores").select("event_id, points", { count: "exact" }).eq("score_run_id", runId).eq("kind", "death").in("event_id", evs.map((e) => e.id)).order("id")) : Promise.resolve({ data: [] }),
  ]);
  const pickCount = new Map<string, number>();
  for (const p of (picks ?? []) as { personality_id: string }[]) pickCount.set(p.personality_id, (pickCount.get(p.personality_id) ?? 0) + 1);
  const earned = new Map<string, number>();
  for (const s of (scores ?? []) as { event_id: string; points: number }[]) earned.set(s.event_id, (earned.get(s.event_id) ?? 0) + Number(s.points));

  const deaths: Death[] = evs.map((e) => {
    const pickers = pickCount.get(e.personality_id) ?? 0;
    return {
      id: e.id,
      name: e.personalities.display_name,
      photo: e.personalities.photo_path,
      age: ageAt(e.personalities.birth_date, e.death_date),
      date: e.death_date,
      pickers,
      points: pickers > 0 ? (earned.get(e.id) ?? 0) : potential(ruleSet?.rules ?? null, e.personalities.birth_date, e.death_date).points,
    };
  });
  const byMonth = new Map<number, Death[]>();
  for (const d of deaths) {
    const m = new Date(d.date).getMonth();
    byMonth.set(m, [...(byMonth.get(m) ?? []), d]);
  }
  const months = [...byMonth.keys()].sort((a, b) => {
    const da = byMonth.get(a)![0].date;
    const db = byMonth.get(b)![0].date;
    return db.localeCompare(da);
  });
  const current = months[0];

  return (
    <Page>
      <ScreenHeader title="Hall of Fame" />
      <Body className="gap-3 pt-1.5 d:gap-6 d:pt-0">
        <nav aria-label="Mois" className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] d:mx-0 d:grid d:grid-cols-12 d:gap-0 d:px-0">
          {SHORT.map((label, m) =>
            byMonth.has(m) ? (
              <a
                key={m}
                href={`#m-${m}`}
                aria-current={m === current ? "true" : undefined}
                className={`flex h-[30px] shrink-0 items-center justify-center border px-3 font-label text-[13px] uppercase tracking-[.06em] d:h-10 ${m === current ? "border-rose bg-rose text-[#0B0E26]" : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)] text-os hover:bg-[rgba(40,50,110,.7)]"}`}
              >
                {label}
              </a>
            ) : (
              <span key={m} aria-disabled="true" className="flex h-[30px] shrink-0 items-center justify-center border border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.35)] px-3 font-label text-[13px] uppercase tracking-[.06em] text-[#5A6199] d:h-10">
                {label}
              </span>
            ),
          )}
        </nav>
        {months.length === 0 && <p className="glass p-4 text-sm">Aucun décès pour le moment.</p>}
        <div className="flex flex-col gap-3 d:block d:columns-2 d:gap-7">
          {months.map((m) => {
            const list = byMonth.get(m)!;
            const lost = list.filter((d) => d.pickers === 0).reduce((s, d) => s + d.points, 0);
            return (
              <section key={m} id={`m-${m}`} className="flex scroll-mt-2.5 flex-col gap-1.5 d:glass d:mb-7 d:break-inside-avoid d:gap-0">
                <div className="flex items-baseline justify-between d:px-4 d:pb-2 d:pt-[18px]">
                  <h2 className="titre d:font-titre d:text-[28px]">{MONTHS[m].charAt(0).toUpperCase() + MONTHS[m].slice(1)}</h2>
                  {lost > 0 && <span className="font-label text-[13px] tracking-[.06em] text-rose d:text-base">{fmtPts(lost)} PTS PERDUS</span>}
                </div>
                <div className="glass px-3.5 d:border-0 d:bg-transparent d:px-0">
                  {list.map((d) => (
                    <DeathRow key={d.id} d={d} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </Body>
    </Page>
  );
}
