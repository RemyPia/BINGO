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
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt=""
        loading="lazy"
        className={`shrink-0 rounded-stele object-cover object-top ${dead ? "grayscale" : ""}`}
        style={{ width: w, height: h }}
      />
    );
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
