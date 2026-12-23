import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { Stele } from "@/components/stele";
import { ageAt } from "@/lib/carton-types";
import { getCurrentProfile } from "@/lib/data";
import { countries } from "@/lib/identity";
import { normalizeName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { Categories } from "./categories";
import { Doublons, type FicheDoublon } from "./doublons";
import { SansPhoto } from "./sans-photo";

const FILTERS = [
  ["", "Toutes"],
  ["verifier", "À vérifier"],
  ["photo", "Sans photo"],
  ["decedees", "Décédées"],
  ["doublons", "Doublons"],
] as const;

/** Pourquoi deux fiches sont proposées comme doublons (personality_duplicates). */
const MOTIFS: Record<string, string> = {
  date: "Même date de naissance",
  nom: "Même nom",
  lettre: "Une lettre d'écart",
  annee: "Noms proches, même année",
};
const COLONNES = "id, display_name, birth_date, death_date, photo_path, category_id, is_private, created_by, last_verified_at, photo_needs_review, wikidata_id, personality_nationalities (country_code)";

/** Personnalités affichées par page. */
const PAR_PAGE = 100;

export default async function AdminPersonnalitesPage(props: PageProps<"/admin/personnalites">) {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const sp = await props.searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const tab = str("onglet") === "categories" ? "categories" : "personnalites";
  const filter = str("filtre");
  const q = str("q");
  const page = Math.max(1, Math.floor(Number(str("page"))) || 1);
  const supabase = await createClient();

  const [{ data: cats }, { count: toCheck }, { count: noPhoto }, { data: deadRows }] = await Promise.all([
    supabase.from("categories").select("id, name, is_active, sort_order").order("sort_order"),
    supabase.from("personalities").select("id", { count: "exact", head: true }).eq("is_active", true).or("photo_needs_review.eq.true,and(created_by.not.is.null,last_verified_at.is.null)"),
    supabase.from("personalities").select("id", { count: "exact", head: true }).eq("is_active", true).is("photo_path", null),
    supabase.from("events").select("personality_id, death_date").in("status", ["confirmed", "corrected"]),
  ]);
  const deaths = new Map<string, string>((deadRows ?? []).map((e) => [e.personality_id, e.death_date]));
  const catName = new Map((cats ?? []).map((c) => [c.id, c.name]));

  let query = supabase
    .from("personalities")
    .select(COLONNES, { count: "exact" })
    .eq("is_active", true);
  if (q) query = query.ilike("name_normalized", `%${normalizeName(q).replace(/\s+/g, "%")}%`);
  if (filter === "verifier") query = query.or("photo_needs_review.eq.true,and(created_by.not.is.null,last_verified_at.is.null)");
  if (filter === "photo") query = query.is("photo_path", null);
  if (filter === "decedees") query = query.or(["death_date.not.is.null", ...(deaths.size ? [`id.in.(${[...deaths.keys()].slice(0, 300).join(",")})`] : [])].join(","));
  const doublons = tab === "personnalites" && filter === "doublons";
  const { data: people, count } = tab === "personnalites" && !doublons ? await query.order("display_name").order("id").range((page - 1) * PAR_PAGE, page * PAR_PAGE - 1) : { data: [], count: 0 };
  const rows = (people ?? []) as unknown as {
    id: string;
    display_name: string;
    birth_date: string;
    death_date: string | null;
    photo_path: string | null;
    category_id: string | null;
    is_private: boolean;
    created_by: string | null;
    last_verified_at: string | null;
    photo_needs_review: boolean;
    wikidata_id: string | null;
    personality_nationalities: { country_code: string }[];
  }[];
  // Doublons : les paires viennent de la base, puis on charge les fiches concernées
  let paires: { a_id: string; b_id: string; motif: string; a_lists: number; b_lists: number; both_players: string[] }[] = [];
  let erreurDoublons = false;
  if (doublons) {
    const { data, error } = await supabase.rpc("personality_duplicates");
    paires = (data ?? []) as typeof paires;
    erreurDoublons = !!error;
    const ids = [...new Set(paires.flatMap((p) => [p.a_id, p.b_id]))];
    for (let i = 0; i < ids.length; i += 100) {
      const { data: fiches, error: e } = await supabase.from("personalities").select(COLONNES).in("id", ids.slice(i, i + 100));
      if (e) erreurDoublons = true;
      rows.push(...((fiches ?? []) as unknown as typeof rows));
    }
    const parId = new Map(rows.map((r) => [r.id, r]));
    const cherche = normalizeName(q);
    paires = paires.filter((p) => {
      const [a, b] = [parId.get(p.a_id), parId.get(p.b_id)];
      return a && b && (!cherche || [a, b].some((f) => normalizeName(f.display_name).includes(cherche)));
    });
  }
  for (const r of rows) if (r.death_date && !deaths.has(r.id)) deaths.set(r.id, r.death_date);
  const today = new Date().toISOString().slice(0, 10);
  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(filter ? { filtre: filter } : {}), ...patch });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/admin/personnalites${p.size ? `?${p}` : ""}`;
  };
  // Page au-delà de la fin (liste raccourcie, lien ancien) : retour au début
  if (tab === "personnalites" && !doublons && page > 1 && rows.length === 0) redirect(href({}));
  const total = count ?? 0;
  const first = (page - 1) * PAR_PAGE + 1;
  const last = first + rows.length - 1;
  const nf = new Intl.NumberFormat("fr-FR");
  const etat = (r: (typeof rows)[number]) =>
    r.created_by && !r.last_verified_at ? (
      <span className="tag bg-jaune text-[#1a1405]">Créé par un joueur</span>
    ) : r.photo_needs_review ? (
      <span className="tag bg-jaune text-[#1a1405]">Photo à vérifier</span>
    ) : !r.photo_path ? (
      <span className="tag border border-rose text-rose">Sans photo</span>
    ) : null;
  const age = (r: (typeof rows)[number]) => {
    const d = deaths.get(r.id);
    return d ? `${r.birth_date.slice(0, 4)} – ${d.slice(0, 4)}` : `${ageAt(r.birth_date, today)} ans`;
  };
  const infos = (r: (typeof rows)[number]) =>
    [r.category_id ? catName.get(r.category_id) : null, age(r), countries(r.personality_nationalities.map((n) => n.country_code))].filter(Boolean).join(" · ");
  const jour = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
  const parId = new Map(rows.map((r) => [r.id, r]));
  const ficheDoublon = (id: string, listes: number): FicheDoublon => {
    const r = parId.get(id)!;
    return { id, name: r.display_name, photo: r.photo_path, dead: deaths.has(id), naissance: jour.format(new Date(r.birth_date)), infos: infos(r), ajoutee: !r.wikidata_id, listes };
  };

  return (
    <Page>
      <ScreenHeader
        title="Personnalités et catégories"
        right={
          tab === "personnalites" && (
            <Link href="/admin/personnalites/nouvelle" className="btn btn-acide min-h-9 px-3 text-sm d:min-h-[46px] d:px-[22px] d:text-base">
              + Créer
              <span className="hidden d:inline">&nbsp;une personnalité</span>
            </Link>
          )
        }
      />
      <Body className="gap-3.5 d:gap-6">
        <nav className="flex" aria-label="Onglets">
          <Link href="/admin/personnalites" aria-current={tab === "personnalites" ? "page" : undefined} className="onglet flex-1 d:flex-none d:px-[18px]">
            Personnalités
          </Link>
          <Link href="/admin/personnalites?onglet=categories" aria-current={tab === "categories" ? "page" : undefined} className="onglet flex-1 d:flex-none d:px-[18px]">
            Catégories
          </Link>
        </nav>
        {tab === "categories" ? (
          <Categories categories={cats ?? []} />
        ) : (
          <>
            <div className="flex flex-col gap-2.5 d:flex-row d:items-center d:gap-3">
              <form role="search" className="relative flex-1">
                {filter && <input type="hidden" name="filtre" value={filter} />}
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gris">
                  <Icon name="recherche" size={18} />
                </span>
                <input name="q" type="search" defaultValue={q} placeholder="Rechercher une personnalité" className="champ pl-11 d:min-h-[46px]" />
              </form>
              <div className="flex flex-wrap gap-1.5">
                {FILTERS.map(([v, label]) => (
                  <Link key={v} href={href({ filtre: v })} aria-current={filter === v ? "page" : undefined} className="onglet h-[34px] px-3 d:h-[34px]">
                    {label}
                    {v === "verifier" && toCheck ? ` · ${toCheck}` : ""}
                    {v === "photo" && noPhoto ? ` · ${noPhoto}` : ""}
                  </Link>
                ))}
              </div>
            </div>
            {doublons ? (
              <section className="glass">
                <p className="px-4 pb-1 pt-3 text-[13px] text-gris">
                  {erreurDoublons ? "Recherche des doublons impossible. Recharge la page." : paires.length ? `${paires.length} doublon${paires.length > 1 ? "s" : ""} possible${paires.length > 1 ? "s" : ""}` : "Aucun doublon."}
                </p>
                <Doublons paires={paires.map((p) => ({ motif: MOTIFS[p.motif] ?? p.motif, a: ficheDoublon(p.a_id, p.a_lists), b: ficheDoublon(p.b_id, p.b_lists), joueurs: p.both_players }))} />
              </section>
            ) : (
            <section className="glass">
              <div className="flex items-baseline justify-between px-4 pb-1 pt-3 text-[13px] text-gris">
                <span>
                  {nf.format(total)} personnalité{total > 1 ? "s" : ""}
                  {total > rows.length ? ` · ${nf.format(first)} à ${nf.format(last)}` : ""}
                </span>
                <span>Tri : A → Z</span>
              </div>
              {filter === "photo" ? (
                <SansPhoto
                  fiches={rows.map((r) => ({
                    id: r.id,
                    name: r.display_name,
                    birthDate: r.birth_date,
                    infos: [r.category_id ? catName.get(r.category_id) : null, age(r), countries(r.personality_nationalities.map((n) => n.country_code))].filter(Boolean).join(" · "),
                    recherche: !r.is_private && ageAt(r.birth_date, today) >= 18,
                  }))}
                />
              ) : (
                <>
                  {/* Mobile */}
                  <div className="d:hidden">
                    {rows.map((r) => (
                      <Link key={r.id} href={`/admin/personnalites/${r.id}`} className="ligne ligne-lien flex min-h-14 items-center gap-3 px-3.5 py-2">
                        <Stele photo={r.photo_path} name={r.display_name} dead={deaths.has(r.id)} w={30} h={35} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">{r.display_name}</span>
                          <span className="block truncate text-xs text-gris">{[r.category_id ? catName.get(r.category_id) : null, age(r), countries(r.personality_nationalities.map((n) => n.country_code))].filter(Boolean).join(" · ")}</span>
                        </span>
                        {etat(r)}
                      </Link>
                    ))}
                  </div>
                  {/* Desktop */}
                  <table className="hidden w-full border-collapse text-sm d:table">
                    <thead>
                      <tr className="border-b border-[rgba(120,140,220,.3)] text-left font-label text-xs uppercase tracking-[.08em] text-gris">
                        <th className="w-20 px-4 py-3" />
                        <th className="px-4 py-3 font-normal">Nom</th>
                        <th className="px-4 py-3 font-normal">Catégorie</th>
                        <th className="px-4 py-3 font-normal">Âge</th>
                        <th className="px-4 py-3 font-normal">Pays</th>
                        <th className="px-4 py-3 font-normal">État</th>
                        <th className="w-16 px-4 py-3" />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id} className="border-b border-[rgba(120,140,220,.14)] last:border-b-0 hover:bg-[rgba(120,140,220,.08)]">
                          <td className="h-[53px] px-4">
                            <Stele photo={r.photo_path} name={r.display_name} dead={deaths.has(r.id)} w={34} h={40} />
                          </td>
                          <td className="px-4 font-bold">{r.display_name}</td>
                          <td className="px-4 text-[#C9C3B6]">{r.category_id ? catName.get(r.category_id) : "—"}</td>
                          <td className="px-4 text-[#C9C3B6]">{age(r)}</td>
                          <td className="px-4 text-[#C9C3B6]">{countries(r.personality_nationalities.map((n) => n.country_code)) || "—"}</td>
                          <td className="px-4">{etat(r)}</td>
                          <td className="px-4">
                            <Link href={`/admin/personnalites/${r.id}`} aria-label={`Modifier ${r.display_name}`} className="flex h-10 w-10 items-center justify-center border border-[rgba(120,140,220,.25)] hover:bg-[rgba(120,140,220,.14)]">
                              ✎
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              {rows.length === 0 && <p className="px-4 py-4 text-sm text-gris">Aucune personnalité.</p>}
            </section>
            )}
            {total > PAR_PAGE && (
              <nav className="flex flex-wrap justify-center gap-2.5" aria-label="Pages">
                {page > 1 && (
                  <Link href={href({ page: page > 2 ? String(page - 1) : "" })} className="btn btn-contour">
                    ← Précédents
                  </Link>
                )}
                {last < total && (
                  <Link href={href({ page: String(page + 1) })} className="btn btn-contour">
                    Voir les {Math.min(PAR_PAGE, total - last)} suivants →
                  </Link>
                )}
              </nav>
            )}
          </>
        )}
      </Body>
    </Page>
  );
}
