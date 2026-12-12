import { redirect } from "next/navigation";
import { ScreenHeader } from "@/components/screen-header";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { Importer } from "./importer";

export default async function ImportPage() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const supabase = await createClient();
  const { count } = await supabase.from("personalities").select("id", { count: "exact", head: true });
  return (
    <main>
      <ScreenHeader title="Base de personnalités" back="/admin" />
      <div className="flex flex-col gap-4 px-5">
        <div className="glass flex items-center justify-between px-4 py-3">
          <span className="label">Personnalités dans la base</span>
          <span className="font-titre text-2xl">{count ?? 0}</span>
        </div>
        <Importer />
      </div>
    </main>
  );
}
