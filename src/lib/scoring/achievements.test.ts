import { describe, expect, it } from "vitest";
import { SUCCES, TOUS_LES_SUCCES, type SuccesCode } from "../succes";
import { computeAchievements, type ListSubmission } from "./achievements";
import { DEFAULT_RULE_SET } from "./defaults";
import { computeScores } from "./engine";
import type { DeathEvent, Joker, Personality, ScoringInput, Selection } from "./types";

const person = (id: string, birthDate = "1950-01-01", nationalities = ["FR"]): Personality => ({ id, displayName: id, birthDate, sex: "M", categoryId: "c1", nationalities });
const sel = (userId: string, personalityId: string, slot: number): Selection => ({ id: `${userId}-${personalityId}`, userId, personalityId, isInsider: false, slot });
const death = (personalityId: string, deathDate: string, extra: Partial<DeathEvent> = {}): DeathEvent => ({ id: `e-${personalityId}`, personalityId, deathDate, modifierCodes: [], ...extra });

function run(partial: Partial<ScoringInput>, lists: { submissions?: ListSubmission[]; deadline?: string | null } = {}) {
  const input: ScoringInput = {
    ruleSet: { ...DEFAULT_RULE_SET, criteria: [], specialEvents: [] },
    chehMode: "vote",
    participants: ["zoe", "tonton"],
    personalities: [],
    selections: [],
    jokers: [],
    events: [],
    adminAwards: [],
    categoriesCount: 10,
    season: { year: 2027, start: "2027-01-01", end: "2027-12-31" },
    today: "2027-07-01",
    ...partial,
  };
  const all = computeAchievements(input, computeScores(input), { submissions: lists.submissions ?? [], deadline: lists.deadline ?? null });
  const of = (userId: string) => Object.fromEntries(all.filter((a) => a.userId === userId).map((a) => [a.code, a.date])) as Partial<Record<SuccesCode, string>>;
  return { zoe: of("zoe"), tonton: of("tonton"), of };
}

/** Zoé a 20 candidats (p1 à p20, cases 1 à 20) ; `deaths` : cases des morts, un par mois puis le même jour. */
const twenty = Array.from({ length: 20 }, (_, i) => person(`p${i + 1}`));
const zoeList = twenty.map((p, i) => sel("zoe", p.id, i + 1));
const withDeaths = (slots: number[], gap = 1) =>
  run({ personalities: twenty, selections: zoeList, events: slots.map((s, i) => death(`p${s}`, new Date(Date.UTC(2027, 0, 5 + i * gap)).toISOString().slice(0, 10))) }).zoe;

describe("catalogue", () => {
  it("48 succès, sans code ni emoji en double", () => {
    expect(TOUS_LES_SUCCES).toHaveLength(48);
    expect(new Set(TOUS_LES_SUCCES.map((s) => s.code)).size).toBe(48);
    expect(new Set(TOUS_LES_SUCCES.map((s) => s.emoji)).size).toBe(48);
    expect(SUCCES.map((g) => g.succes.length)).toEqual([12, 8, 16, 8, 4]);
  });
});

describe("ma liste", () => {
  const s = (userId: string, submittedAt: string, validated = true): ListSubmission => ({ userId, submittedAt, validated });
  const deadline = "2027-01-10T22:59:59Z";

  it("premier à rendre, et dernières 24 h", () => {
    const r = run({}, { deadline, submissions: [s("zoe", "2027-01-02T10:00:00Z"), s("tonton", "2027-01-10T08:00:00Z")] });
    expect(r.zoe).toEqual({ presse: "2027-01-02" });
    expect(r.tonton).toEqual({ dernieres_volontes: "2027-01-10" });
  });

  it("la première liste rendue garde sa place tant qu'elle attend sa validation", () => {
    const r = run({ participants: ["tonton"] }, { deadline, submissions: [s("zoe", "2027-01-02T10:00:00Z", false), s("tonton", "2027-01-03T10:00:00Z")] });
    expect(r.tonton).toEqual({});
    expect(r.zoe).toEqual({});
  });

  it("la veille de la dernière journée, ou sans date de clôture : rien", () => {
    const early = s("zoe", "2027-01-02T10:00:00Z");
    expect(run({}, { deadline, submissions: [early, s("tonton", "2027-01-09T22:00:00Z")] }).tonton).toEqual({});
    expect(run({}, { submissions: [early, s("tonton", "2027-01-10T08:00:00Z")] }).tonton).toEqual({});
  });

  it("Cumulard : 5 bonus, sans compter les malus", () => {
    const criteria = (n: number) => [
      ...Array.from({ length: n }, (_, i) => ({ code: `b${i}`, label: "", points: 1, evaluation: "admin" as const, params: {} })),
      { code: "malus", label: "", points: -1, evaluation: "admin" as const, params: {} },
    ];
    const go = (n: number) =>
      run({
        ruleSet: { ...DEFAULT_RULE_SET, criteria: criteria(n), specialEvents: [] },
        adminAwards: [...criteria(n)].map((c) => ({ userId: "zoe", criterionCode: c.code, awarded: true })),
      }).zoe;
    expect(go(4).cumulard).toBeUndefined();
    expect(go(5).cumulard).toBe("2027-01-01");
  });
});

describe("Consensuel", () => {
  const day = (userId: string, d: string): ListSubmission => ({ userId, submittedAt: `${d}T10:00:00Z`, validated: true });
  const go = (others: Selection[]) =>
    run(
      { participants: ["zoe", "tonton", "lea"], personalities: twenty, selections: [sel("zoe", "p1", 1), sel("zoe", "p2", 2), ...others] },
      { submissions: [day("zoe", "2026-12-20"), day("tonton", "2026-12-22"), day("lea", "2026-12-24")] },
    );

  it("chaque candidat est sur au moins une autre liste, daté du dernier cité ailleurs", () => {
    const r = go([sel("tonton", "p1", 1), sel("tonton", "p3", 2), sel("lea", "p1", 1), sel("lea", "p2", 2)]);
    expect(r.zoe.consensuel).toBe("2026-12-24");
    expect(r.of("lea").consensuel).toBe("2026-12-24");
    expect(r.tonton.consensuel).toBeUndefined();
  });

  it("un seul candidat que personne d'autre n'a, ou cité par quelqu'un qui ne joue pas : rien", () => {
    expect(go([sel("tonton", "p1", 1)]).zoe.consensuel).toBeUndefined();
    expect(go([sel("tonton", "p1", 1), sel("absent", "p2", 1)]).zoe.consensuel).toBeUndefined();
  });
});

describe("Normie fait des vidéos", () => {
  // 10 joueurs, listes rendues du 11 au 20 décembre ; les `shared` premiers candidats sont sur les listes des `count` premiers
  const users = Array.from({ length: 10 }, (_, i) => `j${i + 1}`);
  const go = (shared: number, count = 10) =>
    run(
      { participants: users, personalities: twenty, selections: users.slice(0, count).flatMap((u) => twenty.slice(0, shared).map((p, i) => sel(u, p.id, i + 1))) },
      { submissions: users.map((userId, i) => ({ userId, submittedAt: `2026-12-${11 + i}T10:00:00Z`, validated: true })) },
    );

  it("5 candidats présents sur 10 listes, daté du jour où le 5e devient Normie", () => {
    expect(go(5).of("j1").super_normie).toBe("2026-12-20");
    expect(go(6).of("j10").super_normie).toBe("2026-12-20");
  });

  it("4 Normies, ou 5 candidats sur 9 listes seulement : rien", () => {
    expect(go(4).of("j1").super_normie).toBeUndefined();
    expect(go(5, 9).of("j1").super_normie).toBeUndefined();
  });
});

describe("Copier-coller, Club des cent, Toujours debout, Génération bingo", () => {
  it("Copier-coller : 10 en commun avec un même joueur, daté de la seconde liste, pour les deux", () => {
    const go = (tonton: number, lea = 0) =>
      run(
        {
          participants: ["zoe", "tonton", "lea"],
          personalities: twenty,
          selections: [...zoeList, ...twenty.slice(0, tonton).map((p, i) => sel("tonton", p.id, i + 1)), ...twenty.slice(10, 10 + lea).map((p, i) => sel("lea", p.id, i + 1))],
        },
        { submissions: [{ userId: "zoe", submittedAt: "2026-12-20T10:00:00Z", validated: true }, { userId: "tonton", submittedAt: "2026-12-22T10:00:00Z", validated: true }] },
      );
    expect(go(10).zoe.copier_coller).toBe("2026-12-22");
    expect(go(10).tonton.copier_coller).toBe("2026-12-22");
    expect(go(9).zoe.copier_coller).toBeUndefined();
    expect(go(5, 5).zoe.copier_coller).toBeUndefined(); // 10 en tout, mais avec deux joueurs
  });

  it("Club des cent : 4 centenaires au début de la saison, un mort à 99 ans n'en est pas un", () => {
    const go = (births: string[], events: DeathEvent[] = []) =>
      run({ personalities: births.map((b, i) => person(`x${i}`, b)), selections: births.map((_, i) => sel("zoe", `x${i}`, i + 1)), events }).zoe.club_des_cent;
    const old = ["1920-01-01", "1925-01-01", "1926-05-05"];
    expect(go([...old, "1927-01-01"])).toBe("2027-01-01");
    expect(go([...old, "1927-01-02"])).toBeUndefined();
    expect(go(["1920-01-01", "1925-01-01", "1926-05-05", "1924-01-01"], [death("x3", "2023-06-01")])).toBeUndefined();
  });

  it("Soldat inconnu : au moins 15 candidats de sa liste créés par lui, pas par un autre", () => {
    const go = (byZoe: number, byTonton = 0) =>
      run({
        personalities: twenty.map((p, i) => ({ ...p, createdBy: i < byZoe ? "zoe" : i < byZoe + byTonton ? "tonton" : null })),
        selections: [...zoeList, ...twenty.map((p, i) => sel("tonton", p.id, i + 1))],
      });
    expect(go(15).zoe.soldat_inconnu).toBe("2027-01-01");
    expect(go(15).tonton.soldat_inconnu).toBeUndefined();
    expect(go(14, 6).zoe.soldat_inconnu).toBeUndefined();
  });

  it("Toujours debout : saison finie, liste rendue, aucun mort (un Zombie ne compte pas)", () => {
    const go = (events: DeathEvent[], today = "2028-01-01") => run({ personalities: twenty, selections: zoeList, events, today });
    expect(go([]).zoe.toujours_debout).toBe("2027-12-31");
    expect(go([]).tonton.toujours_debout).toBeUndefined();
    expect(go([death("p1", "2024-01-01")]).zoe.toujours_debout).toBe("2027-12-31");
    expect(go([death("p1", "2027-12-31")]).zoe.toujours_debout).toBeUndefined();
    expect(go([], "2027-12-31").zoe.toujours_debout).toBeUndefined();
  });

  it("Génération bingo : 4 tranches d'âge du barème, au jour de la 4e", () => {
    const go = (births: string[]) =>
      run({ personalities: births.map((b, i) => person(`x${i}`, b)), selections: births.map((_, i) => sel("zoe", `x${i}`, i + 1)), events: births.map((_, i) => death(`x${i}`, `2027-0${i + 1}-10`)) }).zoe.generation_bingo;
    expect(go(["1990-01-01", "1975-01-01", "1955-01-01", "1940-01-01"])).toBe("2027-04-10");
    expect(go(["1990-01-01", "1975-01-01", "1955-01-01", "1956-01-01"])).toBeUndefined();
  });
});

describe("les décès", () => {
  it("paliers 1, 3, 5 et 10, au bon jour", () => {
    const r = withDeaths([1, 6, 11, 16, 2, 7, 12, 17, 3, 8]);
    expect(r).toMatchObject({ premiere_pelletee: "2027-01-05", caveau_familial: "2027-01-07", fosse_commune: "2027-01-09", hecatombe: "2027-01-14" });
    expect(r.quine).toBeUndefined();
    expect(withDeaths([1, 6]).caveau_familial).toBeUndefined();
  });

  it("Quine : une ligne du carton, pas quatre cases à la suite", () => {
    expect(withDeaths([5, 6, 7, 8]).quine).toBe("2027-01-08");
    expect(withDeaths([3, 4, 5, 6]).quine).toBeUndefined();
    expect(withDeaths([1, 5, 9, 13]).quine).toBeUndefined();
  });

  it("Double quine et Carton plein", () => {
    const eight = withDeaths([1, 2, 3, 4, 17, 18, 19, 20]);
    expect(eight).toMatchObject({ quine: "2027-01-08", double_quine: "2027-01-12" });
    expect(eight.carton_plein).toBeUndefined();
    expect(withDeaths(twenty.map((_, i) => i + 1)).carton_plein).toBe("2027-01-24");
  });

  describe("Zombies (morts avant la saison)", () => {
    const go = (zombies: number[], deaths: number[]) =>
      run({ personalities: twenty, selections: zoeList, events: [...zombies.map((s) => death(`p${s}`, "2021-09-17")), ...deaths.map((s) => death(`p${s}`, "2027-02-01"))] }).zoe;

    it("ne comptent pas comme des décès", () => {
      expect(go([1], [])).toEqual({});
      expect(go([1, 6], [11]).caveau_familial).toBeUndefined();
    });

    it("remplissent une ligne ou le carton, qu'un décès de la saison complète", () => {
      expect(go([5, 6], [7]).quine).toBeUndefined();
      expect(go([5, 6], [7, 8]).quine).toBe("2027-02-01");
      expect(go([1, 2, 3, 5, 6, 7], [4, 8]).double_quine).toBe("2027-02-01");
      const all = twenty.map((_, i) => i + 1);
      expect(go(all.slice(0, 19), [20]).carton_plein).toBe("2027-02-01");
      expect(go(all.slice(0, 18), [20]).carton_plein).toBeUndefined();
    });

    it("une ligne de Zombies seuls ne donne rien", () => {
      expect(go([5, 6, 7, 8], [])).toEqual({ necromancien: "2027-01-01" });
      expect(go([5, 6, 7, 8], [1]).quine).toBeUndefined();
    });
  });
});

describe("tableau de chasse", () => {
  it("Nez creux : personne d'autre ne l'avait", () => {
    const r = run({ personalities: twenty, selections: [sel("zoe", "p1", 1), sel("zoe", "p2", 2), sel("tonton", "p1", 1)], events: [death("p1", "2027-02-01")] });
    expect(r.zoe.nez_creux).toBeUndefined();
    expect(run({ personalities: twenty, selections: [sel("zoe", "p1", 1)], events: [death("p1", "2027-02-01")] }).zoe.nez_creux).toBe("2027-02-01");
  });

  it("centenaire, moins de 40 ans, grand écart", () => {
    const go = (...births: string[]) =>
      run({ personalities: births.map((b, i) => person(`x${i}`, b)), selections: births.map((_, i) => sel("zoe", `x${i}`, i + 1)), events: births.map((_, i) => death(`x${i}`, "2027-06-01")) }).zoe;
    expect(go("1927-06-01").vin_de_garde).toBe("2027-06-01");
    expect(go("1927-06-02").vin_de_garde).toBeUndefined();
    expect(go("1987-06-02").parti_trop_tot).toBe("2027-06-01");
    expect(go("1987-06-01").parti_trop_tot).toBeUndefined();
    expect(go("1930-01-01", "1980-01-01").grand_ecart).toBe("2027-06-01");
    expect(go("1930-01-01", "1979-01-01").grand_ecart).toBeUndefined();
  });

  it("Tour du monde : une seule nationalité par mort", () => {
    const go = (nats: string[][]) =>
      run({ personalities: nats.map((n, i) => person(`x${i}`, "1950-01-01", n)), selections: nats.map((_, i) => sel("zoe", `x${i}`, i + 1)), events: nats.map((_, i) => death(`x${i}`, `2027-0${i + 1}-01`)) }).zoe;
    expect(go([["FR"], ["BE"], ["US"], ["IT"], ["FR", "ES"]]).tour_du_monde).toBe("2027-05-01");
    expect(go([["FR", "BE"], ["US", "IT"], ["ES", "PT"]]).tour_du_monde).toBeUndefined();
  });

  it("Loi des séries : 3 décès en 30 jours", () => {
    expect(withDeaths([1, 6, 11], 15).loi_des_series).toBe("2027-02-04");
    expect(withDeaths([1, 6, 11], 16).loi_des_series).toBeUndefined();
  });

  it("EHPAD, Kamikaze, Nécromancien : âge moyen au début de la saison", () => {
    const go = (births: string[], zombies = 0) =>
      run({
        personalities: births.map((b, i) => person(`x${i}`, b)),
        selections: births.map((_, i) => sel("zoe", `x${i}`, i + 1)),
        events: Array.from({ length: zombies }, (_, i) => death(`x${i}`, "2022-05-01")),
      }).zoe;
    expect(go(["1940-01-01", "1950-01-01"]).ehpad).toBe("2027-01-01");
    expect(go(["1946-01-01", "1948-01-01"]).ehpad).toBeUndefined();
    expect(go(["1980-01-01", "1976-01-01"]).kamikaze).toBe("2027-01-01");
    expect(go(["1977-01-01", "1977-01-01"]).kamikaze).toBeUndefined();
    expect(go(["1950-01-01", "1950-01-01", "1950-01-01"], 3).necromancien).toBe("2027-01-01");
    expect(go(["1950-01-01", "1950-01-01", "1950-01-01"], 2).necromancien).toBeUndefined();
  });

  it("Strike : trois morts cités d'affilée sur sa liste", () => {
    const go = (events: DeathEvent[]) =>
      run({ personalities: twenty, selections: [sel("zoe", "p1", 1), sel("zoe", "p2", 2), sel("zoe", "p3", 3), sel("tonton", "p4", 1)], events }).zoe;
    expect(go([death("p1", "2027-02-01"), death("p9", "2027-02-15"), death("p2", "2027-03-01"), death("p3", "2027-04-01")]).strike).toBe("2027-04-01");
    expect(go([death("p1", "2027-02-01"), death("p4", "2027-02-15"), death("p2", "2027-03-01"), death("p3", "2027-04-01")]).strike).toBeUndefined();
  });

  it("Doublé, Bon anniversaire, Sur le fil", () => {
    const go = (events: DeathEvent[]) => run({ personalities: twenty, selections: zoeList, events }).zoe;
    expect(go([death("p1", "2027-03-10"), death("p2", "2027-03-10")]).double).toBe("2027-03-10");
    expect(go([death("p1", "2027-03-10"), death("p2", "2027-03-11")]).double).toBeUndefined();
    expect(go([death("p1", "2027-01-01")]).bon_anniversaire).toBe("2027-01-01");
    expect(go([death("p1", "2027-01-02")]).bon_anniversaire).toBeUndefined();
    expect(go([death("p1", "2027-12-31")]).sur_le_fil).toBe("2027-12-31");
    expect(go([death("p1", "2027-12-30")]).sur_le_fil).toBeUndefined();
  });

  it("Tir groupé : la catégorie choisie par le joueur compte", () => {
    const people = ["a", "b", "c"].map((id) => person(id));
    const go = (lastCategory: string | null) =>
      run({
        personalities: people,
        selections: [sel("zoe", "a", 1), sel("zoe", "b", 2), { ...sel("zoe", "c", 3), categoryId: lastCategory }],
        events: people.map((p, i) => death(p.id, `2027-0${i + 1}-15`)),
      }).zoe;
    expect(go(null).tir_groupe).toBe("2027-03-15");
    expect(go("c2").tir_groupe).toBeUndefined();
  });

  it("Cocorico : 5 morts français, binational selon la nationalité retenue", () => {
    const go = (last: Partial<Selection>) => {
      const people = [...Array.from({ length: 4 }, (_, i) => person(`f${i}`)), person("bi", "1950-01-01", ["FR", "BE"])];
      return run({
        personalities: people,
        selections: people.map((p, i) => ({ ...sel("zoe", p.id, i + 1), ...(p.id === "bi" ? last : {}) })),
        events: people.map((p, i) => death(p.id, `2027-0${i + 1}-10`)),
      }).zoe.cocorico;
    };
    expect(go({})).toBe("2027-05-10");
    expect(go({ nationality: "BE" })).toBeUndefined();
  });

  it("Spare : deux morts cités d'affilée sur sa liste", () => {
    const go = (events: DeathEvent[]) =>
      run({ personalities: twenty, selections: [sel("zoe", "p1", 1), sel("zoe", "p2", 2), sel("tonton", "p2", 1), sel("tonton", "p3", 2)], events });
    expect(go([death("p1", "2027-02-01"), death("p2", "2027-05-01")]).zoe.spare).toBe("2027-05-01");
    // Un mort que personne n'avait ne casse pas la série
    expect(go([death("p1", "2027-02-01"), death("p9", "2027-03-01"), death("p2", "2027-05-01")]).zoe.spare).toBe("2027-05-01");
    // Un mort cité par un autre joueur, entre les deux, la casse
    expect(go([death("p1", "2027-02-01"), death("p3", "2027-03-01"), death("p2", "2027-05-01")]).zoe.spare).toBeUndefined();
    expect(go([death("p1", "2027-02-01"), death("p2", "2027-05-01")]).tonton.spare).toBeUndefined();
    // Un mort d'avant la saison ne compte pas
    expect(go([death("p1", "2026-12-20"), death("p2", "2027-05-01")]).zoe.spare).toBeUndefined();
  });

  it("Jackpot et Tout ça pour ça", () => {
    const one = (birth: string, codes: string[]) =>
      run({ personalities: [person("x", birth)], selections: [sel("zoe", "x", 1)], events: [death("x", "2027-06-01", { modifierCodes: codes })] }).zoe;
    expect(one("1992-01-01", ["pas_naturel"]).jackpot).toBe("2027-06-01");
    expect(one("1950-01-01", []).jackpot).toBeUndefined();
    expect(one("1950-01-01", []).tout_ca_pour_ca).toBeUndefined();
    expect(one("1950-01-01", ["injection_letale"]).tout_ca_pour_ca).toBe("2027-06-01");
  });
});

describe("jokers", () => {
  const go = (jokers: Joker[], events: DeathEvent[]) =>
    run({ personalities: twenty, selections: [sel("zoe", "p1", 1), sel("zoe", "p2", 2), sel("tonton", "p3", 1), sel("tonton", "p4", 2)], jokers, events });
  const bernadette = (predictedDate: string): Joker => ({ userId: "zoe", type: "countdown", targetSelectionId: "zoe-p1", predictedDate });

  it("Bernadette réussi, raté de peu, raté de loin", () => {
    const e = [death("p1", "2027-03-10")];
    expect(go([bernadette("2027-03-10")], e).zoe).toMatchObject({ madame_irma: "2027-03-10" });
    expect(go([bernadette("2027-03-10")], e).zoe.trois_jours_pres).toBeUndefined();
    expect(go([bernadette("2027-03-13")], e).zoe.trois_jours_pres).toBe("2027-03-10");
    expect(go([bernadette("2027-03-14")], e).zoe.trois_jours_pres).toBeUndefined();
    expect(go([bernadette("2027-03-14")], [death("p1", "2027-03-10", { announcedDate: "2027-03-12" })]).zoe.trois_jours_pres).toBe("2027-03-10");
  });

  it("Crève, salaud.e ! : réussi seulement s'il meurt", () => {
    const j: Joker = { userId: "zoe", type: "creve", targetSelectionId: "zoe-p1" };
    expect(go([j], [death("p1", "2027-03-10")]).zoe.voeu_exauce).toBe("2027-03-10");
    const survived = run({ personalities: twenty, selections: [sel("zoe", "p1", 1)], jokers: [j], today: "2028-01-01" });
    expect(survived.zoe.voeu_exauce).toBeUndefined();
  });

  it("Les bons comptes : les deux Complicités", () => {
    const js: Joker[] = ["p3", "p4"].map((p) => ({ userId: "zoe", type: "complicite", targetSelectionId: `tonton-${p}` }));
    expect(go(js, [death("p3", "2027-03-10")]).zoe.bons_comptes).toBeUndefined();
    expect(go(js, [death("p3", "2027-03-10"), death("p4", "2027-04-10")]).zoe.bons_comptes).toBe("2027-04-10");
  });

  it("Cheh ! : vote gagné sur son candidat", () => {
    expect(go([], [death("p1", "2027-03-10", { cheh: { yes: 2, no: 0 } })]).zoe.cheh).toBe("2027-03-10");
    expect(go([], [death("p1", "2027-03-10", { cheh: { yes: 1, no: 1 } })]).zoe.cheh).toBeUndefined();
    expect(go([], [death("p1", "2027-03-10", { cheh: { yes: 2, no: 0 } })]).tonton.cheh).toBeUndefined();
  });

  it("Increvable : le Crève a raté, à la fin de la saison", () => {
    const j: Joker = { userId: "zoe", type: "creve", targetSelectionId: "zoe-p1" };
    expect(run({ personalities: twenty, selections: [sel("zoe", "p1", 1)], jokers: [j], today: "2028-01-01" }).zoe.increvable).toBe("2027-12-31");
    expect(run({ personalities: twenty, selections: [sel("zoe", "p1", 1)], jokers: [j] }).zoe.increvable).toBeUndefined();
    expect(go([j], [death("p1", "2027-03-10")]).zoe.increvable).toBeUndefined();
  });

  it("Complice malgré lui : pour celui qui avait le candidat", () => {
    const j: Joker = { userId: "zoe", type: "complicite", targetSelectionId: "tonton-p3" };
    const r = go([j], [death("p3", "2027-03-10")]);
    expect(r.tonton.complice_malgre_lui).toBe("2027-03-10");
    expect(r.zoe.complice_malgre_lui).toBeUndefined();
    expect(go([j], []).tonton.complice_malgre_lui).toBeUndefined();
  });

  it("Coup de poignard : seulement au décès, pour l'auteur du Jeand'O", () => {
    const j: Joker = { userId: "zoe", type: "jeando", targetSelectionId: "tonton-p3" };
    expect(go([j], []).zoe).toEqual({});
    const r = go([j], [death("p3", "2027-03-10")]);
    expect(r.zoe.coup_de_poignard).toBe("2027-03-10");
    expect(r.tonton.coup_de_poignard).toBeUndefined();
  });
});

describe("classement", () => {
  it("Sur le trône : le jour où l'on passe premier, même dépassé ensuite", () => {
    const r = run({
      personalities: twenty,
      selections: [sel("zoe", "p1", 1), sel("tonton", "p2", 1), sel("tonton", "p3", 2)],
      events: [death("p1", "2027-02-01"), death("p2", "2027-03-01"), death("p3", "2027-03-02")],
    });
    expect(r.zoe.sur_le_trone).toBe("2027-02-01");
    expect(r.tonton.sur_le_trone).toBeDefined();
    expect(run({ personalities: twenty, selections: zoeList }).zoe.sur_le_trone).toBeUndefined();
  });

  it("Remontada : 15 places d'un coup", () => {
    // n joueurs ont chacun un mort ; « zoe », dernière, en a deux le même jour et passe en tête
    const go = (n: number) => {
      const others = Array.from({ length: n }, (_, i) => `j${i}`);
      return run({
        participants: [...others, "zoe"],
        personalities: [...others.map((u) => person(u)), person("a"), person("b")],
        selections: [...others.map((u) => sel(u, u, 1)), sel("zoe", "a", 1), sel("zoe", "b", 2)],
        events: [...others.map((u) => death(u, "2027-02-01")), death("a", "2027-03-01"), death("b", "2027-03-01")],
      }).zoe;
    };
    expect(go(15).remontada).toBe("2027-03-01");
    expect(go(14).remontada).toBeUndefined();
  });

  it("Grande Faucheuse et Poulidor : une fois la saison finie", () => {
    const season = { personalities: twenty, selections: [sel("zoe", "p1", 1), sel("tonton", "p2", 1)], events: [death("p1", "2027-02-01")] };
    expect(run(season).zoe.grande_faucheuse).toBeUndefined();
    const end = run({ ...season, today: "2028-01-01" });
    expect(end.zoe.grande_faucheuse).toBe("2027-12-31");
    expect(end.tonton.poulidor).toBe("2027-12-31");
    expect(end.tonton.grande_faucheuse).toBeUndefined();
  });
});

describe("Faux départ", () => {
  const validated = "2026-12-21T07:47:42Z";
  const go = (recordedAt: string | null, deathDate = "2026-12-18", validatedAt: string | null = validated) => {
    const input: Partial<ScoringInput> = {
      ruleSet: { ...DEFAULT_RULE_SET, criteria: DEFAULT_RULE_SET.criteria.filter((c) => c.code === "zombie"), specialEvents: [] },
      personalities: [person("p")],
      selections: [sel("zoe", "p", 1), sel("tonton", "p", 1)],
      // Tonton est validé après l'enregistrement du décès : Zombie
      validatedAt: { zoe: validatedAt, tonton: "2026-12-25T10:00:00Z" },
      events: [death("p", deathDate, { recordedAt })],
    };
    const r = run(input);
    const full = { chehMode: "vote", participants: ["zoe", "tonton"], jokers: [], adminAwards: [], categoriesCount: 10, season: { year: 2027, start: "2027-01-01", end: "2027-12-31" }, today: "2027-07-01", ...input } as ScoringInput;
    const total = (u: string) => computeScores(full).rankings.find((x) => x.userId === u)!.totalPoints;
    return { succes: r.zoe.faux_depart, tonton: r.tonton.faux_depart, zoe: total("zoe"), autre: total("tonton") };
  };

  it("décès enregistré après la validation : succès et pas de malus ; l'autre liste garde le sien", () => {
    expect(go("2026-12-21T17:41:51Z")).toEqual({ succes: "2026-12-21", tonton: undefined, zoe: 0, autre: -1 });
  });
  it("enregistré avant la validation, date inconnue ou liste sans date : Zombie", () => {
    expect(go("2026-12-20T10:00:00Z")).toMatchObject({ succes: undefined, zoe: -1 });
    expect(go(null)).toMatchObject({ succes: undefined, zoe: -1 });
    expect(go("2026-12-21T17:41:51Z", "2026-12-18", null)).toMatchObject({ succes: undefined, zoe: -1 });
  });
  it("mort pendant la saison : pas un faux départ", () => {
    expect(go("2027-01-02T10:00:00Z", "2027-01-01").succes).toBeUndefined();
  });
});
