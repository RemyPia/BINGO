import { redirect } from "next/navigation";
import { SAISONS_VISIBLES } from "@/lib/options";

/** Tant que la page est masquée, les anciens liens et favoris mènent à l'accueil. */
export default function SaisonsLayout({ children }: { children: React.ReactNode }) {
  if (!SAISONS_VISIBLES) redirect("/accueil");
  return children;
}
