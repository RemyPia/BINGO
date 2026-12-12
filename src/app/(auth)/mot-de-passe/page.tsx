import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo";
import Link from "next/link";
import { AuthForm, Field } from "../auth-form";
import { requestPasswordReset } from "../actions";

export default async function MotDePassePage() {
  if (await isDemoMode()) redirect("/connexion");
  return (
    <>
      <h2 className="titre-ecran">Mot de passe oublié</h2>
      <p className="text-sm leading-[1.45] text-[#C9C3B6]">Entre ton email, on t&apos;envoie un lien pour choisir un nouveau mot de passe.</p>
      <AuthForm action={requestPasswordReset} submit="Envoyer le lien">
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="toi@exemple.fr" />
      </AuthForm>
      <Link href="/connexion" className="self-center text-sm text-gris underline">
        Retour à la connexion
      </Link>
    </>
  );
}
