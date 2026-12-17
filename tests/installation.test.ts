import { describe, expect, it } from "vitest";
import { installMode } from "@/lib/install";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const mode = (userAgent: string, o: Partial<Parameters<typeof installMode>[0]> = {}) =>
  installMode({ installed: false, canPrompt: false, touchMac: false, userAgent, ...o });

describe("installation sur l'écran d'accueil", () => {
  it("ne propose rien quand l'app est déjà installée", () => {
    expect(mode(ANDROID, { installed: true, canPrompt: true })).toBe("non");
    expect(mode(IPHONE, { installed: true })).toBe("non");
  });
  it("installe en un tap quand le navigateur le permet, ordinateur compris", () => {
    expect(mode(ANDROID, { canPrompt: true })).toBe("direct");
    expect(mode(MAC, { canPrompt: true })).toBe("direct");
  });
  it("explique la marche à suivre sur iPhone, iPad et les autres navigateurs Android", () => {
    expect(mode(`${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`)).toBe("ios");
    expect(mode(`${IPHONE} CriOS/143.0 Mobile/15E148 Safari/604.1`)).toBe("ios");
    expect(mode(MAC, { touchMac: true })).toBe("ios");
    expect(mode(ANDROID)).toBe("menu");
  });
  it("repère les navigateurs intégrés à une autre app", () => {
    expect(mode(`${IPHONE} Mobile/15E148 [FBAN/FBIOS]`)).toBe("integre");
    expect(mode(`${IPHONE} Mobile/15E148`)).toBe("integre");
    expect(mode(ANDROID.replace("; K)", "; K; wv)"))).toBe("integre");
  });
  it("ne propose rien sur un ordinateur sans installation possible", () => {
    expect(mode(MAC)).toBe("non");
  });
});
