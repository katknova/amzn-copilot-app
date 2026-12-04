export const REFERENCE_VERSIONS = {
  capabilityRules: 'Iberia-Capability-Rules v2.4 (2026)',
  pricingWorkbook: 'PL_Industry_Challenge.xlsx v2026.1',
  historicalDataset: 'Historical_Opportunities.xlsx v2026.1',
};

export interface CapabilityRule {
  id: string;
  topic: string;
  supported: string;
  excluded: string;
  limits: string;
}

export const CAPABILITY_RULES: CapabilityRule[] = [
  {
    id: 'geo',
    topic: 'Geography coverage',
    supported: 'Mainland Spain and Balearic Islands (B2C residential)',
    excluded: 'Portugal, Canary Islands, Ceuta, Melilla, cross-border international',
    limits: '1.35x Balearic cost multiplier applied on island linehaul & delivery',
  },
  {
    id: 'channel',
    topic: 'Delivery model',
    supported: 'B2C home delivery (residential doorstep / concierge)',
    excluded: 'B2B palletized/commercial freight, PUDO networks, client returns',
    limits: '2 standard home delivery attempts included',
  },
  {
    id: 'transit',
    topic: 'Transit & weekend delivery',
    supported: '1–2 business days with Saturday & Sunday delivery at €0 surcharge',
    excluded: 'Same-day express or guaranteed time-slot windows',
    limits: 'Subject to regional cutoff and linehaul injection schedules',
  },
  {
    id: 'verification',
    topic: 'Recipient verification',
    supported: 'Optional Signature on Delivery (SOD +€0.10) and One-Time Password (OTP +€0.35)',
    excluded: 'ID document scanning or cash-on-delivery (COD)',
    limits: 'OTP recommended for high-value electronics instead of 3rd physical attempt',
  },
  {
    id: 'dimensions',
    topic: 'Weight & parcel dimensions',
    supported: 'Up to 15 kg and 80 × 80 × 60 cm',
    excluded: 'Parcels > 15 kg, > 80 × 80 × 60 cm, or dangerous/forbidden goods',
    limits: 'Oversize and dangerous goods cannot enter automated sortation',
  },
];

export interface WorkbookCostRow {
  bandLabel: '0–2 kg' | '2–5 kg' | '5–10 kg' | '10–15 kg';
  minKg: number;
  maxKg: number;
  firstMileUsd: number;
  middleMileUsd: number;
  homeDeliveryUsd: number;
  fixedUsd: number;
}

export const PRICING_WORKBOOK_CONSTANTS = {
  fxUsdPerEur: 1.16,
  balearicMultiplier: 1.35,
  sodCostEur: 0.10,
  otpCostEur: 0.35,
  targetMarginPct: 21.0,
  floorMarginPct: 13.0,
  autoNoGoMarginPct: 9.0,
};

// Base cost table modeled from PL_Industry_Challenge.xlsx (USD per parcel by quote band)
export const WORKBOOK_COST_TABLE: WorkbookCostRow[] = [
  {
    bandLabel: '0–2 kg',
    minKg: 0,
    maxKg: 2,
    firstMileUsd: 0.48,
    middleMileUsd: 0.62,
    homeDeliveryUsd: 1.78,
    fixedUsd: 0.34,
  },
  {
    bandLabel: '2–5 kg',
    minKg: 2,
    maxKg: 5,
    firstMileUsd: 0.64,
    middleMileUsd: 0.88,
    homeDeliveryUsd: 2.15,
    fixedUsd: 0.38,
  },
  {
    bandLabel: '5–10 kg',
    minKg: 5,
    maxKg: 10,
    firstMileUsd: 0.92,
    middleMileUsd: 1.36,
    homeDeliveryUsd: 2.74,
    fixedUsd: 0.44,
  },
  {
    bandLabel: '10–15 kg',
    minKg: 10,
    maxKg: 15,
    firstMileUsd: 1.24,
    middleMileUsd: 1.92,
    homeDeliveryUsd: 3.45,
    fixedUsd: 0.52,
  },
];

// Evaluation-time historical records ONLY (Outcome is label; Lost Reason & Final Margin % strictly excluded)
export interface HistoricalOpportunityRecord {
  oppId: string;
  sector: string;
  corridor: string;
  annualParcels: number;
  avgWeightKg: number;
  serviceFitPct: number;
  attemptsRequested: number;
  peakMultiplier: number;
  pricingPosition: 'aggressive' | 'balanced' | 'conservative';
  outcome: 'Won' | 'Lost';
  drivers: string;
}

export const HISTORICAL_OPPORTUNITIES: HistoricalOpportunityRecord[] = [
  {
    oppId: 'HIST-ES-104',
    sector: 'Consumer Electronics',
    corridor: 'Mainland ES + Balearics',
    annualParcels: 2650000,
    avgWeightKg: 3.4,
    serviceFitPct: 86,
    attemptsRequested: 2,
    peakMultiplier: 3.2,
    pricingPosition: 'balanced',
    outcome: 'Won',
    drivers: '2-attempt SLA accepted with OTP; Balearic share under 10%',
  },
  {
    oppId: 'HIST-ES-118',
    sector: 'Home Appliances & Tech',
    corridor: 'Mainland ES + Balearics',
    annualParcels: 3100000,
    avgWeightKg: 4.1,
    serviceFitPct: 82,
    attemptsRequested: 3,
    peakMultiplier: 4.5,
    pricingPosition: 'balanced',
    outcome: 'Lost',
    drivers: '3-attempt mandate and unvalidated 4.5x peak blocked SLA alignment',
  },
  {
    oppId: 'HIST-IB-129',
    sector: 'Omnichannel Retail',
    corridor: 'Iberia (ES + PT)',
    annualParcels: 4200000,
    avgWeightKg: 2.6,
    serviceFitPct: 74,
    attemptsRequested: 2,
    peakMultiplier: 2.8,
    pricingPosition: 'balanced',
    outcome: 'Won',
    drivers: 'Split-awarded Spain B2C to Amazon Shipping; incumbent kept Portugal',
  },
  {
    oppId: 'HIST-ES-142',
    sector: 'Fashion & Beauty',
    corridor: 'Mainland ES',
    annualParcels: 1850000,
    avgWeightKg: 1.5,
    serviceFitPct: 92,
    attemptsRequested: 2,
    peakMultiplier: 2.5,
    pricingPosition: 'aggressive',
    outcome: 'Won',
    drivers: 'Weekend delivery at €0 surcharge drove conversion over incumbent',
  },
  {
    oppId: 'HIST-ES-156',
    sector: 'Consumer Electronics',
    corridor: 'Mainland ES + Balearics',
    annualParcels: 2400000,
    avgWeightKg: 3.8,
    serviceFitPct: 84,
    attemptsRequested: 2,
    peakMultiplier: 3.5,
    pricingPosition: 'conservative',
    outcome: 'Lost',
    drivers: 'Conservative tier exceeded buyer ceiling without weekend value framing',
  },
  {
    oppId: 'HIST-ES-163',
    sector: 'Health & Wellness D2C',
    corridor: 'Mainland ES + Balearics',
    annualParcels: 1150000,
    avgWeightKg: 1.8,
    serviceFitPct: 90,
    attemptsRequested: 2,
    peakMultiplier: 2.2,
    pricingPosition: 'balanced',
    outcome: 'Won',
    drivers: 'Clean 0-5 kg weight profile and 1-2 day transit SLA',
  },
  {
    oppId: 'HIST-IB-171',
    sector: 'Marketplace Electronics',
    corridor: 'Iberia (ES + PT + PUDO)',
    annualParcels: 5400000,
    avgWeightKg: 4.5,
    serviceFitPct: 64,
    attemptsRequested: 3,
    peakMultiplier: 5.0,
    pricingPosition: 'balanced',
    outcome: 'Lost',
    drivers: 'High PUDO + Portugal share reduced serviceable volume below threshold',
  },
  {
    oppId: 'HIST-ES-188',
    sector: 'Lifestyle & Apparel',
    corridor: 'Mainland ES + Balearics',
    annualParcels: 1450000,
    avgWeightKg: 1.6,
    serviceFitPct: 89,
    attemptsRequested: 2,
    peakMultiplier: 3.0,
    pricingPosition: 'balanced',
    outcome: 'Won',
    drivers: 'Strong 0-2 kg density and clean EDI onboarding plan',
  },
];
