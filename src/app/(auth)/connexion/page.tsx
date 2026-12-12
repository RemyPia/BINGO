import Link from "next/link";
import { AuthForm, Field } from "../auth-form";
import { DemoForm } from "../demo-form";
import { login } from "../actions";
import { isDemoMode } from "@/lib/demo";

export default async function ConnexionPage() {
  if (await isDemoMode()) {
    return (
      <>
        <h2 className="titre">Entrer dans le jeu</h2>
        <DemoForm />
      </>
    );
  }
  return (
    <>
      <h2 className="titre">Connexion</h2>
      <AuthForm action={login} submit="Se connecter">
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" />
        <Link href="/mot-de-passe" className="self-end text-sm text-gris underline">
          Mot de passe oublié
        </Link>
      </AuthForm>
      <Link href="/inscription" className="btn btn-contour">
        Créer un compte
      </Link>
    </>
  );
}
