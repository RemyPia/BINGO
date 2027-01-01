import { describe, expect, it } from "vitest";
import { DEFAULT_RULE_SET } from "../src/lib/scoring/defaults";
import { isLateDraft, lateCountdown, listEditable, MALUS_RETARD, nextCountdown, type SeasonDates } from "../src/lib/calendar";
import { parisMoment } from "../src/lib/dates";

const season: SeasonDates = {
  submission_deadline: "2026-12-31T22:59:59Z",
  reveal_at: "2027-01-01T17:00:00Z",
  complicite_deadline: "2027-01-10T22:59:59Z",
  jeando_deadline: "2027-01-20T22:59:59Z",
};
const all = { countdown: 1, creve: 1, complicite: 2, jeando: 1 };
const at = (iso: string) => new Date(iso).getTime();

describe("calendrier 2027", () => {
  it("dates lisibles à l'heure de Paris", () => {
    expect(parisMoment(season.submission_deadline!)).toBe("31 décembre à 23h59");
    expect(parisMoment(season.reveal_at!)).toBe("1er janvier à 18h");
  });

  it("enchaîne clôture, révélation, premiers jokers puis Jeand'O", () => {
    expect(nextCountdown(season, all, at("2026-12-19T12:00:00Z"))?.label).toBe("Clôture des listes");
    expect(nextCountdown(season, all, at("2027-01-01T10:00:00Z"))?.label).toBe("Révélation des listes");
    const jokers = nextCountdown(season, all, at("2027-01-05T10:00:00Z"));
    expect(jokers?.label).toBe("Premiers jokers");
    expect(jokers?.detail).toBe("Bernadette, Crève, salaud.e ! et Complicité jusqu'au 10 janvier à 23h59");
    expect(nextCountdown(season, all, at("2027-01-15T10:00:00Z"))?.label).toBe("Jeand'O");
    expect(nextCountdown(season, all, at("2027-01-21T10:00:00Z"))).toBeNull();
  });

  it("une échéance disparaît une fois ses jokers joués", () => {
    const left = { countdown: 0, creve: 1, complicite: 0, jeando: 1 };
    expect(nextCountdown(season, left, at("2027-01-05T10:00:00Z"))?.detail).toBe("Crève, salaud.e ! jusqu'au 10 janvier à 23h59");
    expect(nextCountdown(season, { ...left, creve: 0 }, at("2027-01-05T10:00:00Z"))).toBeNull();
    expect(nextCountdown(season, { ...all, jeando: 0 }, at("2027-01-15T10:00:00Z"))).toBeNull();
  });

  it("liste figée à la clôture, corrigeable jusqu'à la révélation si refusée", () => {
    expect(listEditable("draft", season, at("2026-12-31T22:59:00Z"))).toBe(true);
    // En retard : encore possible jusqu'à la révélation, avec le malus
    expect(listEditable("draft", season, at("2026-12-31T23:00:00Z"))).toBe(true);
    expect(listEditable("draft", season, at("2027-01-01T17:00:01Z"))).toBe(false);
    expect(isLateDraft("draft", season, at("2026-12-31T22:59:00Z"))).toBe(false);
    expect(isLateDraft("draft", season, at("2027-01-01T10:00:00Z"))).toBe(true);
    expect(isLateDraft("refused", season, at("2027-01-01T10:00:00Z"))).toBe(false);
    expect(isLateDraft("draft", season, at("2027-01-01T17:00:01Z"))).toBe(false);
    expect(lateCountdown("draft", season, at("2027-01-01T10:00:00Z"))?.detail).toBe("−2 points, jusqu'au 1er janvier à 18h");
    expect(lateCountdown("validated", season, at("2027-01-01T10:00:00Z"))).toBeNull();
    expect(DEFAULT_RULE_SET.criteria.find((c) => c.code === "retard")?.points).toBe(-MALUS_RETARD);
    expect(listEditable("refused", season, at("2027-01-01T12:00:00Z"))).toBe(true);
    expect(listEditable("refused", season, at("2027-01-01T17:00:01Z"))).toBe(false);
    expect(listEditable("submitted", season, at("2026-12-01T00:00:00Z"))).toBe(false);
  });
});
