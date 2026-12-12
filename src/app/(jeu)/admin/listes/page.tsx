import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { shortName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";

const STATUS: Record<string, { label: string; cls: string; order: number }> = {
  submitted: { label: "Soumise", cls: "bg-jaune text-[#1a1405]", order: 0 },
  refused: { label: "Refusée", cls: "bg-rose text-[#160611]", order: 2 },
  draft: { label: "En cours", cls: "bg-ardoise text-os", order: 1 },
  validated: { label: "Validée", cls: "bg-acide text-[#0b1405]", order: 3 },
  locked: { label: "Verrouillée", cls: "bg-acide text-[#0b1405]", order: 4 },
};

export default async function AdminListesPage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = await getCurrentSeason();
  if (!season) redirect("/admin");
  const supabase = await createClient();
  const [{ data: parts }, { data: sels }] = await Promise.all([
    supabase
      .from("season_participants")
      .select("user_id, list_status, submitted_at, profiles!season_participants_user_id_fkey (pseudo, first_name, last_name, avatar_path)")
      .eq("season_id", season.id),
    supabase.from("selections").select("user_id").eq("season_id", season.id),
  ]);
  const counts = new Map<string, number>();
  for (const s of sels ?? []) counts.set(s.user_id, (counts.get(s.user_id) ?? 0) + 1);
  const rows = ((parts ?? []) as unknown as {
    user_id: string;
    list_status: string;
    submitted_at: string | null;
    profiles: { pseudo: string; first_name: string | null; last_name: string | null; avatar_path: string | null };
  }[]).sort(
    (a, b) =>
      STATUS[a.list_status].order - STATUS[b.list_status].order ||
      (a.submitted_at ?? "").localeCompare(b.submitted_at ?? "") ||
      a.profiles.pseudo.localeCompare(b.profiles.pseudo, "fr"),
  );
  const toValidate = rows.filter((r) => r.list_status === "submitted").length;

  return (
    <main>
      <ScreenHeader title="Valider les listes" back="/admin" right={<span className="font-label text-sm text-jaune">{toValidate} à valider</span>} />
      <ul className="glass mx-5">
        {rows.map((r) => {
          const st = STATUS[r.list_status];
          return (
            <li key={r.user_id} className="ligne">
              <Link href={`/admin/listes/${r.user_id}`} className="flex min-h-14 items-center gap-3 px-3.5 py-2">
                <Avatar pseudo={r.profiles.pseudo} url={r.profiles.avatar_path} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{r.profiles.pseudo}</span>
                  <span className="block truncate text-xs text-gris">
                    {shortName(r.profiles.first_name, r.profiles.last_name, "")}
                    {shortName(r.profiles.first_name, r.profiles.last_name, "") ? " · " : ""}
                    {counts.get(r.user_id) ?? 0} / 20
                  </span>
                </span>
                <span className={`tag ${st.cls}`}>{st.label}</span>
                <span aria-hidden="true" className="text-lg text-gris">›</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
