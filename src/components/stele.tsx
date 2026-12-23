import { Photo } from "./photo";

/** Photo en forme de pierre tombale. Sans photo : le nom sur fond pierre. Décédé : noir et blanc. */
export function Stele({
  photo,
  name,
  dead = false,
  w = 56,
  h = 66,
}: {
  photo: string | null;
  name: string;
  dead?: boolean;
  w?: number;
  h?: number;
}) {
  if (photo) {
    return <Photo photo={photo} className={`rounded-stele ${dead ? "grayscale" : ""}`} style={{ width: w, height: h }} />;
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-stele bg-[#D9CFB6] px-1 text-center font-bold leading-tight text-anthracite"
      style={{ width: w, height: h, fontSize: Math.max(8, Math.round(w / 6.5)) }}
    >
      {name}
    </span>
  );
}
