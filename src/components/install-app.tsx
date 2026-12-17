"use client";

import { useState, type ReactNode } from "react";
import { closeInstallSheet, hideInstallCard, install, useInstallCardHidden, useInstallMode, useInstallSheet } from "@/lib/install";
import { Icon } from "./icons";
import { Sheet } from "./sheet";

/** Carte de l'accueil (mobile), tant que l'app est ouverte dans un navigateur. ✕ la masque pour de bon. */
export function InstallCard() {
  const mode = useInstallMode();
  const hidden = useInstallCardHidden();
  if (mode === "non" || hidden) return null;
  return (
    <div className="glass flex min-h-[52px] items-stretch d:hidden">
      <button type="button" onClick={install} className="ligne-lien flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1.5 pl-3.5 text-left">
        <Icon name="installer" size={24} className="text-rose" />
        <span className="min-w-0 flex-1">
          <span className="block font-label text-[13px] uppercase tracking-[.06em] text-gris">Installer l&apos;app</span>
          <span className="block text-sm font-bold">Sur ton écran d&apos;accueil</span>
        </span>
      </button>
      <button type="button" aria-label="Masquer" onClick={hideInstallCard} className="flex w-12 cursor-pointer items-center justify-center text-lg text-gris hover:text-os">
        ✕
      </button>
    </div>
  );
}

/** Entrée « Installer l'app » du menu, absente quand l'app est déjà installée. */
export function InstallMenuItem({ onNavigate }: { onNavigate?: () => void }) {
  const mode = useInstallMode();
  if (mode === "non") return null;
  return (
    <button
      type="button"
      className="nv w-full cursor-pointer"
      onClick={() => {
        onNavigate?.();
        install();
      }}
    >
      <Icon name="installer" />
      Installer l&apos;app
    </button>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="ligne flex items-center gap-3.5 py-3">
      <span aria-hidden="true" className="w-5 shrink-0 text-center font-titre text-2xl leading-none text-rose">
        {n}
      </span>
      <span className="text-[15px] leading-[1.4]">{children}</span>
    </li>
  );
}

/** Marche à suivre quand le navigateur n'a pas de bouton d'installation. Monté une fois, dans le layout du jeu. */
export function InstallSheet() {
  const open = useInstallSheet();
  const mode = useInstallMode();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Sheet open={open && mode !== "non"} onClose={closeInstallSheet} label="Installer l'app" centered>
      <h2 className="titre pr-10">Installer l&apos;app</h2>
      {mode === "direct" && (
        <button type="button" onClick={install} className="btn btn-rose mt-5 w-full">
          Installer
        </button>
      )}
      {mode === "ios" && (
        <ol className="mt-2">
          <Step n={1}>
            Touche <Icon name="partager" size={22} className="mx-0.5 inline-block align-[-5px]" />
            <b>Partager</b>. Si tu ne le vois pas, il est derrière le bouton <b>•••</b>.
          </Step>
          <Step n={2}>
            Choisis <b>Sur l&apos;écran d&apos;accueil</b>, plus bas dans la liste.
          </Step>
          <Step n={3}>
            Touche <b>Ajouter</b>.
          </Step>
        </ol>
      )}
      {mode === "menu" && (
        <ol className="mt-2">
          <Step n={1}>
            Ouvre le menu de ton navigateur (<b>⋮</b> ou <b>☰</b>).
          </Step>
          <Step n={2}>
            Choisis <b>Installer l&apos;application</b> ou <b>Ajouter à l&apos;écran d&apos;accueil</b>.
          </Step>
        </ol>
      )}
      {mode === "integre" && (
        <>
          <p className="mt-3 text-[15px] leading-[1.4]">Impossible depuis cette app. Copie le lien et ouvre-le dans Safari ou Chrome.</p>
          <button type="button" onClick={copy} className="btn btn-rose mt-5 w-full">
            {copied ? "Lien copié ✓" : "Copier le lien"}
          </button>
        </>
      )}
    </Sheet>
  );
}
