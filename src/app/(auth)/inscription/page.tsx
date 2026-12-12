import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo";
import Link from "next/link";
import { AuthForm, Field } from "../auth-form";
import { signup } from "../actions";

export default async function InscriptionPage() {
  if (await isDemoMode()) redirect("/connexion");
  return (
    <>
      <h2 className="titre">Inscription</h2>
      <AuthForm action={signup} submit="Créer mon compte">
        <Field label="Code d'accès" name="access_code" autoComplete="off" />
        <Field label="Pseudo" name="pseudo" autoComplete="nickname" />
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Prénom" name="first_name" autoComplete="given-name" />
          <Field label="Nom" name="last_name" autoComplete="family-name" />
        </div>
        <Field
          label="Date d'anniversaire"
          name="birth_date"
          type="date"
          autoComplete="bday"
          max={new Date().toISOString().slice(0, 10)}
        />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Mot de passe" name="password" type="password" autoComplete="new-password" />
      </AuthForm>
      <Link href="/connexion" className="self-center text-sm text-gris underline">
        J&apos;ai déjà un compte
      </Link>
    </>
  );
}
