import type { OpportunityAnalysis } from '../types/copilot';

export const pursuitRatingScale = [
  '1 · Automatic no-go',
  '2 · Pass',
  '3 · Pursue with conditions',
  '4 · Pursue',
  '5 · Strong pursuit',
];

export function getPursuitRating(analysis: OpportunityAnalysis) {
  const { dailyServiceableParcels, serviceableSharePct, exclusionBreakdown } = analysis.volumeSummary;
  const feasibleScenarios = analysis.pricingScenarios.filter((scenario) => scenario.feasible);
  const meetsMarginTarget = feasibleScenarios.some(
    (scenario) => scenario.postRoundingMarginPct !== null
      && scenario.postRoundingMarginPct >= scenario.targetMarginPct,
  );
  const hasHighRisk = analysis.risks.some((risk) => risk.severity === 'High');
  const provisional = analysis.isProvisional || analysis.acceptedAssumptions.length > 0;
  const strongFit = dailyServiceableParcels !== null && (serviceableSharePct ?? 0) >= 85;

  let score: number;
  let rationale: string;
  if (analysis.autoNoGoTriggered) {
    score = 1;
    rationale = 'The analysis triggered the automatic no-go margin guardrail.';
  } else if (analysis.verdict === 'Pass') {
    score = 2;
    rationale = (serviceableSharePct ?? 100) < 35
      ? 'The estimated serviceable share is below the report’s 35% pursuit threshold.'
      : 'The analysis could not identify a feasible pricing scenario for the serviceable scope.';
  } else if (analysis.verdict === 'Pursue with conditions') {
    score = 3;
    rationale = 'Advance discovery and resolve the conditions below before committing to scope or rates.';
  } else if (strongFit && meetsMarginTarget && !hasHighRisk && !provisional) {
    score = 5;
    rationale = 'At least 85% of declared volume is serviceable, a feasible scenario meets its margin target, and the report flags no high risks or provisional assumptions.';
  } else {
    score = 4;
    rationale = 'The report supports pursuing the opportunity. A 5 requires at least 85% serviceable volume, a feasible scenario at target margin, and no flagged high risks or provisional assumptions.';
  }

  const serviceable = dailyServiceableParcels === null || serviceableSharePct === null
    ? 'Serviceable volume is unavailable. Confirm the declared parcel volume.'
    : `An estimated ${dailyServiceableParcels.toLocaleString('en-US')} parcels/day (${serviceableSharePct}% of declared volume) fit the modeled scope.`;
  const exclusions = exclusionBreakdown.length > 0
    ? ` Exclusions include ${exclusionBreakdown.map((item) => item.reason).join(', ')}.`
    : '';
  const operationalRisks = analysis.risks.filter((risk) => risk.category === 'Operational');
  const commercialRisks = analysis.risks.filter((risk) => risk.category === 'Commercial');
  const financialRisks = analysis.risks.filter((risk) => risk.category === 'Financial');
  const nextAction = analysis.followUps.reduce<OpportunityAnalysis['followUps'][number] | undefined>(
    (first, action) => !first || action.priority < first.priority ? action : first,
    undefined,
  );
  const pricingEvidence = feasibleScenarios.length > 0
    ? feasibleScenarios.map((scenario) => {
        const margin = scenario.postRoundingMarginPct;
        const check = margin !== null && margin >= scenario.targetMarginPct
          ? ' (meets target)'
          : '';
        return `${scenario.name} ${margin?.toFixed(2) ?? 'unavailable'}${margin !== null ? '%' : ''}${check}`;
      }).join(', ') + ' post-rounding contribution margin.'
    : 'No feasible standard pricing scenario is available.';

  return {
    score,
    rationale,
    criteria: [
      {
        id: 'service',
        label: 'Service fit & eligible volume',
        detail: serviceable + exclusions,
        section: 'service-fit',
        link: 'View requirement checks',
      },
      {
        id: 'operations',
        label: 'Operational risk',
        detail: operationalRisks.length > 0
          ? operationalRisks.map((risk) => risk.detail).join(' ')
          : analysis.volumeSummary.peakMultiplier === null
            ? 'Peak demand is unspecified. Confirm the peak profile before agreeing capacity.'
            : `The report models a ${analysis.volumeSummary.peakMultiplier}× peak and records no operational risk for it.`,
        section: 'risks-playbook',
        link: 'View risks',
      },
      {
        id: 'pricing',
        label: 'Pricing & financial risk',
        detail: [pricingEvidence, ...financialRisks.map((risk) => risk.detail)].join(' '),
        section: 'pricing-matrix',
        link: 'View pricing scenarios',
      },
      {
        id: 'commercial',
        label: 'Commercial risk & strategy',
        detail: commercialRisks.length > 0
          ? commercialRisks.map((risk) => `${risk.detail} ${risk.mitigation}`).join(' ')
          : analysis.positioningAndNegotiation[0]?.guidance ?? 'Commercial positioning is pending.',
        section: 'negotiation-playbook',
        link: 'View negotiation guidance',
      },
      {
        id: 'follow-up',
        label: 'Evidence & next action',
        detail: [
          provisional ? 'The analysis relies on provisional inputs.' : '',
          nextAction ? nextAction.action : 'The report lists no follow-up actions.',
        ].filter(Boolean).join(' '),
        section: 'priority-actions',
        link: 'View priority actions',
      },
    ] as const,
  };
}
