import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getListSeason } from "@/lib/data";
import { shortName } from "@/lib/names";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";
import { getQueue, Queue, STATUS } from "./queue";

export default async function AdminListesPage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = await getListSeason();
  if (!season) redirect("/admin");
  const supabase = await createClient();
  const [rows, { data: sels }] = await Promise.all([getQueue(season.id), readAll(() => supabase.from("selections").select("user_id", { count: "exact" }).eq("season_id", season.id).order("id"))]);
  const counts = new Map<string, number>();
  for (const s of sels) counts.set(s.user_id, (counts.get(s.user_id) ?? 0) + 1);

  return (
    <Page>
      <ScreenHeader title={`Valider les listes ${season.year}`} />
      <Body>
        <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[350px_minmax(0,1fr)] d:items-start d:gap-7">
          <Queue rows={rows} />
          <section className="flex flex-col gap-2 d:gap-3">
            <h2 className="titre">Toutes les listes</h2>
            <ul className="glass">
              {rows.map((r) => {
                const st = STATUS[r.list_status];
                const name = shortName(r.profiles.first_name, r.profiles.last_name, "");
                return (
                  <li key={r.user_id}>
                    <Link href={`/admin/listes/${r.user_id}`} className="ligne ligne-lien flex min-h-14 items-center gap-3 px-3.5 py-2 d:px-4">
                      <Avatar pseudo={r.profiles.pseudo} url={r.profiles.avatar_path} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{r.profiles.pseudo}</span>
                        <span className="block truncate text-xs text-gris">
                          {name}
                          {name ? " · " : ""}
                          {counts.get(r.user_id) ?? 0} / 20
                        </span>
                      </span>
                      <span className={`tag ${st.cls}`}>{st.label}</span>
                      <span aria-hidden="true" className="text-lg text-gris">
                        ›
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </Body>
    </Page>
  );
}
