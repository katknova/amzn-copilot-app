import Decimal from 'decimal.js';
import {
  CostComponentRow,
  PricingScenario,
  QuoteBandRate,
  ScenarioId,
  WeightBandMappingRow,
} from '../src/types/copilot.js';
import {
  PRICING_WORKBOOK_CONSTANTS,
  WORKBOOK_COST_TABLE,
} from './referenceData.js';

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export interface PricingComputationInput {
  dailyServiceableParcels: number | null;
  balearicShareWithinServiceablePct: number;
  sodSharePct: number;
  otpSharePct: number;
  targetRateCeilingEur: number | null;
  weightBandMapping: WeightBandMappingRow[];
  hasProvisionalMix: boolean;
  unsupportedQuoteBands: string[];
}

export interface PricingComputationResult {
  costComponents: CostComponentRow[];
  scenarios: PricingScenario[];
  roundingCheckNote: string;
  vpApprovalRequired: boolean;
  autoNoGoTriggered: boolean;
}

const QUOTE_BANDS: Array<'0–2 kg' | '2–5 kg' | '5–10 kg' | '10–15 kg'> = [
  '0–2 kg',
  '2–5 kg',
  '5–10 kg',
  '10–15 kg',
];

export function computePricingScenarios(
  input: PricingComputationInput
): PricingComputationResult {
  const fx = new Decimal(PRICING_WORKBOOK_CONSTANTS.fxUsdPerEur);
  const balearicMult = new Decimal(PRICING_WORKBOOK_CONSTANTS.balearicMultiplier);
  const balearicShare = new Decimal(input.balearicShareWithinServiceablePct).div(100);
  const mainlandShare = new Decimal(1).minus(balearicShare);
  const sodAddon = new Decimal(PRICING_WORKBOOK_CONSTANTS.sodCostEur).mul(
    new Decimal(input.sodSharePct).div(100)
  );
  const otpAddon = new Decimal(PRICING_WORKBOOK_CONSTANTS.otpCostEur).mul(
    new Decimal(input.otpSharePct).div(100)
  );
  const premiumAddon = sodAddon.plus(otpAddon);

  // 1. Compute exact unit costs in EUR per quote band
  const costComponents: CostComponentRow[] = WORKBOOK_COST_TABLE.map((row) => {
    const firstMile = new Decimal(row.firstMileUsd);
    const middleMile = new Decimal(row.middleMileUsd);
    const homeDelivery = new Decimal(row.homeDeliveryUsd);
    const fixed = new Decimal(row.fixedUsd);

    const totalUsd = firstMile.plus(middleMile).plus(homeDelivery).plus(fixed);
    const baseEur = totalUsd.div(fx);

    // Apply 1.35x multiplier on middle-mile + home-delivery for Balearic share
    const linehaulAndDeliveryEur = middleMile.plus(homeDelivery).div(fx);
    const fixedAndFirstEur = firstMile.plus(fixed).div(fx);
    const geographyAdjustedDelivery = linehaulAndDeliveryEur
      .mul(mainlandShare)
      .plus(linehaulAndDeliveryEur.mul(balearicMult).mul(balearicShare));
    const geoAdjustedEur = fixedAndFirstEur.plus(geographyAdjustedDelivery);
    const totalCostEur = geoAdjustedEur.plus(premiumAddon);

    return {
      bandLabel: row.bandLabel,
      firstMileUsd: row.firstMileUsd,
      middleMileUsd: row.middleMileUsd,
      homeDeliveryUsd: row.homeDeliveryUsd,
      fixedUsd: row.fixedUsd,
      baseEur: Number(baseEur.toFixed(4)),
      geographyAdjustedEur: Number(geoAdjustedEur.toFixed(4)),
      premiumAddOnEur: Number(premiumAddon.toFixed(4)),
      totalCostEur: Number(totalCostEur.toFixed(4)),
    };
  });

  // 2. Map eligible shares per quote band
  const bandShares = new Map<string, { sharePct: number | null; status: 'quoted' | 'unavailable' | 'excluded'; note?: string }>();
  for (const band of QUOTE_BANDS) {
    if (input.unsupportedQuoteBands.includes(band)) {
      bandShares.set(band, {
        sharePct: null,
        status: 'unavailable',
        note: 'Awaiting confirmed band allocation',
      });
      continue;
    }
    const matching = input.weightBandMapping.filter(
      (r) => r.quoteBandLabel === band && r.status !== 'excluded'
    );
    if (matching.length === 0) {
      bandShares.set(band, {
        sharePct: null,
        status: 'unavailable',
        note: 'No source weight share mapped',
      });
      continue;
    }
    const anyUnavailable = matching.some((m) => m.status === 'unavailable' || m.adjustedSharePct === null);
    if (anyUnavailable) {
      bandShares.set(band, {
        sharePct: null,
        status: 'unavailable',
        note: 'Provisional gap — awaiting confirmed weight mix',
      });
      continue;
    }
    const sumShare = matching.reduce((acc, m) => acc.plus(m.adjustedSharePct ?? 0), new Decimal(0));
    bandShares.set(band, {
      sharePct: Number(sumShare.toFixed(2)),
      status: 'quoted',
      note: matching.some((m) => m.status === 'provisional') ? 'Provisional normalized share' : undefined,
    });
  }

  // Normalize quoted bands to 100% of quoted volume for blended deal-level margin check
  let totalQuotedShare = new Decimal(0);
  for (const band of QUOTE_BANDS) {
    const info = bandShares.get(band);
    if (info && info.status === 'quoted' && info.sharePct !== null) {
      totalQuotedShare = totalQuotedShare.plus(info.sharePct);
    }
  }

  const hasUsableVolume =
    input.dailyServiceableParcels !== null &&
    input.dailyServiceableParcels > 0 &&
    totalQuotedShare.gt(0);

  // 3. Build Aggressive, Balanced, Conservative scenarios
  const scenarioConfigs: Array<{
    id: ScenarioId;
    name: string;
    subtitle: string;
    targetMarginPct: number;
    rationale: string;
    negotiationGuidance: string;
  }> = [
    {
      id: 'aggressive',
      name: 'Aggressive',
      subtitle: 'Volume-winning rate structure at 13.5% pre-rounding floor buffer',
      targetMarginPct: 13.8,
      rationale:
        'Positions Amazon Shipping sharply against incumbent 2-attempt pricing while respecting the 13% contribution margin floor after two-decimal EUR rounding.',
      negotiationGuidance:
        'Use only when buyer confirms full weight distribution and commits ≥85% of Spain B2C volume. Offer no further unit discount below 13% floor.',
    },
    {
      id: 'balanced',
      name: 'Balanced',
      subtitle: 'Recommended competitive Iberia rate card (~17.5% margin)',
      targetMarginPct: 17.5,
      rationale:
        'Balances win probability in competitive electronics/retail RFQs with buffer for Balearic share drift and seasonal mix variance.',
      negotiationGuidance:
        'Lead with 7-day weekend delivery at €0 surcharge as total-cost advantage; hold 0–2 kg and 2–5 kg rates firm while offering OTP bundle clarity.',
    },
    {
      id: 'conservative',
      name: 'Conservative',
      subtitle: 'Target 21.0% contribution margin protection',
      targetMarginPct: 21.5,
      rationale:
        'Achieves the 21% commercial margin target and absorbs potential heavier-band drift if >10 kg shipments exceed forecast.',
      negotiationGuidance:
        'Anchor opening commercial discussions here when peak surge capacity or 3rd-attempt exceptions remain unresolved.',
    },
  ];

  const scenarios: PricingScenario[] = scenarioConfigs.map((cfg) => {
    if (!hasUsableVolume) {
      return {
        id: cfg.id,
        name: cfg.name,
        subtitle: cfg.subtitle,
        feasible: false,
        infeasibleReason: 'Unavailable — serviceable volume or weight mix is missing',
        vpApprovalRequired: false,
        autoNoGo: false,
        postRoundingMarginPct: null,
        targetMarginPct: PRICING_WORKBOOK_CONSTANTS.targetMarginPct,
        floorMarginPct: PRICING_WORKBOOK_CONSTANTS.floorMarginPct,
        noGoThresholdPct: PRICING_WORKBOOK_CONSTANTS.autoNoGoMarginPct,
        blendedRateEur: null,
        totalUnitCostEur: null,
        quoteBands: QUOTE_BANDS.map((b) => ({
          bandLabel: b,
          rateEur: null,
          unitCostEur: costComponents.find((c) => c.bandLabel === b)?.totalCostEur ?? null,
          volumeSharePct: null,
          status: 'unavailable',
          note: 'Awaiting volume & weight mix',
        })),
        rationale: cfg.rationale,
        negotiationGuidance: cfg.negotiationGuidance,
      };
    }

    const marginFrac = new Decimal(cfg.targetMarginPct).div(100);
    let blendedCost = new Decimal(0);
    let blendedRate = new Decimal(0);

    const quoteBands: QuoteBandRate[] = QUOTE_BANDS.map((band) => {
      const costRow = costComponents.find((c) => c.bandLabel === band)!;
      const shareInfo = bandShares.get(band)!;

      if (shareInfo.status !== 'quoted' || shareInfo.sharePct === null) {
        return {
          bandLabel: band,
          rateEur: null,
          unitCostEur: Number(new Decimal(costRow.totalCostEur).toFixed(2)),
          volumeSharePct: null,
          status: shareInfo.status,
          note: shareInfo.note,
        };
      }

      const costDec = new Decimal(costRow.totalCostEur);
      let rawRate = costDec.div(new Decimal(1).minus(marginFrac));

      // Apply optional target rate ceiling pressure to Aggressive scenario if buyer supplied a binding price ceiling
      if (cfg.id === 'aggressive' && input.targetRateCeilingEur !== null && input.targetRateCeilingEur > 0) {
        // Blend ceiling constraint proportionally against 0-2 kg anchor
        const baseAnchor = new Decimal(costComponents[0].totalCostEur).div(new Decimal(1).minus(marginFrac));
        const ceilingRatio = new Decimal(input.targetRateCeilingEur).div(baseAnchor);
        if (ceilingRatio.lt(1)) {
          rawRate = rawRate.mul(ceilingRatio);
        }
      }

      // Round quoted EUR rate to 2 decimal places (excl. VAT) BEFORE computing deal margin
      const roundedRate = new Decimal(rawRate.toFixed(2));
      const normalizedWeight = new Decimal(shareInfo.sharePct).div(totalQuotedShare);

      blendedCost = blendedCost.plus(costDec.mul(normalizedWeight));
      blendedRate = blendedRate.plus(roundedRate.mul(normalizedWeight));

      return {
        bandLabel: band,
        rateEur: Number(roundedRate.toFixed(2)),
        unitCostEur: Number(costDec.toFixed(2)),
        volumeSharePct: shareInfo.sharePct,
        status: 'quoted',
        note: shareInfo.note,
      };
    });

    const postRoundingMarginPct = blendedRate.gt(0)
      ? Number(blendedRate.minus(blendedCost).div(blendedRate).mul(100).toFixed(2))
      : null;

    const autoNoGo =
      postRoundingMarginPct !== null &&
      postRoundingMarginPct < PRICING_WORKBOOK_CONSTANTS.autoNoGoMarginPct;
    const vpApprovalRequired =
      postRoundingMarginPct !== null &&
      postRoundingMarginPct < PRICING_WORKBOOK_CONSTANTS.floorMarginPct;
    const feasible =
      postRoundingMarginPct !== null &&
      postRoundingMarginPct >= PRICING_WORKBOOK_CONSTANTS.floorMarginPct;

    let infeasibleReason: string | undefined;
    if (autoNoGo) {
      infeasibleReason = `Post-rounding margin (${postRoundingMarginPct}%) falls below 9.0% automatic no-go threshold.`;
    } else if (vpApprovalRequired) {
      infeasibleReason = `Post-rounding margin (${postRoundingMarginPct}%) falls below 13.0% standard floor; requires VP approval.`;
    }

    return {
      id: cfg.id,
      name: cfg.name,
      subtitle: cfg.subtitle,
      feasible,
      infeasibleReason,
      vpApprovalRequired,
      autoNoGo,
      postRoundingMarginPct,
      targetMarginPct: PRICING_WORKBOOK_CONSTANTS.targetMarginPct,
      floorMarginPct: PRICING_WORKBOOK_CONSTANTS.floorMarginPct,
      noGoThresholdPct: PRICING_WORKBOOK_CONSTANTS.autoNoGoMarginPct,
      blendedRateEur: Number(blendedRate.toFixed(2)),
      totalUnitCostEur: Number(blendedCost.toFixed(2)),
      quoteBands,
      rationale: cfg.rationale,
      negotiationGuidance: cfg.negotiationGuidance,
    };
  });

  const vpApprovalRequired = scenarios.some((s) => s.id !== 'aggressive' && s.vpApprovalRequired);
  const autoNoGoTriggered = scenarios.every((s) => !s.feasible && s.autoNoGo) || scenarios.some((s) => s.id === 'balanced' && s.autoNoGo);

  return {
    costComponents,
    scenarios,
    roundingCheckNote:
      'All quoted EUR rates are rounded to 2 decimal places (excl. VAT) using half-up decimal arithmetic before calculating deal-level blended contribution margin.',
    vpApprovalRequired,
    autoNoGoTriggered,
  };
}
