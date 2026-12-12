import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo";
import Link from "next/link";
import { AuthForm, Field } from "../auth-form";
import { requestPasswordReset } from "../actions";

export default async function MotDePassePage() {
  if (await isDemoMode()) redirect("/connexion");
  return (
    <>
      <h2 className="titre">Mot de passe oublié</h2>
      <AuthForm action={requestPasswordReset} submit="Recevoir un lien">
        <Field label="Email" name="email" type="email" autoComplete="email" />
      </AuthForm>
      <Link href="/connexion" className="self-center text-sm text-gris underline">
        Retour à la connexion
      </Link>
    </>
  );
}
