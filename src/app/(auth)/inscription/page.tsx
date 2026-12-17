import Link from "next/link";
import { isDemoMode } from "@/lib/demo";
import { signup } from "../actions";
import { AuthForm, Field, PinField, RoleField } from "../auth-form";

export default async function InscriptionPage() {
  const demo = await isDemoMode();
  return (
    <>
      <h2 className="titre-ecran">Inscription</h2>
      <AuthForm action={signup} submit="Créer mon compte">
        {!demo && (
          <>
            <Field label="Le code du bingo" name="access_code" autoComplete="off" placeholder="Donné par les admins" />
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Prénom" name="first_name" autoComplete="given-name" placeholder="Prénom" />
              <Field label="Nom" name="last_name" autoComplete="family-name" placeholder="Nom" />
            </div>
          </>
        )}
        <Field label="Pseudo" name="pseudo" autoComplete="username" placeholder="Visible par les autres joueurs" maxLength={28} />
        <Field label="Date d'anniversaire" name="birth_date" type="date" autoComplete="bday" max={new Date().toISOString().slice(0, 10)} />
        <PinField label="Choisis ton code" visible />
        <p className="-mt-2 text-xs text-gris">Les admins voient ce code : ne mets pas celui de ta carte ou de ton téléphone.</p>
        {demo && <RoleField />}
      </AuthForm>
      <Link href="/connexion" className="self-center text-sm text-gris underline">
        J&apos;ai déjà un compte
      </Link>
    </>
  );
}
