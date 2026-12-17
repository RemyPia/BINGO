import Link from "next/link";
import { isDemoMode } from "@/lib/demo";
import { login } from "../actions";
import { AuthForm, Field, PinField } from "../auth-form";

export default async function ConnexionPage() {
  const demo = await isDemoMode();
  return (
    <>
      <h2 className="titre-ecran hidden d:block">Connexion</h2>
      <AuthForm action={login} submit="Se connecter">
        <Field label="Pseudo" name="pseudo" autoComplete="username" maxLength={28} />
        <PinField label="Code à 4 chiffres" />
      </AuthForm>
      <p className="self-center text-sm text-gris">Code oublié ? Demande à un admin, il peut le voir.</p>
      <section className="glass mt-auto flex flex-col items-center gap-2.5 px-4 py-3.5 text-center d:mt-2.5 d:flex-row d:gap-3.5 d:px-[18px] d:py-4 d:text-left">
        <span className="flex-1 text-sm leading-[1.4] text-[#C9C3B6]">
          Pas encore de compte ?{!demo && " Il te faut le code du bingo."}
        </span>
        <Link href="/inscription" className="btn btn-contour w-full d:min-h-[42px] d:w-auto d:px-4">
          S&apos;inscrire
        </Link>
      </section>
    </>
  );
}
