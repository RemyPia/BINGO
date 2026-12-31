/** Fleurs à déposer devant la tombe du dernier parti. Dessins centrés sur le pied de la tige (0, 0), environ 60 px de haut. */
export const FLEUR_CODES = ["rose", "marguerite", "tulipe", "chrysantheme", "ortie"] as const;
export type FleurCode = (typeof FLEUR_CODES)[number];

export const isFleur = (x: unknown): x is FleurCode => (FLEUR_CODES as readonly unknown[]).includes(x);

/** Un tracé et sa couleur, du fond vers l'avant. */
type Trait = { d: string; fill: string };
export interface FleurDessin {
  nom: string;
  traits: Trait[];
}

export const TIGE = "M0 0C-2 -14 2 -26 0 -40";

/** Couronne de `n` pétales de longueur `len` et de demi-largeur `w`, autour de (0, cy). */
function petales(n: number, len: number, w: number, cy: number, offset = 0): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + offset;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const p = (x: number, y: number) => `${(x * c - y * s).toFixed(1)} ${(cy + x * s + y * c).toFixed(1)}`;
    d += `M${p(0, 0)}C${p(len * 0.4, -w)} ${p(len, -w)} ${p(len, 0)}C${p(len, w)} ${p(len * 0.4, w)} ${p(0, 0)}Z`;
  }
  return d;
}
const rond = (cy: number, r: number) => `M${-r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const FEUILLES: Trait = { d: "M0 -12C8 -13 13 -19 14 -26C6 -25 0 -20 0 -12ZM0 -18C-7 -19 -11 -24 -12 -30C-5 -29 0 -25 0 -18Z", fill: "#2F7A3C" };

export const FLEURS: Record<FleurCode, FleurDessin> = {
  rose: {
    nom: "Rose",
    traits: [
      FEUILLES,
      { d: petales(5, 14, 9, -43, 0.3), fill: "#A8123A" },
      { d: petales(5, 10, 7, -43, 0.9), fill: "#E8294F" },
      { d: "M-4 -43C-4 -49 5 -49 5 -43C5 -38 -2 -38 -2 -42C-2 -45 2 -45 2 -43L0.5 -43C0 -43.5 -0.5 -43 -0.3 -42C0 -40 3.2 -40.5 3.2 -43C3.2 -47 -2.4 -47 -2.4 -43Z", fill: "#7D0B2B" },
    ],
  },
  marguerite: {
    nom: "Marguerite",
    traits: [FEUILLES, { d: petales(10, 15, 3.6, -43, 0.31), fill: "#CFD6EC" }, { d: petales(10, 14, 3.4, -43), fill: "#FFFFFF" }, { d: rond(-43, 5), fill: "#FFC94D" }],
  },
  tulipe: {
    nom: "Tulipe",
    traits: [
      FEUILLES,
      { d: "M-10 -54C-4 -52 4 -52 10 -54C13 -42 8 -33 0 -33C-8 -33 -13 -42 -10 -54Z", fill: "#E07A12" },
      { d: "M-10 -54C-3 -48 -1 -40 0 -33C-8 -33 -13 -42 -10 -54ZM10 -54C3 -48 1 -40 0 -33C8 -33 13 -42 10 -54Z", fill: "#FFB02E" },
      { d: "M0 -57C5 -50 5 -40 0 -34C-5 -40 -5 -50 0 -57Z", fill: "#FFD27A" },
    ],
  },
  chrysantheme: {
    nom: "Chrysanthème",
    traits: [FEUILLES, { d: petales(16, 16, 2.8, -42), fill: "#8B5CFF" }, { d: petales(13, 11, 2.6, -42, 0.2), fill: "#C79BFF" }, { d: petales(8, 6, 2, -42, 0.1), fill: "#EBDCFF" }],
  },
  ortie: {
    nom: "Ortie",
    traits: [
      { d: "M0 -14L-9 -13 -12 -18 -17 -18 -15 -23 -8 -26 0 -20 8 -26 15 -23 17 -18 12 -18 9 -13ZM0 -28L-8 -28 -10 -32 -14 -33 -11 -37 -6 -39 0 -34 6 -39 11 -37 14 -33 10 -32 8 -28Z", fill: "#3F8A34" },
      { d: "M0 -40L-6 -41 -7 -45 -10 -47 -6 -50 -5 -54 0 -58 5 -54 6 -50 10 -47 7 -45 6 -41Z", fill: "#6FBF4B" },
      { d: "M-0.8 -40L0 -55 0.8 -40ZM-1 -20L-10 -21 -1 -22ZM1 -20L10 -21 1 -22ZM-1 -34L-8 -34.5 -1 -35.5ZM1 -34L8 -34.5 1 -35.5Z", fill: "#A9E07F" },
    ],
  },
};

/** Nombre entre 0 et 1, toujours le même pour un même rang. */
function alea(n: number): number {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Place de chaque fleur devant la tombe (scène de 390 px de large), selon son rang d'arrivée : une fleur de plus ne
 * déplace pas les précédentes. Rendues du fond vers l'avant.
 */
export function placerFleurs(codes: FleurCode[]) {
  return codes
    .map((code, i) => {
      const v = alea(i + 60);
      return {
        id: i,
        code,
        x: 24 + ((i * 0.618034 + 0.12) % 1) * 342,
        y: 384 + v * 98,
        angle: alea(i + 200) * 44 - 22,
        scale: 0.8 + v * 0.38,
      };
    })
    .sort((a, b) => a.y - b.y);
}
