export type WorkflowStage = 'intake' | 'review' | 'report' | 'proposal';

export type ReviewStatus = 'pending' | 'paused' | 'continued' | 'resolved' | 'skipped';

export type VerdictType = 'Pursue' | 'Pursue with conditions' | 'Pass';

export type ScenarioId = 'aggressive' | 'balanced' | 'conservative';

export interface CitationRef {
  sourceId: string;
  filename: string;
  location: string;
  excerpt: string;
  assumption?: string;
}

export interface SourceDocument {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: 'parsed' | 'unreadable' | 'excluded';
  statusMessage: string;
  locationCount: number;
  isPasted?: boolean;
  sections: { location: string; text: string }[];
}

export interface CitedFact {
  id: string;
  field: string;
  label: string;
  value: string;
  category:
    | 'volume'
    | 'weight_mix'
    | 'geography'
    | 'service'
    | 'sla'
    | 'commercial'
    | 'peak'
    | 'risk';
  citation: CitationRef;
}

export interface CompetingValue {
  label: string;
  value: string;
  citation?: CitationRef;
}

export interface DataIssue {
  id: string;
  title: string;
  field: string;
  severity: 'high' | 'medium';
  impactArea: string;
  summary: string;
  impactDetail: string;
  competingValues: CompetingValue[];
  proposedAssumption: string;
  unavailableEffects: string[];
  resolution: 'unresolved' | 'corrected' | 'evidence_added' | 'accepted_provisional';
  correctedValue?: string;
  resolutionNote?: string;
  citations: CitationRef[];
}

export interface ServiceFitRow {
  id: string;
  requirement: string;
  requestedSpec: string;
  amazonCapability: string;
  status: 'supported' | 'conditional' | 'unsupported' | 'unverified';
  impactOnQuote: string;
  citations: CitationRef[];
}

export interface WeightBandMappingRow {
  sourceBandLabel: string;
  sourceSharePct: number | null;
  adjustedSharePct: number | null;
  quoteBandLabel: string;
  dailyVolume: number | null;
  status: 'mapped' | 'provisional' | 'excluded' | 'unavailable';
  note: string;
  citation?: CitationRef;
}

export interface QuoteBandRate {
  bandLabel: string;
  rateEur: number | null;
  unitCostEur: number | null;
  volumeSharePct: number | null;
  status: 'quoted' | 'unavailable' | 'excluded';
  note?: string;
}

export interface PricingScenario {
  id: ScenarioId;
  name: string;
  subtitle: string;
  feasible: boolean;
  infeasibleReason?: string;
  vpApprovalRequired: boolean;
  autoNoGo: boolean;
  postRoundingMarginPct: number | null;
  targetMarginPct: number;
  floorMarginPct: number;
  noGoThresholdPct: number;
  blendedRateEur: number | null;
  totalUnitCostEur: number | null;
  quoteBands: QuoteBandRate[];
  rationale: string;
  negotiationGuidance: string;
}

export interface CostComponentRow {
  bandLabel: string;
  firstMileUsd: number;
  middleMileUsd: number;
  homeDeliveryUsd: number;
  fixedUsd: number;
  baseEur: number;
  geographyAdjustedEur: number;
  premiumAddOnEur: number;
  totalCostEur: number;
}

export interface OpportunityRisk {
  id: string;
  category: 'Operational' | 'Commercial' | 'Financial';
  severity: 'High' | 'Medium' | 'Low';
  title: string;
  detail: string;
  mitigation: string;
  citations: CitationRef[];
}

export interface FollowUpAction {
  priority: number;
  owner: string;
  action: string;
  deadline: string;
  reason: string;
  citations: CitationRef[];
}

export interface ComparableDeal {
  oppId: string;
  sector: string;
  corridor: string;
  annualParcels: number;
  serviceFitSummary: string;
  outcome: 'Won' | 'Lost';
  similarityScore: number;
  drivers: string;
}

export interface ProposalDraft {
  headline: string;
  customerName: string;
  generatedDate: string;
  valueProposition: string;
  verifiedCapabilities: string[];
  proposedScope: string;
  exclusionsSummary: string;
  pricingApproachOmitted: string;
  pricingApproachIncluded: string;
  technologySummary: string;
  implementationPlan: string;
  supportingEvidence: string[];
  differentiators: string[];
  customerGuardrails: string[];
}

export interface OpportunityAnalysis {
  id: string;
  generatedAt: string;
  isProvisional: boolean;
  synopsisBasisLabel?: string;
  acceptedAssumptions: string[];
  unavailableCalculations: { metric: string; reason: string }[];
  verdict: VerdictType;
  verdictRationale: string;
  autoNoGoTriggered: boolean;
  vpApprovalRequired: boolean;
  attractivenessScore: number | null;
  attractivenessScaleLabel: string;
  winProbability: number | null;
  winProbabilityDrivers: {
    factor: string;
    effect: 'positive' | 'neutral' | 'negative';
    detail: string;
  }[];
  volumeSummary: {
    annualDeclaredParcels: number | null;
    dailyBasisDays: number;
    dailyDeclaredParcels: number | null;
    dailyServiceableParcels: number | null;
    dailyExcludedParcels: number | null;
    serviceableSharePct: number | null;
    peakDailyParcels: number | null;
    peakMultiplier: number | null;
    volumeBasisLabel: string;
    exclusionBreakdown: {
      reason: string;
      dailyParcels: number | null;
      sharePct: number | null;
      citation?: CitationRef;
    }[];
    overlappingExclusionsNote: string;
  };
  serviceFitRows: ServiceFitRow[];
  weightBandMapping: WeightBandMappingRow[];
  pricingScenarios: PricingScenario[];
  costBasis: {
    fxRateUsdPerEur: number;
    balearicMultiplier: number;
    sodCostEur: number;
    otpCostEur: number;
    balearicSharePct: number;
    sodSharePct: number;
    otpSharePct: number;
    roundingCheckNote: string;
    costComponents: CostComponentRow[];
  };
  risks: OpportunityRisk[];
  positioningAndNegotiation: {
    theme: string;
    guidance: string;
    proofPoint: string;
  }[];
  followUps: FollowUpAction[];
  comparables: ComparableDeal[];
  proposalDraft: ProposalDraft;
  sourceRegister: {
    sourceId: string;
    filename: string;
    status: string;
    locationCount: number;
    citedFactsCount: number;
  }[];
  versions: {
    capabilityRules: string;
    pricingWorkbook: string;
    historicalDataset: string;
  };
}

export interface OpportunitySession {
  id: string;
  accountName: string;
  crmId: string;
  stage: WorkflowStage;
  reviewStatus: ReviewStatus;
  sources: SourceDocument[];
  pastedContext: string;
  extractedFacts: CitedFact[];
  dataIssues: DataIssue[];
  analysis: OpportunityAnalysis | null;
  proposalConfig: {
    selectedScenarioId: ScenarioId;
    rateMode: 'omit' | 'include';
  };
  versions: {
    capabilityRules: string;
    pricingWorkbook: string;
    historicalDataset: string;
  };
}

export interface StructuredExtractionInput {
  accountName: string;
  annualParcels: number | null;
  dailyDeclaredParcels: number | null;
  dailyBasisDays: number;
  mainlandSpainSharePct: number | null;
  balearicSharePct: number | null;
  portugalSharePct: number | null;
  otherExcludedGeoSharePct: number | null;
  b2bOrPudoOrReturnsSharePct: number | null;
  overLimitSharePct: number | null;
  sodSharePct: number;
  otpSharePct: number;
  deliveryAttemptsRequested: number | null;
  peakMultiplier: number | null;
  targetRateCeilingEur: number | null;
  weightBands: {
    label: string;
    sharePct: number | null;
    citationLocation: string;
    citationFilename: string;
    excerpt: string;
  }[];
  unverifiedClaims: string[];
  synopsisLabel?: string;
}
