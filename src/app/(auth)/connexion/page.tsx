import Link from "next/link";
import { AuthForm, Field } from "../auth-form";
import { DemoForm } from "../demo-form";
import { login } from "../actions";
import { isDemoMode } from "@/lib/demo";

export default async function ConnexionPage() {
  if (await isDemoMode()) {
    return (
      <>
        <h2 className="titre-ecran hidden d:block">Entrer dans le jeu</h2>
        <h2 className="titre d:hidden">Entrer dans le jeu</h2>
        <DemoForm />
      </>
    );
  }
  return (
    <>
      <h2 className="titre-ecran hidden d:block">Connexion</h2>
      <AuthForm action={login} submit="Se connecter">
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="toi@exemple.fr" />
        <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" placeholder="••••••••" />
        <Link href="/mot-de-passe" className="-mt-1 self-end text-sm text-[#C9C3B6] underline">
          Mot de passe oublié ?
        </Link>
      </AuthForm>
      <section className="glass mt-auto flex flex-col items-center gap-2.5 px-4 py-3.5 text-center d:mt-2.5 d:flex-row d:gap-3.5 d:px-[18px] d:py-4 d:text-left">
        <span className="flex-1 text-sm leading-[1.4] text-[#C9C3B6]">Pas encore de compte ? Il te faut le code du bingo.</span>
        <Link href="/inscription" className="btn btn-contour w-full d:min-h-[42px] d:w-auto d:px-4">
          Le code
        </Link>
      </section>
    </>
  );
}
