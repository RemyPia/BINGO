import type { ListItem } from "@/lib/data";

/** Carton de bingo : 4 × 5 cases, photos en stèle, candidat parti grisé avec jeton tête de mort. */
export function Carton({ items, label = "Mon carton" }: { items: ListItem[]; label?: string }) {
  const slots = Array.from({ length: 20 }, (_, i) => items.find((it) => it.slot === i + 1) ?? null);
  return (
    <div className="grid grid-cols-4 gap-px bg-anthracite shadow-[0_8px_24px_rgba(0,0,0,.45)]" role="list" aria-label={label}>
      {slots.map((item, i) => (
        <div
          key={i}
          role="listitem"
          aria-label={item ? `${item.name}${item.deathDate ? ", décédé" : ""}` : "Case vide"}
          className={`relative flex h-[84px] items-end justify-center ${item?.deathDate ? "bg-parti" : "bg-creme"}`}
        >
          {item ? (
            <>
              {item.photoPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.photoPath}
                  alt=""
                  className={`h-[66px] w-[56px] rounded-stele object-cover ${item.deathDate ? "grayscale" : ""}`}
                />
              ) : (
                <span className="mb-1 flex h-[66px] w-[56px] items-center justify-center rounded-stele bg-[#D9CFB6] px-1 text-center text-[9px] font-bold leading-tight text-anthracite">
                  {item.name}
                </span>
              )}
              {item.deathDate && <Jeton />}
            </>
          ) : (
            <span className="mb-2 font-label text-[11px] text-[#9C9483]">{i + 1}</span>
          )}
        </div>
      ))}
    </div>
  );
}

function Jeton() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className="absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_4px_4px_rgba(0,0,0,.45)]">
      <defs>
        <radialGradient id="jeton" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".75" />
          <stop offset=".45" stopColor="#d9d2c4" stopOpacity=".55" />
          <stop offset="1" stopColor="#6b665d" stopOpacity=".6" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="url(#jeton)" stroke="rgba(255,255,255,.6)" strokeWidth="1.5" />
      <path
        d="M32 14c-10 0-17 7-17 16 0 6 3 10 7 13v6h20v-6c4-3 7-7 7-13 0-9-7-16-17-16zm-7 13a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm14 0a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"
        fill="#2B2A2E"
        fillOpacity=".8"
        fillRule="evenodd"
      />
    </svg>
  );
}
