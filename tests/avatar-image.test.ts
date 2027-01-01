import { describe, expect, it } from "vitest";
import { exportAvatar, isAvatarDataUrl } from "@/lib/avatar-image";

/** Faux canvas : comme les vrais navigateurs, renvoie du PNG pour un format qu'il ne sait pas créer. */
function fakeCanvas(supported: string[]) {
  return {
    width: 192,
    height: 192,
    getContext: () => ({ fillRect() {} }),
    toDataURL: (type: string) => `data:${supported.includes(type) ? type : "image/png"};base64,AAAA`,
  } as unknown as HTMLCanvasElement;
}

describe("avatar", () => {
  it("reste en WebP quand le navigateur sait en créer", () => {
    expect(exportAvatar(fakeCanvas(["image/webp", "image/jpeg"]))).toBe("data:image/webp;base64,AAAA");
  });
  it("passe en JPEG sur iPhone, et le serveur l'accepte", () => {
    const url = exportAvatar(fakeCanvas(["image/jpeg"]));
    expect(url).toBe("data:image/jpeg;base64,AAAA");
    expect(isAvatarDataUrl(url)).toBe(true);
  });
  it("refuse les autres formats, les adresses et les images trop lourdes", () => {
    expect(isAvatarDataUrl("data:image/svg+xml;base64,AAAA")).toBe(false);
    expect(isAvatarDataUrl("https://exemple.fr/a.jpg")).toBe(false);
    expect(isAvatarDataUrl("data:image/jpeg;base64," + "A".repeat(120_000))).toBe(false);
  });
});
