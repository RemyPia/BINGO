import type { SVGProps } from "react";

/** Jeton tête de mort en plastique translucide, posé sur un candidat parti. Couleur et angle selon l'ordre des décès. */
const COLORS = ["#2F7BFF", "#FF2E9A", "#3FD12A", "#8B5CFF"];
const ROTATIONS = [-12, 8, -6, 14];
const SKULL =
  "M50 6C26 6 10 23 10 45c0 14 7 24 16 29v11c0 5 4 9 9 9h30c5 0 9-4 9-9V74c9-5 16-15 16-29C90 23 74 6 50 6z M24 46a11 12 0 1 0 22 0a11 12 0 1 0-22 0z M54 46a11 12 0 1 0 22 0a11 12 0 1 0-22 0z M50 60l-6 10h12z";

export function Jeton({ index, className = "" }: { index: number; className?: string }) {
  const i = ((index % 4) + 4) % 4;
  const id = `jeton-${i}`;
  return (
    <svg
      viewBox="-2 -2 104 112"
      aria-hidden="true"
      className={`pointer-events-none absolute left-1/2 top-1/2 ${className}`}
      style={{ color: COLORS[i], transform: `translate(-50%, -50%) rotate(${ROTATIONS[i]}deg)`, filter: "drop-shadow(0 5px 3px rgba(0,0,0,.45))" }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".35" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".42" />
          <stop offset=".45" stopColor="#fff" stopOpacity=".08" />
          <stop offset="1" stopColor="#000" stopOpacity=".06" />
        </linearGradient>
      </defs>
      <g transform="translate(0 6)">
        <path d={SKULL} fill="currentColor" fillOpacity=".3" fillRule="evenodd" />
        <path d={SKULL} fill="#000" fillOpacity=".1" fillRule="evenodd" />
      </g>
      <path d={SKULL} fill="currentColor" fillOpacity=".3" fillRule="evenodd" stroke="currentColor" strokeWidth="2" />
      <path d={SKULL} fill={`url(#${id})`} fillRule="evenodd" />
      <path d="M40 80v12M50 80v12M60 80v12" fill="none" stroke="#000" strokeOpacity=".2" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="30" cy="20" rx="13" ry="5" transform="rotate(-28 30 20)" fill="#fff" opacity=".75" />
      <circle cx="72" cy="22" r="2.6" fill="#fff" opacity=".8" />
    </svg>
  );
}

const ZOMBIE = "#FF2A1A";
const ZOMBIE_TETE =
  "M51 4C31 4 19 17 19 36v4c-7-3-12 2-11 9s7 11 13 9c1 6 3 10 6 13L31 72V80H38V73H46V79H53V73H61V80H68V73L75 71c4-4 5-8 6-13 6 2 12-2 13-9s-4-12-11-9v-4C83 17 71 4 51 4z M24.5 42a12.5 12.5 0 1 0 25.0 0a12.5 12.5 0 1 0-25.0 0z M58.5 43a8.5 8.5 0 1 0 17.0 0a8.5 8.5 0 1 0-17.0 0z M49 56l-4 8h4.5z M54 56l4 8h-4.5z";
const ZOMBIE_MACHOIRE = "M33 87L40 89V83H47V90H55V84H61V90L69 88C72 99 67 106 58 106H44C35 106 31 98 33 87z";

/** Tête et mâchoire décrochée : même tracé pour la tranche, la matière et le reflet. */
function ZombieForme(props: SVGProps<SVGPathElement>) {
  return (
    <>
      <path d={ZOMBIE_TETE} fillRule="evenodd" {...props} />
      <path d={ZOMBIE_MACHOIRE} transform="rotate(11 52 96)" {...props} />
    </>
  );
}

/** Jeton des Zombies (morts avant la saison), choisi par Rémy le 29 déc. 2026 : même plastique, un peu plus petit. */
export function JetonZombie({ seed, className = "" }: { seed: number; className?: string }) {
  return (
    <svg
      viewBox="-2 -2 104 112"
      overflow="visible"
      aria-hidden="true"
      className={`pointer-events-none absolute left-1/2 top-1/2 ${className}`}
      style={{ transform: `translate(-50%, -50%) rotate(${seed % 2 ? -6 : 6}deg)`, filter: "drop-shadow(0 5px 3px rgba(0,0,0,.45))" }}
    >
      <defs>
        <linearGradient id="jeton-zombie" x1="0" y1="0" x2=".35" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".42" />
          <stop offset=".45" stopColor="#fff" stopOpacity=".08" />
          <stop offset="1" stopColor="#000" stopOpacity=".12" />
        </linearGradient>
      </defs>
      <g transform="translate(0 6)">
        <ZombieForme fill={ZOMBIE} fillOpacity=".3" />
        <ZombieForme fill="#000" fillOpacity=".1" />
      </g>
      <ZombieForme fill={ZOMBIE} fillOpacity=".34" stroke={ZOMBIE} strokeWidth="2.2" strokeLinejoin="round" />
      <ZombieForme fill="url(#jeton-zombie)" />
      <circle cx="34" cy="45" r="4" fill={ZOMBIE} />
      <circle cx="69" cy="41" r="3" fill={ZOMBIE} />
      <g fill="none" stroke="#7A0500" strokeLinecap="round" strokeLinejoin="round">
        <path d="M58 12L70 25M59 21l7-6M65 27l7-6" strokeOpacity=".75" strokeWidth="2.8" />
        <path d="M27 70L29 88M75 70L74 92" strokeOpacity=".6" strokeWidth="2.6" />
        <path d="M14 46q-3 3 0 7M88 46q3 3 0 7" strokeOpacity=".45" strokeWidth="2.4" />
      </g>
      <ellipse cx="32" cy="19" rx="10" ry="4" transform="rotate(-38 32 19)" fill="#fff" opacity=".75" />
      <circle cx="77" cy="31" r="2.4" fill="#fff" opacity=".8" />
    </svg>
  );
}
