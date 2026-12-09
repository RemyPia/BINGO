/** Logo : BINGO en Tusker 9800, le O remplacé par une tête de mort, « de la mort » en script rose. */
export function Logo() {
  return (
    <h1 className="relative select-none pb-3 text-center leading-none" aria-label="Bingo de la Mort">
      <span aria-hidden="true" className="flex items-center justify-center font-logo text-[92px] text-os">
        BING
        <svg viewBox="0 0 100 120" className="ml-1 h-[74px] w-[62px]" fill="currentColor">
          <path d="M50 4C24 4 6 22 6 48c0 16 7 28 18 35v19a6 6 0 0 0 6 6h8v-12h8v12h8v-12h8v12h8a6 6 0 0 0 6-6V83c11-7 18-19 18-35C94 22 76 4 50 4zM31 44a11 11 0 1 1 0 22 11 11 0 0 1 0-22zm38 0a11 11 0 1 1 0 22 11 11 0 0 1 0-22zM50 70l7 12H43z" fillRule="evenodd" />
        </svg>
      </span>
      <span
        aria-hidden="true"
        className="absolute bottom-0 right-6 -rotate-[7deg] font-script text-[30px] text-rose"
      >
        de la mort
      </span>
    </h1>
  );
}
