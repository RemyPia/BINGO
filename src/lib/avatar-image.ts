/** Taille maximale d'un avatar enregistré (data URL). */
const MAX_LENGTH = 120_000;

/** Vrai si la data URL est un avatar acceptable : WebP, ou JPEG (Safari et tous les navigateurs iPhone ne savent pas créer de WebP). */
export function isAvatarDataUrl(url: string): boolean {
  return url.length <= MAX_LENGTH && /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(url);
}

/** Exporte le canvas en WebP, sinon en JPEG : sans encodeur WebP, le navigateur renvoie du PNG sans prévenir. */
export function exportAvatar(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL("image/webp", 0.82);
  if (webp.startsWith("data:image/webp")) return webp;
  // Le JPEG n'a pas de transparence : fond sombre de l'appli derrière l'image
  const ctx = canvas.getContext("2d")!;
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#0B0E26";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}
