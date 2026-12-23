// Cadrage d'une photo (position et zoom), rangé à la fin de son adresse : « …/photo.jpg#cadre=0.5,0.2,1.4 ».
// Il suit ainsi la photo partout où elle s'affiche ; le navigateur ignore cette partie quand il charge l'image.

export interface Cadrage {
  x: number; // 0 = gauche, 1 = droite
  y: number; // 0 = haut, 1 = bas
  zoom: number; // 1 = photo entière dans la largeur ou la hauteur du cadre
}

export const ZOOM_MAX = 4;
/** Sans cadrage enregistré : centrée, calée en haut. */
export const CADRAGE_AUTO: Cadrage = { x: 0.5, y: 0, zoom: 1 };
/** Point de départ des réglages d'une nouvelle photo. */
export const CADRAGE_DEPART: Cadrage = { x: 0.5, y: 0.2, zoom: 1 };

const MARQUE = "#cadre=";
const borne = (n: number, min: number, max: number, defaut: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : defaut);

export function bornerCadrage(c: Cadrage): Cadrage {
  return { x: borne(c.x, 0, 1, 0.5), y: borne(c.y, 0, 1, 0.2), zoom: borne(c.zoom, 1, ZOOM_MAX, 1) };
}

export function lireCadrage(photo: string): { src: string; cadrage: Cadrage | null } {
  const i = photo.lastIndexOf(MARQUE);
  if (i < 0) return { src: photo, cadrage: null };
  const [x, y, zoom] = photo.slice(i + MARQUE.length).split(",").map(Number);
  return { src: photo.slice(0, i), cadrage: bornerCadrage({ x, y, zoom }) };
}

export function avecCadrage(photo: string, c: Cadrage): string {
  const { x, y, zoom } = bornerCadrage(c);
  return `${lireCadrage(photo).src}${MARQUE}${x},${y},${zoom}`;
}

/** Style de l'image dans son cadre (cadre en overflow-hidden, image en object-cover). */
export function styleCadrage({ x, y, zoom }: Cadrage) {
  const position = `${x * 100}% ${y * 100}%`;
  return { objectPosition: position, ...(zoom > 1 ? { transform: `scale(${zoom})`, transformOrigin: position } : {}) };
}

/** Adresse collée par un admin : lien https vers une image. */
export function adressePhoto(texte: string): string | null {
  const t = lireCadrage(texte.trim()).src;
  try {
    return new URL(t).protocol === "https:" ? t : null;
  } catch {
    return null;
  }
}
