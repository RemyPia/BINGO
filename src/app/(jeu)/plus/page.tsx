import { redirect } from "next/navigation";

/** L'écran Plus a été remplacé par le menu ☰ : les anciens liens et favoris mènent à l'accueil. */
export default function PlusPage() {
  redirect("/accueil");
}
