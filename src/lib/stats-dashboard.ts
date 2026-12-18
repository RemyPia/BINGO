import { deathProbabilityWithin, type Sex } from "./mortality";

/** Jours entre deux dates AAAA-MM-JJ (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);
}

/** Date AAAA-MM-JJ décalée de `n` jours. */
export function addDays(day: string, n: number): string {
  const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) + n));
  return d.toISOString().slice(0, 10);
}

/**
 * Jours sans décès depuis le dernier (ou depuis le début de la saison), record de la saison
 * (plus longue période sans décès, en cours comprise) et les 30 derniers jours (vrai = au moins un décès).
 */
export function deathStreak(deathDays: string[], seasonStart: string, today: string) {
  const days = [...new Set(deathDays.filter((d) => d >= seasonStart && d <= today))].sort();
  const last = days.at(-1) ?? null;
  const current = Math.max(0, daysBetween(last ?? seasonStart, today));
  let record = current;
  let prev = seasonStart;
  for (const d of days) {
    record = Math.max(record, daysBetween(prev, d));
    prev = d;
  }
  const set = new Set(days);
  const last30 = Array.from({ length: 30 }, (_, k) => set.has(addDays(today, k - 29)));
  return { current, record, last, last30 };
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Tranches de 10 ans : moins de 40, 40-49 … 90-99, 100 et plus. */
export const AGE_BINS = ["<40", "40", "50", "60", "70", "80", "90", "100+"] as const;

export function ageBin(age: number): number {
  if (age < 40) return 0;
  if (age >= 100) return 7;
  return Math.floor(age / 10) - 3;
}

/** Part de chaque tranche d'âge, en % (non arrondis). */
export function ageHistogram(ages: number[]): number[] {
  const counts = AGE_BINS.map(() => 0);
  for (const a of ages) counts[ageBin(a)]++;
  return counts.map((c) => (ages.length ? (c * 100) / ages.length : 0));
}

export interface ProjectionPlayer {
  userId: string;
  pseudo: string;
  rank: number;
  points: number;
}

export interface ProjectionPick {
  userId: string;
  age: number;
  sex: Sex;
  /** Points rapportés si le candidat meurt (base × tranche d'âge). */
  points: number;
}

/**
 * Classement de fin de saison estimé : points actuels + espérance de points des candidats encore en vie
 * (probabilité de mourir d'ici la fin de la saison × points potentiels). Jokers, circonstances et Cheh ignorés.
 */
export function projectRanking(players: ProjectionPlayer[], alivePicks: ProjectionPick[], daysLeft: number) {
  const exp = new Map<string, { deaths: number; points: number }>();
  for (const p of alivePicks) {
    const prob = deathProbabilityWithin(p.age, p.sex, daysLeft);
    const e = exp.get(p.userId) ?? { deaths: 0, points: 0 };
    e.deaths += prob;
    e.points += prob * p.points;
    exp.set(p.userId, e);
  }
  const rows = players.map((pl) => {
    const e = exp.get(pl.userId) ?? { deaths: 0, points: 0 };
    return { ...pl, expectedDeaths: e.deaths, projected: Math.round(pl.points + e.points) };
  });
  rows.sort((a, b) => b.projected - a.projected || a.rank - b.rank || a.pseudo.localeCompare(b.pseudo, "fr"));
  return rows.map((r, i) => ({ ...r, projectedRank: i + 1, delta: r.rank - (i + 1) }));
}

/** Âge moyen de la liste de chaque joueur, de la plus âgée à la plus jeune. */
export function listAverageAges(picks: { userId: string; age: number }[]) {
  const by = new Map<string, number[]>();
  for (const p of picks) by.set(p.userId, [...(by.get(p.userId) ?? []), p.age]);
  return [...by].map(([userId, ages]) => ({ userId, average: mean(ages)! })).sort((a, b) => b.average - a.average);
}

const ALPHA3: Record<string, string> = {
  FR: "FRA", US: "USA", GB: "GBR", CA: "CAN", BE: "BEL", IT: "ITA", ES: "ESP", DE: "DEU", CH: "CHE", JP: "JPN",
  NL: "NLD", PT: "PRT", IE: "IRL", LU: "LUX", MC: "MCO", AT: "AUT", SE: "SWE", NO: "NOR", DK: "DNK", FI: "FIN",
  IS: "ISL", PL: "POL", CZ: "CZE", SK: "SVK", HU: "HUN", RO: "ROU", BG: "BGR", GR: "GRC", CY: "CYP", MT: "MLT",
  HR: "HRV", SI: "SVN", RS: "SRB", BA: "BIH", ME: "MNE", MK: "MKD", AL: "ALB", XK: "XKX", UA: "UKR", BY: "BLR",
  RU: "RUS", EE: "EST", LV: "LVA", LT: "LTU", MD: "MDA", GE: "GEO", AM: "ARM", AZ: "AZE", TR: "TUR", IL: "ISR",
  LB: "LBN", SY: "SYR", JO: "JOR", IQ: "IRQ", IR: "IRN", SA: "SAU", AE: "ARE", QA: "QAT", KW: "KWT", EG: "EGY",
  MA: "MAR", DZ: "DZA", TN: "TUN", LY: "LBY", SN: "SEN", ML: "MLI", CI: "CIV", CM: "CMR", CD: "COD", CG: "COG",
  GA: "GAB", GN: "GIN", BF: "BFA", BJ: "BEN", TG: "TGO", GH: "GHA", NG: "NGA", NE: "NER", TD: "TCD", MR: "MRT",
  MG: "MDG", MU: "MUS", RE: "REU", KM: "COM", ET: "ETH", KE: "KEN", TZ: "TZA", UG: "UGA", RW: "RWA", BI: "BDI",
  ZA: "ZAF", ZW: "ZWE", ZM: "ZMB", AO: "AGO", MZ: "MOZ", CV: "CPV", HT: "HTI", JM: "JAM", CU: "CUB", DO: "DOM",
  PR: "PRI", MX: "MEX", GT: "GTM", HN: "HND", SV: "SLV", NI: "NIC", CR: "CRI", PA: "PAN", CO: "COL", VE: "VEN",
  EC: "ECU", PE: "PER", BO: "BOL", CL: "CHL", AR: "ARG", UY: "URY", PY: "PRY", BR: "BRA", AU: "AUS", NZ: "NZL",
  CN: "CHN", TW: "TWN", HK: "HKG", KR: "KOR", KP: "PRK", MN: "MNG", IN: "IND", PK: "PAK", BD: "BGD", LK: "LKA",
  NP: "NPL", AF: "AFG", TH: "THA", VN: "VNM", KH: "KHM", LA: "LAO", MM: "MMR", MY: "MYS", SG: "SGP", ID: "IDN",
  PH: "PHL", KZ: "KAZ", UZ: "UZB", GP: "GLP", MQ: "MTQ", GF: "GUF", NC: "NCL", PF: "PYF", TT: "TTO", BB: "BRB",
};

/** Code pays en 3 lettres (ISO 3166 alpha-3) ; à défaut, le code à 2 lettres. */
export const alpha3 = (code: string) => ALPHA3[code.toUpperCase()] ?? code.toUpperCase();
