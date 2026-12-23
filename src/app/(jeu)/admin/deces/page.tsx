import Link from "next/link";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { Stele } from "@/components/stele";
import { ageAt } from "@/lib/carton-types";
import { createClient } from "@/lib/supabase/server";
import { HorsBase } from "./hors-base";
import { loadDeathContext } from "./load";

const fmt = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default async function DecesEnregistresPage() {
  const { ids } = await loadDeathContext();
  const supabase = await createClient();
  const watched = supabase.from("death_watch").select("wikidata_id, name, title, description, birth_date, death_date").eq("state", "pending").order("death_date", { ascending: false }).order("views", { ascending: false });
  const { data } = await supabase
    .from("events")
    .select("id, status, death_date, personalities (display_name, birth_date, photo_path)")
    .in("season_id", ids)
    .in("status", ["confirmed", "to_verify"])
    .order("death_date", { ascending: false });
  const rows = (data ?? []) as unknown as { id: string; status: string; death_date: string; personalities: { display_name: string; birth_date: string; photo_path: string | null } }[];
  const { data: pending } = await watched;
  const outside = ((pending ?? []) as { wikidata_id: string; name: string; title: string; description: string | null; birth_date: string | null; death_date: string }[]).map((w) => ({
    id: w.wikidata_id,
    name: w.name,
    description: w.description,
    meta: `${w.birth_date ? `${ageAt(w.birth_date, w.death_date)} ans · ` : ""}${fmt(w.death_date)}`,
    source: `https://fr.wikipedia.org/wiki/${encodeURIComponent(w.title.replace(/ /g, "_"))}`,
    complete: !!w.birth_date,
  }));
  const tag = (s: string) =>
    s === "confirmed" ? <span className="tag border border-acide text-acide">Confirmé</span> : <span className="tag bg-jaune text-[#1a1405]">Brouillon</span>;
  const add = (
    <Link href="/admin/deces/nouveau" className="btn btn-acide min-h-9 px-3 text-sm d:min-h-[46px] d:px-[22px] d:text-base">
      + Saisir un décès
    </Link>
  );

  return (
    <Page>
      <ScreenHeader title="Cimetière" right={add} />
      <Body>
        <HorsBase items={outside} />
        <section className="flex flex-col gap-2 d:gap-3">
          <h2 className="titre">Décès enregistrés</h2>
          {rows.length === 0 && <p className="glass p-4 text-sm text-gris">Aucun décès enregistré.</p>}
          {/* Mobile */}
          <div className="glass d:hidden">
            {rows.map((r) => (
              <Link key={r.id} href={`/admin/deces/${r.id}`} className="ligne ligne-lien flex min-h-14 items-center gap-3 px-3.5 py-2">
                <Stele photo={r.personalities.photo_path} name={r.personalities.display_name} dead={r.status === "confirmed"} w={30} h={35} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{r.personalities.display_name}</span>
                  <span className="block text-xs text-gris">
                    {ageAt(r.personalities.birth_date, r.death_date)} ans · {fmt(r.death_date)}
                  </span>
                </span>
                {tag(r.status)}
                <span aria-hidden="true" className="text-gris">›</span>
              </Link>
            ))}
          </div>
          {/* Desktop */}
          {rows.length > 0 && (
            <div className="glass hidden d:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[rgba(120,140,220,.3)] text-left font-label text-xs uppercase tracking-[.08em] text-gris">
                    <th className="w-20 px-4 py-3" />
                    <th className="px-4 py-3 font-normal">Personnalité</th>
                    <th className="px-4 py-3 font-normal">Âge</th>
                    <th className="px-4 py-3 font-normal">Date du décès</th>
                    <th className="px-4 py-3 font-normal">État</th>
                    <th className="w-16 px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-[rgba(120,140,220,.14)] last:border-b-0 hover:bg-[rgba(120,140,220,.08)]">
                      <td className="h-[53px] px-4">
                        <Stele photo={r.personalities.photo_path} name={r.personalities.display_name} dead={r.status === "confirmed"} w={34} h={40} />
                      </td>
                      <td className="px-4 font-bold">{r.personalities.display_name}</td>
                      <td className="px-4 text-[#C9C3B6]">{ageAt(r.personalities.birth_date, r.death_date)} ans</td>
                      <td className="px-4 text-[#C9C3B6]">{fmt(r.death_date)}</td>
                      <td className="px-4">{tag(r.status)}</td>
                      <td className="px-4">
                        <Link href={`/admin/deces/${r.id}`} aria-label={`Modifier ${r.personalities.display_name}`} className="flex h-10 w-10 items-center justify-center border border-[rgba(120,140,220,.25)] hover:bg-[rgba(120,140,220,.14)]">
                          ✎
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </Body>
    </Page>
  );
}
