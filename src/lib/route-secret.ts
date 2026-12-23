import { timingSafeEqual } from "node:crypto";

/** Routes appelées par la base : l'en-tête Authorization porte le secret partagé (PUSH_SECRET). */
export function authorized(header: string | null, secret: string) {
  const a = Buffer.from(header ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
