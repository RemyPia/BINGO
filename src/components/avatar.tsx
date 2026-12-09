import { initials } from "@/lib/names";

const COLORS = ["#FF3FA4", "#8B5CFF", "#2F7BFF", "#3FD12A", "#C9B8F2"];

function colorFor(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

/** Avatar : photo importée par le joueur, sinon ses initiales. */
export function Avatar({ pseudo, url, size = 30 }: { pseudo: string; url?: string | null; size?: number }) {
  const style = { width: size, height: size, boxShadow: "0 0 0 2px #0B0A14" };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="shrink-0 rounded-full object-cover" style={style} />;
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-titre text-[#0B0A14]"
      style={{ ...style, background: colorFor(pseudo), fontSize: Math.round(size * 0.4) }}
    >
      {initials(pseudo)}
    </span>
  );
}
