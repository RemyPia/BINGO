"use client";

import { useCallback, useEffect, useState } from "react";
import { subscribePush, unsubscribePush } from "@/app/(jeu)/notifications/push-actions";
import { VAPID_PUBLIC_KEY } from "./options";

/**
 * Notifs sur l'écran verrouillé, pour ce téléphone (ou cet ordinateur).
 * - `installer` : iPhone, il faut d'abord ajouter l'app à l'écran d'accueil (Apple n'autorise pas Safari seul) ;
 * - `non` : navigateur sans notifs ;
 * - `bloque` : refusées dans les réglages du téléphone ou du navigateur ;
 * - `off` / `on` : à activer, ou activées.
 */
export type PushState = "chargement" | "non" | "installer" | "bloque" | "off" | "on";

function base64ToBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function detect(): PushState {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return ios && !standalone ? "installer" : "non";
  if (Notification.permission === "denied") return "bloque";
  return "off";
}

const registration = () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });

export function usePush() {
  const [state, setState] = useState<PushState>("chargement");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const first = detect();
    if (first !== "off") {
      queueMicrotask(() => alive && setState(first));
      return () => {
        alive = false;
      };
    }
    registration()
      .then((reg) => reg.pushManager.getSubscription())
      .then(async (sub) => {
        // Abonnement déjà là : on le redonne à la base (changement de compte, base vidée…)
        if (sub) await subscribePush(JSON.parse(JSON.stringify(sub)));
        if (alive) setState(sub && Notification.permission === "granted" ? "on" : "off");
      })
      .catch(() => alive && setState("non"));
    return () => {
      alive = false;
    };
  }, []);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "bloque" : "off");
        return;
      }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(VAPID_PUBLIC_KEY) }));
      const res = await subscribePush(JSON.parse(JSON.stringify(sub)));
      setState(res.ok ? "on" : "off");
    } catch {
      setState(detect() === "bloque" ? "bloque" : "off");
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, enable, disable };
}
