import Link from "next/link";
import type { ReactNode } from "react";

export function ScreenHeader({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className={`flex h-[72px] items-center gap-1 pt-3.5 ${back ? "pl-2 pr-5" : "px-5"}`}>
      {back && (
        <Link href={back} aria-label="Retour" className="flex h-11 w-11 items-center justify-center text-2xl">
          ←
        </Link>
      )}
      <h1 className="titre flex-1">{title}</h1>
      {right}
    </header>
  );
}
