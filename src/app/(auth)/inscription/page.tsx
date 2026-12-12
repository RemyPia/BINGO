import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo";
import Link from "next/link";
import { AuthForm, Field } from "../auth-form";
import { signup } from "../actions";

export default async function InscriptionPage() {
  if (await isDemoMode()) redirect("/connexion");
  return (
    <>
      <h2 className="titre-ecran">Inscription</h2>
      <AuthForm action={signup} submit="Créer mon compte">
        <Field label="Le code du bingo" name="access_code" autoComplete="off" placeholder="Donné par les admins" />
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Prénom" name="first_name" autoComplete="given-name" placeholder="Prénom" />
          <Field label="Nom" name="last_name" autoComplete="family-name" placeholder="Nom" />
        </div>
        <Field label="Pseudo" name="pseudo" autoComplete="nickname" placeholder="Visible par les autres joueurs" />
        <Field label="Date d'anniversaire" name="birth_date" type="date" autoComplete="bday" max={new Date().toISOString().slice(0, 10)} />
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="toi@exemple.fr" />
        <Field label="Mot de passe" name="password" type="password" autoComplete="new-password" />
      </AuthForm>
      <Link href="/connexion" className="self-center text-sm text-gris underline">
        J&apos;ai déjà un compte
      </Link>
    </>
  );
}
