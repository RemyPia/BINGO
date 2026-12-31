/** Tête de mort du logo, à la place d'un O (78 × 66). */
const TETE =
  "M39 0C17 0 1 13 1 31c0 10 5 17 12 21v8c0 3.5 2.5 6 6 6h40c3.5 0 6-2.5 6-6v-8c7-4 12-11 12-21C77 13 61 0 39 0z M14 32a10 11 0 1 0 20 0a10 11 0 1 0-20 0z M44 32a10 11 0 1 0 20 0a10 11 0 1 0-20 0z M39 42l-5 8h10z M30.5 55h3v11h-3z M37.5 55h3v11h-3z M44.5 55h3v11h-3z";

/** Titre géant du Hall of Fame, la tête de mort du logo à la place du O de « of ». */
export function TitreHallOfFame() {
  return (
    <h1 className="titre-hof" aria-label="Hall of Fame">
      <span aria-hidden="true">
        Hall{" "}
        <svg viewBox="0 0 78 66" className="tete">
          <path fillRule="evenodd" fill="currentColor" d={TETE} />
        </svg>
        f Fame
      </span>
    </h1>
  );
}

/** Logo : BINGO sur toute la largeur en Tusker 9800, le O remplacé par une tête de mort, « de la mort » en script rose. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <h1 className={`relative select-none pb-2 leading-none ${className}`} aria-label="Bingo de la Mort">
      <svg viewBox="0 0 350 66" role="img" aria-hidden="true" className="block h-auto w-full overflow-visible">
        <text x="0" y="65" textLength="270.6" lengthAdjust="spacing" fontFamily="'Tusker 9800', Anton, sans-serif" fontSize="68" fill="#ECE6D6">
          BING
        </text>
        <path
          transform="translate(271.3 0)"
          fillRule="evenodd"
          fill="#ECE6D6"
          d={TETE}
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute bottom-0 right-[-4px] -rotate-[7deg] whitespace-nowrap font-script text-[32px] leading-none text-rose"
        style={{ textShadow: "2px 2px 0 #0E0D10, -1px -1px 0 #0E0D10" }}
      >
        de la mort
      </span>
    </h1>
  );
}
