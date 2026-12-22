"use client";

import { useSyncExternalStore } from "react";
import { install } from "@/lib/install";
import { usePush } from "@/lib/push";
import { Icon } from "./icons";

const CARD_KEY = "notifs-carte-masquee";
const CHANGE = "notifs-carte";

function cardHidden() {
  try {
    return localStorage.getItem(CARD_KEY) === "1";
  } catch {
    return false;
  }
}
function subscribe(cb: () => void) {
  window.addEventListener(CHANGE, cb);
  return () => window.removeEventListener(CHANGE, cb);
}
function hideCard() {
  try {
    localStorage.setItem(CARD_KEY, "1");
  } catch {
    // Stockage bloqué : la carte reviendra à la prochaine visite
  }
  window.dispatchEvent(new Event(CHANGE));
}

/** Carte de l'accueil, tant que les notifs ne sont pas activées sur ce téléphone. ✕ la masque ; l'interrupteur reste dans Notifications. */
export function PushCard() {
  const { state, busy, enable } = usePush();
  const hidden = useSyncExternalStore(subscribe, cardHidden, () => true);
  if (state !== "off" || hidden) return null;
  return (
    <div className="glass flex min-h-[52px] items-stretch">
      <button type="button" disabled={busy} onClick={enable} className="ligne-lien flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1.5 pl-3.5 text-left">
        <Icon name="notifications" size={24} className="text-rose" />
        <span className="min-w-0 flex-1">
          <span className="block font-label text-[13px] uppercase tracking-[.06em] text-gris">Activer les notifs</span>
          <span className="block text-sm font-bold">Tes morts, tes jokers, messages des admins</span>
        </span>
      </button>
      <button type="button" aria-label="Masquer" onClick={hideCard} className="flex w-12 cursor-pointer items-center justify-center text-lg text-gris hover:text-os">
        ✕
      </button>
    </div>
  );
}

const HINT: Record<string, string> = {
  chargement: "Notifs sur l'écran verrouillé",
  off: "Notifs sur l'écran verrouillé",
  on: "Notifs sur l'écran verrouillé",
  installer: "Installe d'abord l'app sur ton écran d'accueil.",
  bloque: "Bloquées dans les réglages de ton téléphone.",
  non: "Pas possible sur ce navigateur.",
};

/** Ligne « Sur ce téléphone » de la page Notifications. */
export function PushRow() {
  const { state, busy, enable, disable } = usePush();
  const usable = state === "off" || state === "on";
  return (
    <div className="glass">
      <label className={`ligne flex min-h-[60px] items-center gap-3.5 px-4 py-2 text-[15px] ${usable ? "cursor-pointer" : ""}`}>
        <span className="min-w-0 flex-1">
          <span className="block">Sur ce téléphone</span>
          <span className="block text-xs text-gris">{HINT[state]}</span>
        </span>
        {state === "installer" ? (
          <button type="button" onClick={install} className="btn btn-contour min-h-9 px-3 text-sm">
            Installer
          </button>
        ) : (
          <input
            type="checkbox"
            className="interrupteur disabled:cursor-default disabled:opacity-40"
            checked={state === "on"}
            disabled={!usable || busy}
            onChange={(e) => (e.target.checked ? enable() : disable())}
          />
        )}
      </label>
    </div>
  );
}
