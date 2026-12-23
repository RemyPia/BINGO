import { CADRAGE_AUTO, lireCadrage, styleCadrage } from "@/lib/cadrage";

/** Photo d'une personnalité avec son cadrage (position et zoom). Taille et arrondis : className et style du cadre. */
export function Photo({ photo, alt = "", className = "", style }: { photo: string; alt?: string; className?: string; style?: React.CSSProperties }) {
  const { src, cadrage } = lireCadrage(photo);
  return (
    <span className={`block shrink-0 overflow-hidden ${className}`} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" className="block h-full w-full object-cover" style={styleCadrage(cadrage ?? CADRAGE_AUTO)} />
    </span>
  );
}
