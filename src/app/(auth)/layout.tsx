import { Logo } from "@/components/logo";

/** Accès. Mobile : logo puis formulaire. Desktop : grand logo à gauche sur le ciel, formulaire dans un panneau sombre de 520 px à droite. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col d:flex-row">
      <div className="px-5 pb-6 pt-[88px] d:flex d:min-w-0 d:flex-1 d:items-center d:justify-center d:px-[60px] d:pb-[200px] d:pt-10">
        <Logo className="d:hidden" />
        <div className="relative hidden w-[560px] pb-[35px] d:block">
          <Logo className="[&>span]:!right-[-10px] [&>span]:!text-[64px]" />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 px-5 pb-10 d:w-[520px] d:flex-none d:justify-center d:gap-[22px] d:border-l d:border-[rgba(120,140,220,.25)] d:bg-[rgba(4,6,18,.84)] d:px-16 d:py-14">
        {children}
      </div>
    </main>
  );
}
