import type { MetadataRoute } from "next";

/** Fiche de l'app installée (icône, nom, plein écran). Doit rester lisible sans connexion : voir le matcher de `src/proxy.ts`. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Bingo de la Mort",
    short_name: "Bingo Mort",
    description: "Le jeu privé de la ligue.",
    lang: "fr",
    start_url: "/accueil",
    scope: "/",
    display: "standalone",
    background_color: "#060920",
    theme_color: "#060920",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/icone-masque-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
