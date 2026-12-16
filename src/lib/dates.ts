// Le jeu se joue à l'heure de Paris ; le serveur tourne en UTC.

const TZ = "Europe/Paris";

/** Jour de Paris (AAAA-MM-JJ) d'un instant. */
export function parisDay(instant: string | Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
}

/** Instant ISO d'une date et heure de Paris (AAAA-MM-JJ, HH:MM:SS). */
export function parisInstant(day: string, time = "00:00:00"): string {
  const utc = new Date(`${day}T${time}Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(utc)
      .map((p) => [p.type, Number(p.value)]),
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return new Date(utc.getTime() - (asUtc - utc.getTime())).toISOString();
}

/** « 10 janvier » */
export const parisLabel = (instant: string, month: "long" | "short" = "long") =>
  new Date(instant).toLocaleDateString("fr-FR", { day: "numeric", month, timeZone: TZ });
