import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { createClient } from "@/lib/supabase/server";

export interface QueueRow {
  user_id: string;
  list_status: string;
  submitted_at: string | null;
  profiles: { pseudo: string; first_name: string | null; last_name: string | null; avatar_path: string | null };
}

export const STATUS: Record<string, { label: string; cls: string; order: number }> = {
  submitted: { label: "Soumise", cls: "border border-jaune text-jaune", order: 0 },
  refused: { label: "Refusée", cls: "border border-rose text-rose", order: 2 },
  draft: { label: "En cours", cls: "border border-[rgba(236,230,214,.45)] text-gris", order: 1 },
  validated: { label: "Validée", cls: "border border-acide text-acide", order: 3 },
  locked: { label: "Verrouillée", cls: "border border-acide text-acide", order: 4 },
};

export const fmtDay = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "");

/** Toutes les participations de la saison, triées : à valider d'abord. */
export async function getQueue(seasonId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("season_participants")
    .select("user_id, list_status, submitted_at, profiles!season_participants_user_id_fkey (pseudo, first_name, last_name, avatar_path)")
    .eq("season_id", seasonId);
  return ((data ?? []) as unknown as QueueRow[]).sort(
    (a, b) =>
      STATUS[a.list_status].order - STATUS[b.list_status].order ||
      (a.submitted_at ?? "").localeCompare(b.submitted_at ?? "") ||
      a.profiles.pseudo.localeCompare(b.profiles.pseudo, "fr"),
  );
}

/** File d'attente « À valider » (colonne gauche en desktop). */
export function Queue({ rows, current }: { rows: QueueRow[]; current?: string }) {
  const pending = rows.filter((r) => r.list_status === "submitted");
  const validated = rows.filter((r) => r.list_status === "validated" || r.list_status === "locked").length;
  const noList = rows.filter((r) => r.list_status === "draft").length;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 className="titre">À valider</h2>
        <span className="text-[13px] text-gris">
          {pending.length} / {rows.length}
        </span>
      </div>
      <div className="glass">
        {pending.length === 0 && <p className="px-4 py-3 text-sm text-gris">Aucune liste en attente.</p>}
        {pending.map((r) => {
          const on = r.user_id === current;
          return (
            <Link
              key={r.user_id}
              href={`/admin/listes/${r.user_id}`}
              aria-current={on ? "page" : undefined}
              className={`ligne ligne-lien flex min-h-[65px] items-center gap-3 px-4 ${on ? "bg-[rgba(108,255,79,.08)] shadow-[inset_4px_0_0_#6CFF4F]" : ""}`}
            >
              <Avatar pseudo={r.profiles.pseudo} url={r.profiles.avatar_path} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{r.profiles.pseudo}</span>
                <span className="block text-[13px] text-gris">Soumise le {fmtDay(r.submitted_at)}</span>
              </span>
              <span className={`tag ${STATUS.submitted.cls}`}>Soumise</span>
            </Link>
          );
        })}
      </div>
      <p className="text-[13px] text-gris">
        {validated} liste{validated > 1 ? "s" : ""} validée{validated > 1 ? "s" : ""} · {noList} joueur{noList > 1 ? "s" : ""} sans liste soumise
      </p>
    </div>
  );
}
