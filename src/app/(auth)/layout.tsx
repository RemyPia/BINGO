import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col gap-6 px-5 pb-10 pt-12">
      <Logo />
      {children}
    </main>
  );
}
