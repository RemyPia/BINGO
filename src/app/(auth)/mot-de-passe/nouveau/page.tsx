import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo";
import { AuthForm, Field } from "../../auth-form";
import { updatePassword } from "../../actions";

export default async function NouveauMotDePassePage() {
  if (await isDemoMode()) redirect("/connexion");
  return (
    <>
      <h2 className="titre-ecran">Nouveau mot de passe</h2>
      <AuthForm action={updatePassword} submit="Enregistrer">
        <Field label="Nouveau mot de passe" name="password" type="password" autoComplete="new-password" placeholder="••••••••" />
      </AuthForm>
    </>
  );
}
