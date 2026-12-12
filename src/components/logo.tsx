/** Logo : BINGO en Tusker 9800, le O remplacé par une tête de mort, « de la mort » en script rose. */
export function Logo() {
  return (
    <h1 className="relative select-none pb-3 text-center leading-none" aria-label="Bingo de la Mort">
      <span aria-hidden="true" className="flex items-baseline justify-center font-logo text-[min(92px,19vw)] text-os">
        BING
        {/* Tête de mort à la hauteur des capitales Tusker (945/1000 em), posée sur la ligne de base comme le O. */}
        <svg viewBox="6 4 88 104" className="ml-[0.03em] h-[0.945em] w-[0.8em] shrink-0" fill="currentColor">
          <path d="M50 4C24 4 6 22 6 48c0 16 7 28 18 35v19a6 6 0 0 0 6 6h8v-12h8v12h8v-12h8v12h8a6 6 0 0 0 6-6V83c11-7 18-19 18-35C94 22 76 4 50 4zM31 44a11 11 0 1 1 0 22 11 11 0 0 1 0-22zm38 0a11 11 0 1 1 0 22 11 11 0 0 1 0-22zM50 70l7 12H43z" fillRule="evenodd" />
        </svg>
      </span>
      <span
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-[7deg] whitespace-nowrap font-script text-[min(42px,9vw)] text-rose"
      >
        de la mort
      </span>
    </h1>
  );
}
