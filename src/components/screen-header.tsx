import Link from "next/link";
import type { ReactNode } from "react";

/**
 * En-tête d'écran.
 * Mobile : flèche retour + titre 16 px. Desktop : fil d'Ariane « ← PARENT » au-dessus du titre 30 px, actions à droite.
 */
export function ScreenHeader({
  title,
  back,
  backLabel,
  right,
  hideTitleOnMobile = false,
}: {
  title: string;
  back?: string;
  backLabel?: string;
  right?: ReactNode;
  hideTitleOnMobile?: boolean;
}) {
  return (
    <header
      className={`flex h-[72px] items-center gap-1 pt-3.5 d:h-auto d:min-h-[54px] d:items-end d:justify-between d:gap-6 d:px-0 d:pt-0 ${back ? "pl-2 pr-5" : "px-5"} ${hideTitleOnMobile ? "max-d:hidden" : ""}`}
    >
      {back && (
        <Link href={back} aria-label="Retour" className="flex h-11 w-11 items-center justify-center text-2xl d:hidden">
          ←
        </Link>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {back && (
          <Link
            href={back}
            className="mb-2.5 hidden items-center gap-1.5 font-label text-[13px] uppercase tracking-[.08em] text-gris hover:text-os d:inline-flex"
          >
            ← {backLabel ?? "Retour"}
          </Link>
        )}
        <h1 className="titre-ecran">{title}</h1>
      </div>
      {right && <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">{right}</div>}
    </header>
  );
}

/** Gabarit d'un écran : en-tête + contenu, centré sur 1120 px en desktop. */
export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <main className={`d:px-12 d:pt-8 ${className}`}>
      <div className="mx-auto flex w-full flex-col d:max-w-[1120px] d:gap-6">{children}</div>
    </main>
  );
}

/** Corps d'écran : marge latérale 20 px en mobile, aucune en desktop (le gabarit s'en charge). */
export function Body({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-col gap-[18px] px-5 d:gap-6 d:px-0 ${className}`}>{children}</div>;
}
