import { redirect } from "next/navigation";
import { JOURNAL_VISIBLE } from "@/lib/options";

/** Tant que la page est masquée, les anciens liens et favoris mènent à l'accueil. */
export default function JournalLayout({ children }: { children: React.ReactNode }) {
  if (!JOURNAL_VISIBLE) redirect("/accueil");
  return children;
}
