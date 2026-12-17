"use client";

import { useSyncExternalStore } from "react";
import { INSTALL_CHANGE as CHANGE } from "./install-script";

/**
 * Installation de l'app sur l'écran d'accueil.
 * - `direct` : le navigateur sait installer en un tap (Chrome, Edge, Samsung Internet) ;
 * - `ios` : à faire à la main avec le bouton Partager (Apple ne permet pas de bouton) ;
 * - `integre` : navigateur intégré à une autre app (Messenger, Teams…), où c'est impossible ;
 * - `menu` : autre navigateur Android, à faire depuis son menu ;
 * - `non` : déjà installée, ou ordinateur sans installation possible.
 */
export type InstallMode = "non" | "direct" | "ios" | "integre" | "menu";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
declare global {
  interface Window {
    /** Rempli par INSTALL_SCRIPT (src/lib/install-script.ts). */
    __installation?: InstallPromptEvent | null;
  }
}

const CARD_KEY = "installation-masquee";

let installed = false;
let sheetOpen = false;
let cardHidden = false;

const notify = () => window.dispatchEvent(new Event(CHANGE));

function subscribe(callback: () => void) {
  const standalone = window.matchMedia("(display-mode: standalone)");
  const onInstalled = () => {
    installed = true;
    sheetOpen = false;
    callback();
  };
  window.addEventListener(CHANGE, callback);
  window.addEventListener("appinstalled", onInstalled);
  standalone.addEventListener("change", callback);
  return () => {
    window.removeEventListener(CHANGE, callback);
    window.removeEventListener("appinstalled", onInstalled);
    standalone.removeEventListener("change", callback);
  };
}

/** Choix du mode, sans accès au navigateur (testé dans tests/installation.test.ts). */
export function installMode(env: { installed: boolean; canPrompt: boolean; userAgent: string; touchMac: boolean }): InstallMode {
  if (env.installed) return "non";
  if (env.canPrompt) return "direct";
  const ua = env.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || env.touchMac;
  const android = /Android/.test(ua);
  if (!ios && !android) return "non";
  const embedded = /FBA[NV]|FB_IAB|Instagram|WhatsApp|Snapchat|LinkedInApp|Teams|; wv\)/.test(ua) || (ios && !/Safari\//.test(ua));
  if (embedded) return "integre";
  return ios ? "ios" : "menu";
}

function currentMode(): InstallMode {
  return installMode({
    installed:
      installed || window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    canPrompt: !!window.__installation,
    userAgent: navigator.userAgent,
    touchMac: /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1,
  });
}

function isCardHidden() {
  if (cardHidden) return true;
  try {
    return localStorage.getItem(CARD_KEY) === "1";
  } catch {
    return false;
  }
}

export const useInstallMode = () => useSyncExternalStore<InstallMode>(subscribe, currentMode, () => "non");
export const useInstallCardHidden = () => useSyncExternalStore(subscribe, isCardHidden, () => true);
export const useInstallSheet = () => useSyncExternalStore(subscribe, () => sheetOpen, () => false);

/** ✕ de la carte : choix gardé sur l'appareil. L'entrée du menu reste. */
export function hideInstallCard() {
  cardHidden = true;
  try {
    localStorage.setItem(CARD_KEY, "1");
  } catch {
    // Stockage bloqué : la carte reviendra à la prochaine visite
  }
  notify();
}

export function closeInstallSheet() {
  sheetOpen = false;
  notify();
}

/** Installe en un tap si le navigateur le permet, sinon ouvre la marche à suivre. */
export async function install() {
  const event = window.__installation;
  if (!event) {
    sheetOpen = true;
    notify();
    return;
  }
  sheetOpen = false;
  // Le navigateur n'accepte qu'un seul appel par événement ; il en renvoie un autre après un refus
  window.__installation = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  if (outcome === "accepted") installed = true;
  notify();
}
