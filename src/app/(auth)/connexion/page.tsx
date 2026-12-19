import Link from "next/link";
import { login } from "../actions";
import { AuthForm, Field, PinField } from "../auth-form";

export default function ConnexionPage() {
  return (
    <>
      <h2 className="titre-ecran hidden d:block">Connexion</h2>
      <AuthForm action={login} submit="Se connecter">
        <Field label="Pseudo" name="pseudo" autoComplete="username" maxLength={28} />
        <PinField label="Code à 4 chiffres" />
      </AuthForm>
      <p className="self-center text-sm text-gris">Code oublié ? Demande à un admin, il peut le voir.</p>
      <Link href="/inscription" className="btn btn-acide mt-auto w-full d:mt-2.5">
        Créer un compte
      </Link>
    </>
  );
}
