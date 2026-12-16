import { z } from "zod";

/** Réponse des fonctions de la base pin_login, create_player et change_my_pin. */
export interface PinResult {
  status: "ok" | "invalid" | "locked";
  minutes?: number;
  email?: string;
  secret?: string;
}

export const pinSchema = z.string().regex(/^[0-9]{4}$/, "Le code fait 4 chiffres.");

export const lockedMessage = (r: PinResult) => `Trop d'essais. Réessaie dans ${r.minutes ?? 5} min.`;
