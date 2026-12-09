/** Nom sans accents, en minuscules, espaces réduits : sert aux doublons et au tri. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** « Prénom N. » : affiché partout où il faut choisir un joueur. */
export function shortName(firstName: string | null, lastName: string | null, fallback: string): string {
  if (!firstName) return fallback;
  return lastName ? `${firstName} ${lastName.trim().charAt(0).toUpperCase()}.` : firstName;
}

export function initials(pseudo: string): string {
  const words = pseudo.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}
