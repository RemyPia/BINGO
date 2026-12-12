import { CIEL_DESKTOP, SAPINS_DESKTOP } from "./svg/ciel-desktop";

// Ciel de nuit : dégradé, nuages en coups de pinceau qui dérivent, étoiles, corbeaux, sapins.
// Les positions sont calculées une fois (pseudo-aléatoire déterministe) pour éviter les écarts serveur/navigateur.

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const r = rand(42);
const STARS = Array.from({ length: 40 }, () => ({ x: r() * 390, y: r() * 640, size: 0.6 + r() * 0.7, o: 0.4 + r() * 0.5 }));
const CLOUDS = Array.from({ length: 24 }, (_, i) => ({
  x: -60 + r() * 520,
  y: 30 + r() * 760,
  rx: 70 + r() * 100,
  ry: 3 + r() * 6,
  rot: -6 + r() * 9,
  fill: ["#2A3C92", "#3C52B4", "#4E67C8", "#6A82D8"][i % 4],
  o: 0.13 + r() * 0.18,
  layer: i % 2,
}));

function trees() {
  const t = rand(7);
  let d = "M-10 860 L-10 800";
  for (let x = -10; x < 400; x += 12 + t() * 10) {
    const h = 40 + t() * 90;
    d += ` L${x + 3} ${812 - h * 0.3} L${x + 6} ${812 - h} L${x + 9} ${812 - h * 0.3} L${x + 12} ${818}`;
  }
  return d + " L400 860 Z";
}
const TREES = trees();
const CROW = "M0 8c6-2 10-6 14-8 2 3 4 5 6 5s4-2 6-5c4 2 8 6 14 8-6 0-10-1-14-3l-6 4-6-4c-4 2-8 3-14 3z";

export function SkyBackground() {
  return (
    <>
      <MobileSky />
      <DesktopSky />
    </>
  );
}

/** Desktop (≥ 960 px) : ciel 1440 px en haut, sapins en bas de l'écran. */
function DesktopSky() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 hidden d:block"
      style={{ background: "linear-gradient(180deg, #060920 0px, #121A4E 320px, #1D2B6E 560px, #18256A 760px, #101A4A 100%)" }}
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMin slice"
        className="absolute left-0 top-0 h-[900px] w-full"
        dangerouslySetInnerHTML={{ __html: CIEL_DESKTOP }}
      />
      <svg
        viewBox="0 0 1440 200"
        preserveAspectRatio="xMidYMax slice"
        className="absolute bottom-0 left-0 h-[200px] w-full"
        dangerouslySetInnerHTML={{ __html: SAPINS_DESKTOP }}
      />
    </div>
  );
}

function MobileSky() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMax slice"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full d:hidden"
    >
      <defs>
        <linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#060920" />
          <stop offset=".35" stopColor="#121A4E" />
          <stop offset=".62" stopColor="#1D2B6E" />
          <stop offset=".85" stopColor="#18256A" />
          <stop offset="1" stopColor="#101A4A" />
        </linearGradient>
      </defs>
      <rect width="390" height="844" fill="url(#ciel)" />
      {[0, 1].map((layer) => (
        <g key={layer} className={layer ? "nuage-2" : "nuage-1"}>
          {CLOUDS.filter((c) => c.layer === layer).map((c, i) => (
            <ellipse
              key={i}
              cx={c.x}
              cy={c.y}
              rx={c.rx}
              ry={c.ry}
              fill={c.fill}
              opacity={c.o}
              transform={`rotate(${c.rot} ${c.x} ${c.y})`}
            />
          ))}
        </g>
      ))}
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.size} fill="#DDE6FF" opacity={s.o} />
      ))}
      <path d={CROW} fill="#05060F" transform="translate(300 96) scale(1.1) rotate(-8)" />
      <path d={CROW} fill="#05060F" transform="translate(338 128) scale(.75) rotate(6)" />
      <path d={CROW} fill="#05060F" transform="translate(14 150) scale(.6) rotate(-4)" />
      <path d={TREES} fill="#060A1C" />
    </svg>
  );
}
