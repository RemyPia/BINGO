/** Icônes au trait (24 × 24), reprises des maquettes. */
export const ICONS = {
  accueil: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  liste: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  hof: "M6 21V10a6 6 0 0 1 12 0v11zM3 21h18M12 11v5M9.5 13h5",
  classement: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6",
  stats: "M4 20V11M10 20V5M16 20v-6M21 20H3",
  ajouter: "M12 5v14M5 12h14",
  outils: "M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  jokers: "M7 3h10l3 4-8 14L4 7z M4 7h16 M10 3l2 4 2-4",
  lesJokers: "M3 8l7-4 7 4-7 12zM3 8h14M14 4.6l7 3.4-6.4 11",
  succes: "M8 3l4 6 4-6M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM9.8 15.2l1.6 1.6 2.9-3.2",
  saisons: "M4 6h16v14H4zM4 10h16M9 3v5M15 3v5",
  regles: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7",
  notifications: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  valider: "M4 12l5 5L20 6",
  deces: "M12 3a7 7 0 0 0-7 7c0 3 1.5 5 3 6v3h8v-3c1.5-1 3-3 3-6a7 7 0 0 0-7-7zM9.5 11h.01M14.5 11h.01M11 19v2M13 19v2",
  joueurs: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-6 7-6s7 2.5 7 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2.5.6 4 2.8 4 6",
  personnalites: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z",
  journal: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  deconnexion: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10",
  grille: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  lignes: "M4 6h16M4 12h16M4 18h16",
  installer: "M6 3h12v18H6zM12 7v8M8.5 11.5L12 15l3.5-3.5M10 18h4",
  partager: "M12 15V3M8 7l4-4 4 4M8 10H5v11h14V10h-3",
  recherche: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  montre: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM9 6.5L9.5 3h5l.5 3.5M9 17.5l.5 3.5h5l.5-3.5M12 9.5V12l1.8 1.2",
  cadenas: "M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, strokeWidth = 1.8, className }: { name: IconName; size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className ?? ""}`}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
