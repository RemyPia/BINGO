import Link from "next/link";
import { redirect } from "next/navigation";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getProfiles } from "@/lib/carton";
import { getCurrentProfile } from "@/lib/data";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";

type Json = Record<string, unknown> | null;
interface Log {
  id: number;
  actor_id: string | null;
  action: string;
  entity: string;
  before: Json;
  after: Json;
  created_at: string;
}

const FILTERS: [string, string, string[]][] = [
  ["", "Tout", []],
  ["deces", "Décès", ["events", "event_modifiers"]],
  ["listes", "Listes", ["season_participants"]],
  ["bareme", "Barème", ["rule_sets", "age_brackets", "modifiers", "selection_criteria", "special_events"]],
  ["joueurs", "Joueurs", ["profiles", "player_pins", "seasons"]],
];
const TAG: Record<string, string> = {
  events: "Décès",
  event_modifiers: "Décès",
  season_participants: "Listes",
  rule_sets: "Barème",
  age_brackets: "Barème",
  modifiers: "Barème",
  selection_criteria: "Barème",
  special_events: "Barème",
  profiles: "Joueurs",
  player_pins: "Joueurs",
  seasons: "Saison",
  personalities: "Fiche",
};
const EXPORTS: [string, string][] = [
  ["classement", "Classement"],
  ["listes", "Listes des joueurs"],
  ["deces", "Décès et points"],
  ["cheh", "Votes Cheh"],
  ["jokers", "Jokers"],
];

export default async function JournalPage(props: PageProps<"/admin/journal">) {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const sp = await props.searchParams;
  const filter = typeof sp.filtre === "string" ? sp.filtre : "";
  const n = Math.min(500, Number(typeof sp.n === "string" ? sp.n : 40) || 40);
  const supabase = await createClient();
  let q = supabase.from("audit_logs").select("id, actor_id, action, entity, before, after, created_at").order("created_at", { ascending: false }).limit(n);
  const f = FILTERS.find(([k]) => k === filter);
  if (f && f[2].length) q = q.in("entity", f[2]);
  const { data } = await q;
  const logs = (data ?? []) as Log[];

  // Noms : auteurs, joueurs visés, personnalités
  const userIds = new Set<string>();
  const personIds = new Set<string>();
  for (const l of logs) {
    if (l.actor_id) userIds.add(l.actor_id);
    const row = (l.after ?? l.before) as Record<string, string> | null;
    if (row?.user_id) userIds.add(row.user_id);
    if (l.entity === "profiles" && row?.id) userIds.add(row.id);
    if (row?.personality_id) personIds.add(row.personality_id);
    if (l.entity === "personalities" && row?.id) personIds.add(row.id);
  }
  const [profiles, { data: people }] = await Promise.all([
    getProfiles([...userIds]),
    personIds.size ? supabase.from("personalities").select("id, display_name").in("id", [...personIds]) : Promise.resolve({ data: [] }),
  ]);
  const who = (id: string | null | undefined) => {
    const p = id ? profiles.get(id) : undefined;
    return p ? shortName(p.first_name, p.last_name, p.pseudo) : "Le système";
  };
  const pseudo = (id: string | undefined) => (id ? (profiles.get(id)?.pseudo ?? "?") : "?");
  const person = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const name = (id: unknown) => person.get(String(id)) ?? "une personnalité";

  const sentence = (l: Log): string => {
    const a = (l.after ?? {}) as Record<string, unknown>;
    const b = (l.before ?? {}) as Record<string, unknown>;
    switch (l.entity) {
      case "events":
        if (l.action === "delete") return `a supprimé le décès de ${name(b.personality_id)}.`;
        if (l.action === "insert") return a.status === "confirmed" ? `a confirmé le décès de ${name(a.personality_id)}.` : `a enregistré un brouillon de décès : ${name(a.personality_id)}.`;
        if (a.status === "confirmed" && b.status !== "confirmed") return `a confirmé le décès de ${name(a.personality_id)}.`;
        return `a modifié le décès de ${name(a.personality_id)}.`;
      case "event_modifiers":
        return `a ${l.action === "delete" ? "retiré" : "ajouté"} une circonstance (${String(a.modifier_code ?? b.modifier_code)}).`;
      case "season_participants":
        if (a.list_status === "validated" && b.list_status !== "validated") return `a validé la liste de ${pseudo(String(a.user_id))}.`;
        if (a.list_status === "refused" && b.list_status !== "refused") return `a refusé la liste de ${pseudo(String(a.user_id))}${a.rejection_reason ? ` : ${a.rejection_reason}` : ""}.`;
        if (a.list_status === "submitted" && b.list_status !== "submitted") return `a soumis sa liste.`;
        return `a modifié la participation de ${pseudo(String(a.user_id))}.`;
      case "profiles":
        if (l.action === "delete") return `a supprimé le joueur ${String(b.pseudo)}.`;
        if (a.role !== b.role) return a.role === "admin" ? `a nommé ${pseudo(String(a.id))} admin.` : `a retiré le rôle admin de ${pseudo(String(a.id))}.`;
        return `a modifié le profil de ${pseudo(String(a.id))}.`;
      case "player_pins":
        return `a donné un nouveau code à ${pseudo(String(a.user_id))}.`;
      case "personalities":
        if (l.action === "import") return `a refait la base de personnalités (${Number(a.kept).toLocaleString("fr-FR")} fiches, ${Number(a.removed).toLocaleString("fr-FR")} anciennes supprimées).`;
        if (a.photo_path !== b.photo_path) return `a modifié la photo de ${name(a.id)}.`;
        return `a modifié la fiche de ${name(a.id ?? b.id)}.`;
      case "seasons":
        if (l.action === "insert") return `a créé la saison ${a.year}.`;
        if (a.access_code_hash !== b.access_code_hash) return "a généré un nouveau code d'accès.";
        if (a.status === "archived" && b.status !== "archived") return `a archivé la saison ${a.year}.`;
        return "a modifié la saison.";
      default:
        return "a modifié le barème.";
    }
  };
  const dayLabel = (d: string) => {
    const day = new Date(d).toDateString();
    const now = new Date();
    if (day === now.toDateString()) return "Aujourd'hui";
    if (day === new Date(now.getTime() - 86_400_000).toDateString()) return "Hier";
    return new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  };
  const groups: { label: string; items: Log[] }[] = [];
  for (const l of logs) {
    const label = dayLabel(l.created_at);
    if (groups.at(-1)?.label === label) groups.at(-1)!.items.push(l);
    else groups.push({ label, items: [l] });
  }
  const href = (p: Record<string, string>) => {
    const s = new URLSearchParams({ ...(filter ? { filtre: filter } : {}), ...p });
    for (const [k, v] of [...s.entries()]) if (!v) s.delete(k);
    return `/admin/journal${s.size ? `?${s}` : ""}`;
  };

  return (
    <Page>
      <ScreenHeader title="Journal et export" />
      <Body>
        <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[340px_minmax(0,1fr)] d:items-start d:gap-7">
          <section className="flex flex-col gap-2 d:glass d:gap-0">
            <h2 className="titre d:px-4 d:pb-2 d:pt-[18px] d:text-[22px]">Exporter</h2>
            <div className="glass d:border-0 d:bg-transparent">
              {EXPORTS.map(([k, label]) => (
                <a key={k} href={`/admin-export/${k}`} download className="ligne ligne-lien flex min-h-[56px] items-center gap-3 px-4">
                  <span className="flex-1 text-[15px] font-bold">{label}</span>
                  <span className="tag border border-[rgba(236,230,214,.3)] text-gris">CSV</span>
                  <span aria-hidden="true" className="text-gris">
                    ↓
                  </span>
                </a>
              ))}
            </div>
          </section>
          <section className="flex flex-col gap-2.5 d:gap-3">
            <div className="flex flex-col gap-2.5 d:flex-row d:items-center d:justify-between">
              <h2 className="titre d:text-[22px]">Journal</h2>
              <nav className="flex flex-wrap gap-1.5" aria-label="Filtres">
                {FILTERS.map(([k, label]) => (
                  <Link key={k} href={href({ filtre: k, n: "" })} aria-current={filter === k ? "page" : undefined} className="onglet h-[34px] px-3">
                    {label}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="glass">
              {logs.length === 0 && <p className="px-4 py-3 text-sm text-gris">Rien dans le journal.</p>}
              {groups.map((g) => (
                <div key={g.label}>
                  <h3 className="ligne px-4 pb-2.5 pt-3.5 font-label text-sm uppercase tracking-[.08em]">{g.label}</h3>
                  {g.items.map((l) => (
                    <div key={l.id} className="ligne flex min-h-[53px] items-center gap-4 px-4 py-2 text-sm">
                      <span className="w-12 shrink-0 font-label text-[15px] text-gris d:w-20 d:text-lg">{new Date(l.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
                      <span className="min-w-0 flex-1">
                        <b>{who(l.actor_id)}</b> {sentence(l)}
                      </span>
                      <span className="tag hidden border border-[rgba(236,230,214,.3)] text-gris d:inline">{TAG[l.entity] ?? "Autre"}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            {logs.length >= n && (
              <Link href={href({ n: String(n + 40) })} className="btn btn-contour self-center">
                Voir plus
              </Link>
            )}
          </section>
        </div>
      </Body>
    </Page>
  );
}
