import { describe, it, expect } from "vitest";
import { FACTORS, computeCredit, maxCreditableBiocharTonnes, sequestrationPerTonne, transportKgCo2e } from "./carbon.ts";

/* "Where did that number come from" is the question this file answers. */

describe("carbon factors", () => {
  it("every factor cites a source", () => {
    for (const [name, factor] of Object.entries(FACTORS)) {
      expect(factor.source, `${name} has no source`).toBeTruthy();
      expect(factor.source.length, `${name}'s source is too thin to be a citation`).toBeGreaterThan(40);
      expect(factor.source, `${name} is still a placeholder`).not.toMatch(/placeholder|TODO|TBD/i);
    }
  });

  it("derives sequestration from the IPCC Tier-1 defaults it cites", () => {
    // FCorg 0.49 tC/t biochar (rice straw, pyrolysis) x Fperm 0.80 x 44/12
    expect(FACTORS.biocharSequestrationPerTonne.value).toBeCloseTo(0.49 * 0.8 * (44 / 12), 3);
  });

  it("keeps every factor physically plausible", () => {
    expect(FACTORS.biocharYieldFromFeedstock.value).toBeGreaterThan(0);
    expect(FACTORS.biocharYieldFromFeedstock.value).toBeLessThan(1);
    // A tonne of biochar cannot lock more CO2 than its carbon could possibly hold.
    expect(FACTORS.biocharSequestrationPerTonne.value).toBeLessThan(44 / 12);
    expect(FACTORS.pyrolysisProcessDebit.value).toBeLessThan(FACTORS.biocharSequestrationPerTonne.value);
  });
});

describe("computeCredit", () => {
  it("nets out to exactly the reported gross minus the reported debits", () => {
    const m = computeCredit({ feedstockTonnes: 12, biocharTonnes: 3.2, transportKm: 42.5, qualityScore: 0.88 });
    expect(m.netTonnesCo2e).toBeCloseTo(
      m.grossSequestrationTco2e - m.transportDebitTco2e - m.processDebitTco2e,
      9,
    );
  });

  it("clamps a quality score outside 0..1 rather than inventing carbon", () => {
    const over = computeCredit({ feedstockTonnes: 10, transportKm: 10, qualityScore: 5 });
    const perfect = computeCredit({ feedstockTonnes: 10, transportKm: 10, qualityScore: 1 });
    expect(over.netTonnesCo2e).toBe(perfect.netTonnesCo2e);
  });

  it("can go negative when the haul is long enough to eat the credit", () => {
    const absurd = computeCredit({ feedstockTonnes: 10, transportKm: 5000, qualityScore: 1 });
    expect(absurd.netTonnesCo2e).toBeLessThan(0);
  });
});

/* ------------------------------------------------------------------ *
 * Worked by hand from the published factors, as literals. None of these
 * expectations reads FACTORS, so a wrong factor or a wrong formula fails.
 * The working is in docs/CARBON-METHOD.md.
 * ------------------------------------------------------------------ */
describe("computeCredit against hand-worked lots", () => {
  /* biochar 2 t is under the limit of 10 x 0.70 x 0.35 = 2.45 t
     gross      2 x 1.437 x 1                 = 2.874
     transport  (10 + 2) x 50 x 0.14 / 1000   = 0.084
     process    2 x 0.057                     = 0.114
     net                                      = 2.676 */
  it("a measured batch inside the yield limit", () => {
    expect(
      computeCredit({ feedstockTonnes: 10, biocharTonnes: 2, transportKm: 50, qualityScore: 1 }),
    ).toEqual({
      grossSequestrationTco2e: 2.874,
      transportDebitTco2e: 0.084,
      processDebitTco2e: 0.114,
      netTonnesCo2e: 2.676,
    });
  });

  /* 3.2 t claimed, limit 12 x 0.70 x 0.35 = 2.94 t
     gross      2.94 x 1.437 x 0.88 = 3.7178  -> down 3.717
     transport  14.94 x 42.5 x 0.14 = 88.893 kg -> up 0.089
     process    2.94 x 0.057        = 0.16758 -> up   0.168
     net                                         3.460 */
  it("limits a claimed output to what the dry matter could have yielded", () => {
    const lot = {
      feedstockTonnes: 12,
      transportKm: 42.5,
      qualityScore: 0.88,
      pyrolysisPeakTempC: 520,
      feedstock: "paddy_straw" as const,
    };
    const m = computeCredit({ ...lot, biocharTonnes: 3.2 });
    expect(m).toEqual({
      grossSequestrationTco2e: 3.717,
      transportDebitTco2e: 0.089,
      processDebitTco2e: 0.168,
      netTonnesCo2e: 3.46,
    });
    expect(computeCredit({ ...lot, biocharTonnes: 1_000_000 })).toEqual(m);
  });

  /* 10 t as received -> 7 t dry -> 1.96 t biochar; 1.96 x 1.437 = 2.81652 */
  it("applies the dry-feedstock yield to dry mass, not to the weight on the truck", () => {
    const m = computeCredit({ feedstockTonnes: 10, transportKm: 0, qualityScore: 1 });
    expect(m.grossSequestrationTco2e).toBe(2.816);
  });

  it("rounds the credit down and the debits up, never the other way", () => {
    // gross 0.0014370 -> 0.001, process 0.000057 -> 0.001, haul 0.0001414 -> 0.001
    expect(computeCredit({ feedstockTonnes: 0.1, biocharTonnes: 0.001, transportKm: 10, qualityScore: 1 })).toEqual({
      grossSequestrationTco2e: 0.001,
      transportDebitTco2e: 0.001,
      processDebitTco2e: 0.001,
      netTonnesCo2e: -0.001,
    });
  });

  it("gives an empty lot nothing, even when an output is claimed for it", () => {
    const m = computeCredit({ feedstockTonnes: 0, biocharTonnes: 5, transportKm: 10, qualityScore: 1 });
    expect(m.grossSequestrationTco2e).toBe(0);
    expect(m.netTonnesCo2e).toBe(0);
  });
});

describe("permanence and carbon content follow the batch", () => {
  // IPCC 2019 Vol.4 Ch.2 App.4: FCorg x Fperm x 44/12, rounded down to 3 dp.
  it.each([
    ["paddy_straw", 520, 1.437], // 0.49 x 0.80
    ["paddy_straw", 451, 1.437],
    ["paddy_straw", 450, 1.167], // 0.49 x 0.65 - 450 sits in both IPCC bands
    ["paddy_straw", 350, 1.167],
    ["paddy_straw", 700, 1.437], // the 0.89 band is not claimed
    ["wheat_straw", 520, 1.437],
    ["mixed", 520, 1.026], // 0.35 x 0.80
    ["mixed", 400, 0.834], // 0.35 x 0.65
  ] as const)("%s at %d C locks %d tCO2e per tonne", (feedstock, pyrolysisPeakTempC, expected) => {
    expect(sequestrationPerTonne({ feedstock, pyrolysisPeakTempC })).toBe(expected);
  });

  it("the default is the published headline factor", () => {
    expect(sequestrationPerTonne()).toBe(FACTORS.biocharSequestrationPerTonne.value);
  });

  it("refuses a temperature below anything IPCC gives a permanence for", () => {
    expect(() => sequestrationPerTonne({ pyrolysisPeakTempC: 349 })).toThrow(RangeError);
    expect(() => sequestrationPerTonne({ pyrolysisPeakTempC: Number.NaN })).toThrow(RangeError);
  });
});

describe("bad numbers are refused, never turned into a credit", () => {
  const good = { feedstockTonnes: 10, biocharTonnes: 2, transportKm: 50, qualityScore: 1 };
  for (const key of ["feedstockTonnes", "biocharTonnes", "transportKm"] as const) {
    it.each([Number.NaN, Infinity, -Infinity, -1])(`${key} = %d`, (bad) => {
      expect(() => computeCredit({ ...good, [key]: bad })).toThrow(RangeError);
    });
  }

  it.each([Number.NaN, Infinity, -Infinity])("qualityScore = %d", (bad) => {
    expect(() => computeCredit({ ...good, qualityScore: bad })).toThrow(RangeError);
  });

  it("transportKgCo2e refuses them too, so no route can carry a negative debit", () => {
    expect(transportKgCo2e(10, 100)).toBeCloseTo(140, 9);
    expect(() => transportKgCo2e(-1, 100)).toThrow(RangeError);
    expect(() => transportKgCo2e(10, Number.NaN)).toThrow(RangeError);
  });

  it("maxCreditableBiocharTonnes is 0.245 t per tonne as received", () => {
    expect(maxCreditableBiocharTonnes(10)).toBeCloseTo(2.45, 9);
    expect(() => maxCreditableBiocharTonnes(-1)).toThrow(RangeError);
  });
});
