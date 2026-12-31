"use server";

import type { DeathDetail } from "@/lib/carton-types";
import { getDeath } from "@/lib/deces";

/** Détail d'un décès, lu quand la fiche s'ouvre (carton, Hall of Fame, Stats). null : introuvable. */
export async function readDeathDetail(eventId: string): Promise<DeathDetail | null> {
  return (await getDeath(String(eventId)))?.detail ?? null;
}
