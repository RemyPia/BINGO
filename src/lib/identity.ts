const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « 14/03/1940 » à partir d'une date AAAA-MM-JJ (sans passer par le fuseau horaire). */
export function birthShort(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** « né le 14 mars 1940 » / « née le … » selon le sexe. */
export function birthLong(iso: string, sex: "F" | "M" | "X" | null) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `né${sex === "F" ? "e" : ""} le ${d === 1 ? "1er" : d} ${MOIS[m - 1]} ${y}`;
}

let names: Intl.DisplayNames | null = null;

/** Nom du pays en français à partir du code ISO (« FR » → « France ») ; le code tel quel s'il est inconnu. */
export function countryName(code: string) {
  try {
    names ??= new Intl.DisplayNames(["fr"], { type: "region" });
    return names.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export const countries = (codes: string[]) => codes.map(countryName).join(" / ");

/** « mars » pour 3. */
export const monthName = (month: number) => MOIS[month - 1] ?? "";
