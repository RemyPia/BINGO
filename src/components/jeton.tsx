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
