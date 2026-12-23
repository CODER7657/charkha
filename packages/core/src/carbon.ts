import type { FeedstockClass } from "./contracts.ts";

/* ------------------------------------------------------------------ *
 * Carbon factors.
 *
 * Every number here MUST carry a `source` string naming where it came
 * from. A judge will ask "where did 2.4 come from" and "we guessed" is a
 * losing answer. If you change a value, change its source with it, and
 * where a number is our assumption the source string has to say so.
 *
 * docs/CARBON-METHOD.md has the formula, a lot worked by hand, which of
 * these sources were actually read, and what the method leaves out.
 * ------------------------------------------------------------------ */

export type Factor = { value: number; unit: string; source: string };

const IPCC_BIOCHAR = "IPCC 2019 Refinement to the 2006 Guidelines, Vol.4 Ch.2 Appendix 4";

export const FACTORS = {
  /**
   * The headline factor: tCO2e still locked up after 100 years per dry tonne
   * of straw biochar made between 450 and 600 C and applied to soil.
   *
   *   0.49 tC/t x 0.80 x 44/12 = 1.4373, rounded down
   *
   * sequestrationPerTonne() lowers it for a cooler kiln or a mixed feedstock.
   */
  biocharSequestrationPerTonne: {
    value: 1.437,
    unit: "tCO2e / t biochar",
    source: `${IPCC_BIOCHAR}: Table 4Ap.1 (0.49 tC per tonne of dry biochar, rice husks and rice straw, pyrolysis) x Table 4Ap.2 (0.80 remaining after 100 years, 450-600 C) x 44/12. Used for every named straw; other herbaceous residue is 0.65 in the same table, so this under-credits it on purpose.`,
  },
  biocharOrganicCarbon: {
    value: 0.49,
    unit: "tC / t dry biochar",
    source: `${IPCC_BIOCHAR}, Table 4Ap.1: rice husks and rice straw, pyrolysis, 0.49 +/- 41% (95% confidence limit).`,
  },
  /** "mixed" does not say what it is, so it gets the lowest pyrolysis value IPCC lists. */
  biocharOrganicCarbonMixed: {
    value: 0.35,
    unit: "tC / t dry biochar",
    source: `${IPCC_BIOCHAR}, Table 4Ap.1: biosolids, pyrolysis, 0.35 +/- 40%, the lowest pyrolysis value in the table. Applied to "mixed" feedstock because its composition is not recorded.`,
  },
  biocharPermanence: {
    value: 0.8,
    unit: "fraction of biochar C left after 100 years",
    source: `${IPCC_BIOCHAR}, Table 4Ap.2: medium temperature pyrolysis (450-600 C), 0.80 +/- 11%. Cropland and grassland mineral soils only. Hotter runs keep 0.80; the 0.89 listed above 600 C is not claimed.`,
  },
  biocharPermanenceLowTemp: {
    value: 0.65,
    unit: "fraction of biochar C left after 100 years",
    source: `${IPCC_BIOCHAR}, Table 4Ap.2: low temperature (350-450 C), 0.65 +/- 15%. Used up to and including 450 C.`,
  },
  /**
   * Lot tonnage has no stated moisture basis, and biochar yields are per DRY
   * tonne, so the tonnage is treated as wet.
   */
  feedstockDryFraction: {
    value: 0.7,
    unit: "t dry matter / t as received",
    source:
      "Assumed 30% moisture (wet basis), because the system does not record moisture. 30% is the wetter of the two corn stover cases in Roberts et al. (2010), Environ. Sci. Technol. 44(2):827-833, p.828 and SI Table S2 (15% and 30%). It is a stand-in for a measured value, not a measurement of Indian straw.",
  },
  /** Mass yield of biochar from dry feedstock, used when the output was not weighed. */
  biocharYieldFromFeedstock: {
    value: 0.28,
    unit: "t biochar / t dry feedstock",
    source:
      "Charkha planning value for slow pyrolysis, set just below the 28.8-29.6 wt% of dry feedstock in Roberts et al. (2010), SI Table S2 (switchgrass, corn stover, yard waste). For rice straw itself see Park, Lee, Ryu & Park (2014), Bioresource Technology 155:63-70, which reports yield on the ash-free organic fraction and so is not directly comparable.",
  },
  /** The most biochar a dry tonne is credited for, whatever output is claimed. */
  maxBiocharYield: {
    value: 0.35,
    unit: "t biochar / t dry feedstock",
    source:
      "Typical slow pyrolysis product split of 35% char, 35% gas, 30% liquid: Roberts et al. (2010), Environ. Sci. Technol. 44(2):827-833, p.827; also the upper bound of the paper's own char-yield sensitivity range (SI).",
  },
  /**
   * Road freight emission factor, India-specific, well-to-wheel.
   * Baled residue is volume-limited on short rural hauls, so we use the
   * medium-truck factor rather than the lower long-haul HCV one.
   */
  roadFreight: {
    value: 0.14,
    unit: "kgCO2e / tonne-km",
    source:
      "Smart Freight Centre, 'India Default GHG Emission Values v1.0' (complementing GLEC Framework v3.0), road emission intensity table: Medium Commercial Vehicle (GVW 5-12 t, payload 3.5-8 t), diesel, WTW = 0.1400 kgCO2e/tonne-km (carried over; the 2026-12-23 review could not open the PDF to re-check it). We do NOT use the lighter 12-20 t HCV figure (0.0902) because baled crop residue fills the truck by volume long before payload. The publisher's method includes empty running, so it is applied to the loaded distance, not doubled.",
  },
  /**
   * Process energy debited per tonne of biochar: auxiliary electricity plus
   * the gas that lights the kiln. Heat after start-up comes from the syngas.
   */
  pyrolysisProcessDebit: {
    value: 0.057,
    unit: "tCO2e / t biochar",
    source:
      "Electricity: 55 kWh/t biochar (our plant assumption, not measured) x 0.823 tCO2/MWh = 45.3 kg. Grid factor: Central Electricity Authority, 'CO2 Baseline Database for the Indian Power Sector' User Guide v19.0, Table S-1, FY 2022-23, excluding renewables; the figure including them is 0.716, so this is the higher one. Start-up gas: 58 MJ/t dry feedstock (Roberts et al. 2010, Environ. Sci. Technol. 44(2):827-833, p.829) / 0.28 yield x 0.056 kgCO2/MJ (methane combustion) = 11.6 kg. Total 56.9 kg, rounded up.",
  },
} as const satisfies Record<string, Factor>;

/** Refuse a number that cannot be a real quantity, before it reaches a credit. */
const quantity = (name: string, n: number): number => {
  if (!Number.isFinite(n) || n < 0) throw new RangeError(`invalid input: ${name} must be a finite number >= 0, got ${n}`);
  return n;
};

/** Emissions of moving `tonnes` over `km` loaded, in kgCO2e. Empty running is in the factor. */
export const transportKgCo2e = (tonnes: number, km: number): number =>
  quantity("tonnes", tonnes) * quantity("km", km) * FACTORS.roadFreight.value;

/** The most biochar a lot can be credited for, from its as-received tonnage. */
export const maxCreditableBiocharTonnes = (feedstockTonnes: number): number =>
  quantity("feedstockTonnes", feedstockTonnes) * FACTORS.feedstockDryFraction.value * FACTORS.maxBiocharYield.value;

/** IPCC gives no permanence below this. */
const MIN_PYROLYSIS_C = 350;
/** 450 C is in both the low and medium IPCC bands; the lower value wins. */
const LOW_TEMP_MAX_C = 450;

/** tCO2e locked up per tonne of biochar, for what was pyrolysed and how hot. */
export const sequestrationPerTonne = (
  batch: { feedstock?: FeedstockClass; pyrolysisPeakTempC?: number } = {},
): number => {
  const t = batch.pyrolysisPeakTempC;
  if (t !== undefined && !(Number.isFinite(t) && t >= MIN_PYROLYSIS_C))
    throw new RangeError(`invalid input: no permanence factor for a peak temperature of ${t} C`);
  const carbon = batch.feedstock === "mixed" ? FACTORS.biocharOrganicCarbonMixed : FACTORS.biocharOrganicCarbon;
  const permanence =
    t !== undefined && t <= LOW_TEMP_MAX_C ? FACTORS.biocharPermanenceLowTemp : FACTORS.biocharPermanence;
  return floorMilli((carbon.value * permanence.value * 44) / 12) / 1000;
};

export type CreditMath = {
  grossSequestrationTco2e: number;
  transportDebitTco2e: number;
  processDebitTco2e: number;
  netTonnesCo2e: number;
};

/**
 * Net credit for one converted lot. Deliberately simple and fully
 * auditable - every term traces to a FACTORS entry.
 *
 * `feedstockTonnes` is the as-received weight. The biochar credited is never
 * more than that weight could have yielded, whatever `biocharTonnes` claims.
 *
 * `qualityScore` comes from a colour heuristic. It has no basis as a measure
 * of carbon content; it is a discount only, and can never raise a credit.
 *
 * The result can be negative. The registry refuses to issue in that case.
 */
export const computeCredit = (args: {
  feedstockTonnes: number;
  biocharTonnes?: number;
  transportKm: number;
  qualityScore: number;
  feedstock?: FeedstockClass;
  pyrolysisPeakTempC?: number;
}): CreditMath => {
  const limit = maxCreditableBiocharTonnes(args.feedstockTonnes);
  const biochar =
    args.biocharTonnes === undefined
      ? args.feedstockTonnes * FACTORS.feedstockDryFraction.value * FACTORS.biocharYieldFromFeedstock.value
      : Math.min(quantity("biocharTonnes", args.biocharTonnes), limit);
  if (!Number.isFinite(args.qualityScore))
    throw new RangeError(`invalid input: qualityScore must be a finite number, got ${args.qualityScore}`);
  const quality = Math.max(0, Math.min(1, args.qualityScore));

  /* Whole thousandths of a tonne: the credit rounds down and each debit up,
     so the parts we publish always add up to the net we issue. */
  const gross = floorMilli(biochar * sequestrationPerTonne(args) * quality);
  /* Feedstock in, biochar back out to the field over the same distance. */
  const transport = ceilMilli(transportKgCo2e(args.feedstockTonnes + biochar, args.transportKm) / 1000);
  const process = ceilMilli(biochar * FACTORS.pyrolysisProcessDebit.value);
  return {
    grossSequestrationTco2e: gross / 1000,
    transportDebitTco2e: transport / 1000,
    processDebitTco2e: process / 1000,
    netTonnesCo2e: (gross - transport - process) / 1000,
  };
};

/* The 1e-6 keeps 2.874 from becoming 2.873 over a float's last bit; the + 0
   turns a negative zero into zero. */
const floorMilli = (n: number) => Math.floor(n * 1000 + 1e-6);
const ceilMilli = (n: number) => Math.ceil(n * 1000 - 1e-6) + 0;
