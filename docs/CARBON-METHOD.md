# How Charkha works out a carbon credit

**This is a prototype. No carbon registry, auditor or standards body has validated this
method or any credit it produces. Do not sell or claim these credits as offsets.**

The code is [`packages/core/src/carbon.ts`](../packages/core/src/carbon.ts); the refusals
are in [`issueCredit.ts`](../agents/registry/src/skills/issueCredit.ts). Sources were
last checked on 2026-12-23.

## Formula

```
limit      = lot_t × 0.70 × 0.35                    most biochar the lot could yield
biochar_t  = min(reported output, limit − already credited for this match)
gross      = biochar_t × (Corg × Fperm × 44/12) × quality       rounded down
transport  = (lot_t + biochar_t) × km × 0.14 / 1000             rounded up
process    = biochar_t × 0.057                                  rounded up
net        = gross − transport − process
```

Every term is in tCO₂e and rounded to 0.001. The factor `Corg × Fperm × 44/12` is itself
rounded down to 0.001. If `net` is zero or less, no credit is issued. Inputs that are
negative or not finite are refused.

| Peak temperature | Named straw or stover | `mixed` |
|---|---|---|
| 350 to 450 °C | 1.167 | 0.834 |
| above 450 °C | 1.437 | 1.026 |

## Factors

**Confirmed** means the number was read in the document itself, at the place given.

| Factor | Value | Source | Status |
|---|---|---|---|
| Organic carbon in straw biochar | 0.49 tC/t dry | IPCC 2019 Refinement [1], Table 4Ap.1, p. Ap4.2: rice husks and rice straw, pyrolysis, ±41% | Confirmed |
| Organic carbon, `mixed` | 0.35 tC/t dry | Same table: biosolids, pyrolysis, ±40%. The lowest pyrolysis value listed | Value confirmed; using it for `mixed` is our choice |
| Carbon left after 100 years, above 450 °C | 0.80 | IPCC [1], Table 4Ap.2, p. Ap4.3: 450–600 °C, ±11% | Confirmed |
| Carbon left after 100 years, up to 450 °C | 0.65 | Same table: 350–450 °C, ±15% | Confirmed |
| Dry share of lot weight | 0.70 | The wetter corn stover case (30% moisture) in Roberts et al. [2], p. 828 | Value confirmed; applying it to Indian residue is our assumption |
| Highest biochar yield credited | 0.35 t/t dry | Roberts et al. [2], p. 827: typical slow pyrolysis gives 35% char | Confirmed |
| Planning yield when output is not weighed | 0.28 t/t dry | Our choice, just under the 28.8–29.6% in Roberts et al. [3], Table S2 | Our assumption. Not used for issued credits |
| Road freight | 0.14 kgCO₂e/t-km | Smart Freight Centre India [4], medium truck, 5–12 t, diesel | **Could not verify** |
| Grid electricity, inside the process debit | 0.823 tCO₂/MWh | CEA user guide v19.0 [5], Table S-1, p. 1, FY 2022-23, without renewables | Confirmed |
| Auxiliary electricity | 55 kWh/t biochar | None | Our assumption |
| Kiln start-up gas | 58 MJ/t dry feedstock | Roberts et al. [2], p. 829 | Confirmed |

The process debit is 55 kWh × 0.823 = 45.3 kg, plus 58 MJ ÷ 0.28 × 0.056 kgCO₂/MJ =
11.6 kg, or 56.9 kg per tonne of biochar, rounded up to 0.057 t. The 0.056 is the CO₂ from
burning methane: 44/16 ÷ 50 MJ/kg = 0.055, rounded up.

Things to know about these sources:

- **IPCC calls this appendix a "basis for future methodological development"**, not a
  finished method. It covers biochar applied to cropland and grassland mineral soils only.
  The IPCC site refused automated access, so the tables were read in a copy of the full
  Volume 4 on a third-party server. Verra's VM0044 v1.1 [6], Tables 3 and 4, reprints the
  same values. A corrigendum to the appendix exists that we could not open.
- **CEA also publishes 0.716 tCO₂/MWh**, which includes renewables and is the figure it
  recommends as the grid factor for that year. We use the higher one. Newer versions of
  the database exist.
- **The road factor**: the publisher's site refused automated access. A search extract
  shows 0.1400 on a medium diesel row but not which column it belongs to. Someone should
  open the PDF and check it.
- **Park et al. 2014** [7] is the rice straw study behind an earlier version of the yield
  factor. We could not open it. Search extracts say it reports about 25–28% on the
  ash-free part of the straw above 500 °C, which is a different basis from ours.

## Worked example

12 t of paddy straw, 42.5 km from the unit, 520 °C, 3.2 t of biochar reported, quality
score 0.88.

| Step | Working | Result |
|---|---|---|
| Limit | 12 × 0.70 × 0.35 | 2.94 t, so 2.94 of the 3.2 t counts |
| Factor | 0.49 × 0.80 × 44/12 = 1.4373 | 1.437 |
| Gross | 2.94 × 1.437 × 0.88 = 3.7178 | 3.717 |
| Transport | (12 + 2.94) × 42.5 × 0.14 = 88.89 kg | 0.089 |
| Process | 2.94 × 0.057 = 0.16758 | 0.168 |
| **Net** | 3.717 − 0.089 − 0.168 | **3.460 tCO₂e** |

Before this method was tightened, the same lot was credited 3.831 tCO₂e. The tests hold
these numbers as literals, not as calls back into the code.

## Assumptions

- **Lot weight is treated as wet.** Nothing records moisture. Lots estimated from
  satellite fire energy are closer to dry mass, so they are under-credited.
- **Reported biochar is treated as dry.** If it was weighed wet after quenching, it is
  over-counted, up to the limit.
- **Transport is one loaded trip each way**: feedstock in, biochar back over the same
  distance. Smart Freight Centre says its road factors account for empty running, so the
  distance is not doubled. Distance is the straight line × 1.3, not a measured route.
- **The quality score is only a discount.** It comes from a colour heuristic, which has no
  established link to carbon content. It is limited to 0–1, so it can lower a credit but
  never raise one. It is not a scientific adjustment.
- **Above 600 °C we keep 0.80**, although IPCC lists 0.89.

## Not covered

- **Application to soil is not proven.** The method assumes the biochar reaches cropland
  or grassland soil. The evidence is one photo and a location. Until it is applied, there
  is no removal to credit.
- **Biochar weight, temperature and H/C ratio are self-reported.** A missing H/C ratio
  passes the check with a note.
- **Methane, nitrous oxide and soot from the kiln** are not debited. For simple kilns
  methane can be significant.
- **Baling, collection, shredding fuel, drying fuel, spreading and plant construction**
  are not debited.
- **Avoided burning is not claimed**, and nor are changes in soil emissions or crop yield.
- **Satellite lots may already have burned.** A lot's tonnage is estimated from the energy
  of a fire, which is residue consumed, not residue waiting to be collected.
- **Additionality, leakage, buffer pools and uncertainty deductions** are not handled. The
  IPCC ranges above (±41% on carbon content) are not deducted.
- **Claims in other registries** are not checked.
- **The credential shows the biochar claimed, not the amount credited**, when the limit applies. In the
  example it would say 3.2 t while the credit covers 2.94 t. Showing both needs a new field.
- **The limit per match holds within one registry process.** Running several needs a database constraint.

## Sources

1. IPCC (2019), 2019 Refinement to the 2006 Guidelines, Vol. 4, Ch. 2, Appendix 4.
   [Official file, not opened](https://www.ipcc-nggip.iges.or.jp/public/2019rf/pdf/4_Volume4/19R_V4_Ch02_Ap4_Biochar.pdf) ·
   [copy that was read](https://beta.ghg.inergy.vn/upload/others/2025/03/27/19R_V4_IPCC%202019_AFOLU_B%E1%BA%A3n%20%C4%91%E1%BA%A7y%20%C4%91%E1%BB%A7-a46c6adf-fb39-45c1-bab0-ab7dda2e0b5a.pdf)
2. Roberts et al. (2010), Environ. Sci. Technol. 44(2):827–833.
   [Paper](https://www.css.cornell.edu/faculty/lehmann/publ/ES&T%2044,%20827-833,%202010%20Roberts.pdf)
3. The same paper's
   [supporting information](https://www.css.cornell.edu/faculty/lehmann/publ/ES&T%2044,%20827-833,%202010%20supporting%20online%20Roberts.pdf)
4. Smart Freight Centre (2025), India Default GHG Emission Values.
   [PDF, not opened](https://smart-freight-centre-media.s3.amazonaws.com/documents/India_Default_GHG_Emission_Values_SFC_INDIA_v1_2.pdf) ·
   [method summary](https://www.climatiq.io/data/source/smart-freight-centre-india)
5. Central Electricity Authority (December 2023), CO₂ Baseline Database User Guide v19.0.
   [PDF](https://cea.nic.in/api/cdm-report-version/view-pdf/en/74)
6. Verra, VM0044 v1.1.
   [PDF](https://verra.org/wp-content/uploads/2023/07/VM0044-Methodology-for-Biochar-Utilization-in-Soil-and-Non-Soil-Applications-v1.1.pdf)
7. Park, Lee, Ryu & Park (2014), Bioresource Technology 155:63–70.
   [Record, not opened](https://pubmed.ncbi.nlm.nih.gov/24423650/)
