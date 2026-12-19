import { countryName } from "./identity";
import { normalizeName } from "./names";

/** Codes ISO 3166-1 alpha-2 (+ Kosovo). */
const CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(
    " ",
  );

/** Noms courants qui ne sont pas le nom officiel renvoyé par le navigateur. */
const ALIASES: Record<string, string> = {
  angleterre: "GB",
  ecosse: "GB",
  "pays de galles": "GB",
  "irlande du nord": "GB",
  "grande bretagne": "GB",
  uk: "GB",
  usa: "US",
  "etats unis d amerique": "US",
  amerique: "US",
  hollande: "NL",
  "pays bas": "NL",
  coree: "KR",
  "coree du sud": "KR",
  "coree du nord": "KP",
  rdc: "CD",
  "republique democratique du congo": "CD",
  congo: "CG",
  "republique tcheque": "CZ",
  tchequie: "CZ",
  birmanie: "MM",
  "cote d ivoire": "CI",
  russie: "RU",
  urss: "RU",
  "nouvelle zelande": "NZ",
  "emirats arabes unis": "AE",
  "vatican": "VA",
};

/** Tous les pays en français, triés par nom : pour la liste de suggestions. */
export function countryOptions(): { code: string; name: string }[] {
  return CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

let index: Map<string, string> | null = null;

/** « France », « france », « États-Unis », « Angleterre » ou « FR » → code ISO ; null si inconnu. */
export function countryCode(input: string): string | null {
  const raw = input.trim();
  if (/^[a-z]{2}$/i.test(raw) && CODES.includes(raw.toUpperCase())) return raw.toUpperCase();
  if (!index) {
    index = new Map(Object.entries(ALIASES));
    for (const code of CODES) index.set(normalizeName(countryName(code)), code);
  }
  return index.get(normalizeName(raw)) ?? null;
}
