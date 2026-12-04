import Decimal from 'decimal.js';
import {
  CitationRef,
  CitedFact,
  ComparableDeal,
  DataIssue,
  FollowUpAction,
  OpportunityAnalysis,
  OpportunityRisk,
  ServiceFitRow,
  SourceDocument,
  StructuredExtractionInput,
  VerdictType,
  WeightBandMappingRow,
} from '../src/types/copilot.js';
import {
  ConflictDetectionFromAI,
  draftProposalAndRationaleWithGemini,
} from './geminiExtractor.js';
import { computePricingScenarios } from './pricingEngine.js';
import {
  HISTORICAL_OPPORTUNITIES,
  PRICING_WORKBOOK_CONSTANTS,
  REFERENCE_VERSIONS,
} from './referenceData.js';

export function buildDataIssues(
  structured: StructuredExtractionInput,
  aiConflicts: ConflictDetectionFromAI[],
  facts: CitedFact[],
  sources: SourceDocument[]
): DataIssue[] {
  const issues: DataIssue[] = [];
  const defaultCit: CitationRef = facts[0]?.citation ?? {
    sourceId: sources[0]?.id || 'src-1',
    filename: sources[0]?.filename || 'Uploaded source',
    location: sources[0]?.sections[0]?.location || 'Document',
    excerpt: sources[0]?.sections[0]?.text.slice(0, 180) || '',
  };

  // 1. Check weight band sum vs 100% or missing bands
  if (structured.weightBands.length === 0) {
    issues.push({
      id: 'issue-weight-missing',
      title: 'Shipment weight band distribution missing',
      field: 'weightBands',
      severity: 'high',
      impactArea: 'Pricing & quote bands',
      summary: 'No parcel weight distribution was found across quote bands (0–2, 2–5, 5–10, 10–15 kg).',
      impactDetail:
        'Deal-level contribution margin and scenario unit rates depend on the share of volume in each weight band.',
      competingValues: [
        { label: 'Extracted weight bands', value: 'None provided' },
      ],
      proposedAssumption:
        'If continuing without weight shares, scenario rates and margins will be marked Unavailable.',
      unavailableEffects: [
        'Post-rounding scenario margins and quoted EUR rates remain Unavailable',
        '10–15 kg and >15 kg exclusion split cannot be computed',
      ],
      resolution: 'unresolved',
      citations: [defaultCit],
    });
  } else {
    const validBands = structured.weightBands.filter((b) => typeof b.sharePct === 'number');
    const sumPct = validBands.reduce((acc, b) => acc + (b.sharePct || 0), 0);
    const roundedSum = Math.round(sumPct * 100) / 100;

    if (Math.abs(roundedSum - 100) > 0.5) {
      const bandCitations: CitationRef[] = validBands.slice(0, 2).map((b, i) => ({
        sourceId: findSourceId(sources, b.citationFilename),
        filename: b.citationFilename || defaultCit.filename,
        location: b.citationLocation || 'RFQ §5.4',
        excerpt: b.excerpt || `${b.label}: ${b.sharePct}%`,
        assumption:
          i === 0
            ? `Normalize reported ${roundedSum}% denominator proportionally across eligible bands.`
            : undefined,
      }));

      issues.push({
        id: 'issue-weight-sum',
        title: `Shipment weight band shares sum to ${roundedSum}% instead of 100%`,
        field: 'weightBands',
        severity: 'high',
        impactArea: 'Pricing & serviceable mix',
        summary: `Reported weight shares across ${validBands.length} bands sum to ${roundedSum}%.`,
        impactDetail:
          'Changes eligible daily parcel mix, >15 kg exclusions, and post-rounding contribution margins across all pricing scenarios.',
        competingValues: [
          ...validBands.map((b) => ({
            label: b.label,
            value: `${b.sharePct}%`,
            citation: {
              sourceId: findSourceId(sources, b.citationFilename),
              filename: b.citationFilename || defaultCit.filename,
              location: b.citationLocation || 'RFQ §5.4',
              excerpt: b.excerpt || `${b.label}: ${b.sharePct}%`,
            },
          })),
          { label: 'Reported total', value: `${roundedSum}%` },
        ],
        proposedAssumption: `Provisional adjustment: divide each reported band by the ${roundedSum}% denominator, exclude >15 kg shares, mark volumes and rates provisional, and flag the highest-band (10–15 kg) allocation as requiring customer confirmation.`,
        unavailableEffects: [
          '10–15 kg quote band marked Provisional / Pending confirmation in customer proposal until 100% mix is supplied',
          'Scenario volumes and margins carry a Provisional tag',
        ],
        resolution: 'unresolved',
        citations: bandCitations.length > 0 ? bandCitations : [defaultCit],
      });
    }
  }

  // 2. Check missing volume
  if (
    (structured.annualParcels === null || structured.annualParcels <= 0) &&
    (structured.dailyDeclaredParcels === null || structured.dailyDeclaredParcels <= 0)
  ) {
    issues.push({
      id: 'issue-volume-missing',
      title: 'Declared parcel volume not specified',
      field: 'annualParcels',
      severity: 'high',
      impactArea: 'Serviceable volume & commercial sizing',
      summary: 'Neither annual parcel volume nor daily dispatch volume was extracted.',
      impactDetail:
        'Without declared volume, serviceable daily parcels and pricing scenario rates cannot be sized.',
      competingValues: [{ label: 'Declared volume', value: 'Missing' }],
      proposedAssumption:
        'If continuing without declared volume, volume split and pricing scenarios will show Unavailable.',
      unavailableEffects: [
        'Serviceable daily parcel volume unavailable',
        'All pricing scenario tables unavailable',
      ],
      resolution: 'unresolved',
      citations: [defaultCit],
    });
  }

  // 3. Merge AI-detected cross-source conflicts (e.g. Fragmented Conflict case)
  aiConflicts.forEach((c, idx) => {
    // Avoid duplicating weight sum conflict already captured deterministically
    if (c.field === 'weightBands' && issues.some((i) => i.id === 'issue-weight-sum')) {
      return;
    }
    const cits: CitationRef[] = c.competingValues.map((cv) => ({
      sourceId: findSourceId(sources, cv.filename),
      filename: cv.filename || defaultCit.filename,
      location: cv.location || 'Source',
      excerpt: cv.excerpt || `${cv.label}: ${cv.value}`,
    }));
    issues.push({
      id: `issue-conflict-${idx + 1}`,
      title: c.title,
      field: c.field,
      severity: c.severity === 'medium' ? 'medium' : 'high',
      impactArea: c.impactArea,
      summary: c.summary,
      impactDetail: `Conflicting source figures affect ${c.impactArea.toLowerCase()} and pricing assumptions.`,
      competingValues: c.competingValues.map((cv) => ({
        label: cv.label,
        value: cv.value,
        citation: {
          sourceId: findSourceId(sources, cv.filename),
          filename: cv.filename || defaultCit.filename,
          location: cv.location || 'Source',
          excerpt: cv.excerpt,
        },
      })),
      proposedAssumption: c.proposedAssumption,
      unavailableEffects: [
        `Estimates derived from ${c.field} remain provisional until buyer confirms authoritative source`,
      ],
      resolution: 'unresolved',
      citations: cits.length > 0 ? cits : [defaultCit],
    });
  });

  // 4. Mandatory 3 delivery attempts gap
  if (
    structured.deliveryAttemptsRequested !== null &&
    structured.deliveryAttemptsRequested > 2
  ) {
    const attemptFacts = facts.filter(
      (f) =>
        f.field.toLowerCase().includes('attempt') ||
        f.value.toLowerCase().includes('attempt') ||
        f.citation.excerpt.toLowerCase().includes('attempt')
    );
    const attemptCits =
      attemptFacts.length > 0 ? attemptFacts.map((f) => f.citation) : [defaultCit];

    issues.push({
      id: 'issue-attempts-sla',
      title: `Mandatory ${structured.deliveryAttemptsRequested} home delivery attempts requested (standard is 2)`,
      field: 'deliveryAttemptsRequested',
      severity: 'high',
      impactArea: 'Service fit & SLA compliance',
      summary: `Customer specifies ${structured.deliveryAttemptsRequested} home attempts; Amazon Shipping Iberia supports 2 standard attempts.`,
      impactDetail:
        'Unresolved 3-attempt requirement prevents unconditional pursuit and must be flagged before binding commercial terms.',
      competingValues: [
        {
          label: 'Customer requirement',
          value: `${structured.deliveryAttemptsRequested} home attempts`,
          citation: attemptCits[0],
        },
        { label: 'Amazon Shipping Iberia SLA', value: '2 standard home attempts' },
      ],
      proposedAssumption:
        'Flag as a commercial condition (Pursue with conditions), position OTP verification to cut failed first attempts, and verify separately whether customer waives the 3rd attempt.',
      unavailableEffects: [
        'Unconditional SLA sign-off blocked; proposal states 2-attempt standard SLA',
      ],
      resolution: 'unresolved',
      citations: attemptCits,
    });
  }

  // 5. Peak surge unverified (> 3.0x)
  if (structured.peakMultiplier !== null && structured.peakMultiplier >= 3.5) {
    const peakFacts = facts.filter(
      (f) =>
        f.category === 'peak' ||
        f.field.toLowerCase().includes('peak') ||
        f.citation.excerpt.toLowerCase().includes('peak')
    );
    const peakCits = peakFacts.length > 0 ? peakFacts.map((f) => f.citation) : [defaultCit];

    issues.push({
      id: 'issue-peak-capacity',
      title: `Unverified ${structured.peakMultiplier}× peak surge capacity requirement`,
      field: 'peakMultiplier',
      severity: 'medium',
      impactArea: 'Peak network capacity & tech SLA',
      summary: `Customer expects up to ${structured.peakMultiplier}× baseline daily volume during peak campaigns without Iberia Ops validation.`,
      impactDetail:
        'Committing unverified 4×–5× peak capacity risks SLA penalties during Black Friday / Q4.',
      competingValues: [
        {
          label: 'Requested peak multiple',
          value: `${structured.peakMultiplier}× baseline`,
          citation: peakCits[0],
        },
        { label: 'Operations validation', value: 'Unverified' },
      ],
      proposedAssumption:
        'Require Iberia Network Operations sign-off before committing peak capacity; exclude binding peak guarantee from customer proposal.',
      unavailableEffects: ['Peak capacity commitment withheld from customer proposal'],
      resolution: 'unresolved',
      citations: peakCits,
    });
  }

  // Sort by severity (high first)
  return issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'high' ? -1 : 1));
}

export function applyUserCorrections(
  baseStructured: StructuredExtractionInput,
  issues: DataIssue[]
): {
  adjusted: StructuredExtractionInput;
  acceptedAssumptions: string[];
  isProvisional: boolean;
  unsupportedQuoteBands: string[];
} {
  const adjusted: StructuredExtractionInput = JSON.parse(JSON.stringify(baseStructured));
  const acceptedAssumptions: string[] = [];
  let isProvisional = Boolean(adjusted.synopsisLabel);
  const unsupportedQuoteBands: string[] = [];

  if (adjusted.synopsisLabel) {
    acceptedAssumptions.push(`Synopsis-based estimate: ${adjusted.synopsisLabel}`);
  }

  for (const issue of issues) {
    if (issue.resolution === 'accepted_provisional') {
      isProvisional = true;
      acceptedAssumptions.push(
        issue.resolutionNote || issue.proposedAssumption
      );
      if (issue.id === 'issue-weight-sum') {
        // Keep provisional normalized shares; mark 10-15 kg as needing confirmation if bands summed != 100%
        // Actually per PRD: "Map the resulting eligible mix to the quote bands in §11.1 and flag any band without a supported allocation"
        // Wait: if 10-15 kg was reported at 8% inside 110%, we can either normalize it provisionally OR withhold 10-15 kg if missing.
        // Let's check: if 10-15 kg is present in weightBands, we map it as provisional! If missing, mark unsupported.
        const has10to15 = adjusted.weightBands.some((b) => b.label.includes('10'));
        if (!has10to15) {
          unsupportedQuoteBands.push('10–15 kg');
        }
      }
    } else if (issue.resolution === 'corrected' && issue.correctedValue) {
      acceptedAssumptions.push(
        `User correction applied for ${issue.field}: ${issue.correctedValue}`
      );
      applyFieldCorrection(adjusted, issue.field, issue.correctedValue);
    } else if (issue.resolution === 'evidence_added' && issue.correctedValue) {
      acceptedAssumptions.push(
        `Supporting evidence recorded for ${issue.field}: ${issue.correctedValue}`
      );
      applyFieldCorrection(adjusted, issue.field, issue.correctedValue);
    }
  }

  return { adjusted, acceptedAssumptions, isProvisional, unsupportedQuoteBands };
}

function applyFieldCorrection(
  structured: StructuredExtractionInput,
  field: string,
  correctedValue: string
) {
  const f = field.toLowerCase();
  if (f.includes('weight')) {
    // Parse comma-separated percentages or label:pct pairs e.g. "0-2:42, 2-5:31, 5-10:19, 10-15:8"
    const pairs = correctedValue.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
    const parsedBands: StructuredExtractionInput['weightBands'] = [];
    for (const p of pairs) {
      const m = p.match(/^(.+?)\s*[:=]\s*(\d+(?:\.\d+)?)\s*%?$/);
      if (m) {
        parsedBands.push({
          label: m[1].trim(),
          sharePct: Number(m[2]),
          citationLocation: 'Data review correction',
          citationFilename: 'User verified input',
          excerpt: correctedValue,
        });
      }
    }
    if (parsedBands.length > 0) {
      structured.weightBands = parsedBands;
    }
  } else if (f.includes('volume') || f.includes('annual')) {
    const num = Number(correctedValue.replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(num) && num > 0) {
      if (num < 100000) {
        structured.dailyDeclaredParcels = num;
        structured.annualParcels = Math.round(num * structured.dailyBasisDays);
      } else {
        structured.annualParcels = num;
        structured.dailyDeclaredParcels = Math.round(num / structured.dailyBasisDays);
      }
    }
  } else if (f.includes('balearic')) {
    const num = Number(correctedValue.replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(num) && num >= 0 && num <= 100) {
      structured.balearicSharePct = num;
    }
  } else if (f.includes('attempt')) {
    const num = Number(correctedValue.replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(num) && num > 0) {
      structured.deliveryAttemptsRequested = num;
    }
  } else if (f.includes('peak')) {
    const num = Number(correctedValue.replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(num) && num > 0) {
      structured.peakMultiplier = num;
      structured.unverifiedClaims = structured.unverifiedClaims.filter(
        (c) => !c.toLowerCase().includes('peak')
      );
    }
  }
}

export async function generateFullAnalysis(params: {
  sessionId: string;
  accountName: string;
  sources: SourceDocument[];
  facts: CitedFact[];
  structured: StructuredExtractionInput;
  issues: DataIssue[];
}): Promise<OpportunityAnalysis> {
  const { adjusted, acceptedAssumptions, isProvisional, unsupportedQuoteBands } =
    applyUserCorrections(params.structured, params.issues);

  const unavailableCalculations: { metric: string; reason: string }[] = [];

  // 1. Volume normalization on a common declared-volume basis
  const basisDays = adjusted.dailyBasisDays || 365;
  let annualDeclared: number | null = adjusted.annualParcels;
  let dailyDeclared: number | null = adjusted.dailyDeclaredParcels;

  if (annualDeclared !== null && annualDeclared > 0 && (dailyDeclared === null || dailyDeclared <= 0)) {
    dailyDeclared = Math.round(annualDeclared / basisDays);
  } else if (dailyDeclared !== null && dailyDeclared > 0 && (annualDeclared === null || annualDeclared <= 0)) {
    annualDeclared = Math.round(dailyDeclared * basisDays);
  }

  const volumeBasisLabel =
    annualDeclared && dailyDeclared
      ? `${annualDeclared.toLocaleString('en-US')} declared parcels/year ÷ ${basisDays} days = ${dailyDeclared.toLocaleString('en-US')}/day`
      : 'Unavailable — declared parcel volume missing';

  if (!dailyDeclared) {
    unavailableCalculations.push({
      metric: 'Daily serviceable volume & pricing scenarios',
      reason: 'Declared annual or daily parcel volume was not provided in uploaded sources.',
    });
  }

  // 2. Weight band mapping & >15 kg exclusion
  const weightBandMapping: WeightBandMappingRow[] = [];
  const rawBands = adjusted.weightBands.filter((b) => typeof b.sharePct === 'number');
  const rawWeightSum = rawBands.reduce((acc, b) => acc + (b.sharePct || 0), 0);
  const weightSumRounded = Math.round(rawWeightSum * 100) / 100;
  const needsNormalization = rawBands.length > 0 && Math.abs(weightSumRounded - 100) > 0.5;

  let over15ShareOfTotalPct = adjusted.overLimitSharePct ?? 0;

  if (rawBands.length === 0) {
    unavailableCalculations.push({
      metric: 'Quote weight-band rates & margin check',
      reason: 'Shipment weight distribution missing across 0–15 kg quote bands.',
    });
  } else {
    let extractedOver15Share = 0;
    rawBands.forEach((b) => {
      const normalizedFromRaw = needsNormalization
        ? Number(new Decimal(b.sharePct || 0).div(rawWeightSum).mul(100).toFixed(2))
        : Number((b.sharePct || 0).toFixed(2));
      const quoteBand = mapSourceBandToQuoteBand(b.label);
      if (quoteBand === '> 15 kg (Excluded)') {
        extractedOver15Share += normalizedFromRaw;
      }
      weightBandMapping.push({
        sourceBandLabel: b.label,
        sourceSharePct: b.sharePct,
        adjustedSharePct: normalizedFromRaw,
        quoteBandLabel: quoteBand,
        dailyVolume: dailyDeclared
          ? Math.round((dailyDeclared * normalizedFromRaw) / 100)
          : null,
        status:
          quoteBand === '> 15 kg (Excluded)'
            ? 'excluded'
            : needsNormalization
            ? 'provisional'
            : 'mapped',
        note:
          quoteBand === '> 15 kg (Excluded)'
            ? 'Exceeds 15 kg network limit — excluded'
            : needsNormalization
            ? `Normalized by ${weightSumRounded}% denominator`
            : 'Direct quote-band mapping',
        citation: {
          sourceId: findSourceId(params.sources, b.citationFilename),
          filename: b.citationFilename || params.sources[0]?.filename || 'Source',
          location: b.citationLocation || 'RFQ §5.4',
          excerpt: b.excerpt,
        },
      });
    });

    if (extractedOver15Share > 0) {
      over15ShareOfTotalPct = extractedOver15Share;
    }

    // Re-express eligible weight shares over 100% of <=15 kg parcels for cost blending
    const eligibleWeightSum = weightBandMapping
      .filter((m) => m.status !== 'excluded' && m.adjustedSharePct !== null)
      .reduce((acc, m) => acc + (m.adjustedSharePct || 0), 0);

    if (eligibleWeightSum > 0 && eligibleWeightSum < 99.9) {
      weightBandMapping.forEach((m) => {
        if (m.status !== 'excluded' && m.adjustedSharePct !== null) {
          m.adjustedSharePct = Number(
            new Decimal(m.adjustedSharePct).div(eligibleWeightSum).mul(100).toFixed(2)
          );
        }
      });
    }
  }

  // Check if any of the 4 standard quote bands are missing from mapping
  const standardQuoteBands = ['0–2 kg', '2–5 kg', '5–10 kg', '10–15 kg'];
  for (const sb of standardQuoteBands) {
    if (
      rawBands.length > 0 &&
      !weightBandMapping.some((m) => m.quoteBandLabel === sb && m.status !== 'excluded')
    ) {
      unsupportedQuoteBands.push(sb);
    }
  }

  // 3. Separate declared vs serviceable volumes (handling overlapping exclusions carefully)
  const ptShare = adjusted.portugalSharePct ?? 0;
  const otherGeoExcl = adjusted.otherExcludedGeoSharePct ?? 0;
  const nonB2cShare = adjusted.b2bOrPudoOrReturnsSharePct ?? 0;

  // Geo eligibility = 100 - Portugal - Other excluded geo
  const geoEligibleFrac = Math.max(0, 100 - ptShare - otherGeoExcl) / 100;
  // Channel eligibility = 100 - B2B/PUDO/Returns
  const channelEligibleFrac = Math.max(0, 100 - nonB2cShare) / 100;
  // Weight/dimension eligibility = 100 - (>15 kg / oversize)
  const weightEligibleFrac = Math.max(0, 100 - over15ShareOfTotalPct) / 100;

  // Multiplicative independence avoids double-counting overlapping exclusions (e.g., >15 kg parcels in Portugal)
  const combinedEligibleFrac = geoEligibleFrac * channelEligibleFrac * weightEligibleFrac;
  const serviceableSharePct = Number((combinedEligibleFrac * 100).toFixed(1));

  const dailyServiceableParcels = dailyDeclared
    ? Math.round(dailyDeclared * combinedEligibleFrac)
    : null;
  const dailyExcludedParcels =
    dailyDeclared && dailyServiceableParcels !== null
      ? dailyDeclared - dailyServiceableParcels
      : null;

  const balearicDeclaredPct = adjusted.balearicSharePct ?? 7;
  const mainlandDeclaredPct =
    adjusted.mainlandSpainSharePct ?? Math.max(0, 100 - ptShare - otherGeoExcl - balearicDeclaredPct);
  const eligibleGeoTotal = mainlandDeclaredPct + balearicDeclaredPct;
  const balearicShareWithinServiceablePct =
    eligibleGeoTotal > 0 ? Number(((balearicDeclaredPct / eligibleGeoTotal) * 100).toFixed(1)) : 8;

  const exclusionBreakdown: OpportunityAnalysis['volumeSummary']['exclusionBreakdown'] = [];
  if (ptShare + otherGeoExcl > 0) {
    exclusionBreakdown.push({
      reason: 'Excluded geographies (Portugal / Islands outside Balearics)',
      dailyParcels: dailyDeclared ? Math.round((dailyDeclared * (ptShare + otherGeoExcl)) / 100) : null,
      sharePct: Number((ptShare + otherGeoExcl).toFixed(1)),
    });
  }
  if (nonB2cShare > 0) {
    exclusionBreakdown.push({
      reason: 'Non-B2C home delivery (PUDO, B2B, client returns)',
      dailyParcels: dailyDeclared ? Math.round((dailyDeclared * nonB2cShare) / 100) : null,
      sharePct: Number(nonB2cShare.toFixed(1)),
    });
  }
  if (over15ShareOfTotalPct > 0) {
    exclusionBreakdown.push({
      reason: 'Out-of-limit parcels (>15 kg or >80×80×60 cm)',
      dailyParcels: dailyDeclared ? Math.round((dailyDeclared * over15ShareOfTotalPct) / 100) : null,
      sharePct: Number(over15ShareOfTotalPct.toFixed(1)),
    });
  }

  const peakMultiplier = adjusted.peakMultiplier;
  const peakDailyParcels =
    dailyServiceableParcels !== null && peakMultiplier !== null
      ? Math.round(dailyServiceableParcels * peakMultiplier)
      : null;

  // 4. Service-fit matrix
  const defaultCit: CitationRef = params.facts[0]?.citation ?? {
    sourceId: params.sources[0]?.id || 'src-1',
    filename: params.sources[0]?.filename || 'Uploaded document',
    location: 'Document',
    excerpt: '',
  };

  const findFactCit = (keywords: string[]): CitationRef[] => {
    const matches = params.facts.filter((f) =>
      keywords.some(
        (kw) =>
          f.field.toLowerCase().includes(kw) ||
          f.label.toLowerCase().includes(kw) ||
          f.citation.location.toLowerCase().includes(kw) ||
          f.citation.excerpt.toLowerCase().includes(kw)
      )
    );
    return matches.length > 0 ? matches.slice(0, 2).map((m) => m.citation) : [defaultCit];
  };

  const serviceFitRows: ServiceFitRow[] = [
    {
      id: 'sf-geo',
      requirement: 'Spain & Balearics B2C coverage',
      requestedSpec: `Mainland ES (${mainlandDeclaredPct}%) + Balearics (${balearicDeclaredPct}%)`,
      amazonCapability: 'Supported · 1.35× Balearic delivery cost multiplier',
      status: 'supported',
      impactOnQuote: 'Included in serviceable volume and blended unit cost',
      citations: findFactCit(['mainland', 'balearic', 'geo', '§2.1']),
    },
    {
      id: 'sf-transit',
      requirement: '1–2 day transit & weekend delivery',
      requestedSpec: '1–2 day B2C transit including Sat/Sun home delivery',
      amazonCapability: 'Supported · Weekend delivery included at €0 surcharge',
      status: 'supported',
      impactOnQuote: 'Key differentiator vs. legacy carriers',
      citations: findFactCit(['transit', 'weekend', '§4.2']),
    },
    {
      id: 'sf-verify',
      requirement: 'Recipient verification (SOD & OTP)',
      requestedSpec: `SOD ${adjusted.sodSharePct}% · OTP ${adjusted.otpSharePct}%`,
      amazonCapability: 'Supported · +€0.10 SOD / +€0.35 OTP cost add-ons',
      status: 'supported',
      impactOnQuote: 'Weighted add-on included in workbook cost basis',
      citations: findFactCit(['sod', 'otp', 'signature', '§7.2']),
    },
    {
      id: 'sf-attempts',
      requirement: 'Delivery attempts policy',
      requestedSpec:
        adjusted.deliveryAttemptsRequested !== null
          ? `${adjusted.deliveryAttemptsRequested} mandatory home attempts`
          : 'Standard home delivery attempts',
      amazonCapability: 'Standard 2 home delivery attempts (3rd attempt unsupported)',
      status:
        adjusted.deliveryAttemptsRequested !== null && adjusted.deliveryAttemptsRequested > 2
          ? 'conditional'
          : 'supported',
      impactOnQuote:
        adjusted.deliveryAttemptsRequested !== null && adjusted.deliveryAttemptsRequested > 2
          ? 'Requires buyer waiver or OTP mitigation; blocks unconditional pursuit'
          : 'Aligned with standard SLA',
      citations: findFactCit(['attempt', '§4.2', '§7.2']),
    },
    {
      id: 'sf-peak',
      requirement: 'Peak surge & technology SLA',
      requestedSpec:
        peakMultiplier !== null
          ? `${peakMultiplier}× peak surge + EDI/API tracking`
          : 'Standard seasonal peak + tracking',
      amazonCapability:
        peakMultiplier !== null && peakMultiplier >= 3.5
          ? 'Unverified capacity above 3× baseline; EDI/API supported pending integration test'
          : 'Supported within standard Iberia capacity envelope',
      status:
        peakMultiplier !== null && peakMultiplier >= 3.5 ? 'unverified' : 'supported',
      impactOnQuote:
        peakMultiplier !== null && peakMultiplier >= 3.5
          ? 'Ops validation required; excluded from proposal guarantee'
          : 'Included in implementation plan',
      citations: findFactCit(['peak', 'edi', 'api', '§8.1', '§8.2']),
    },
    {
      id: 'sf-excl',
      requirement: 'Portugal, PUDO, returns & >15 kg',
      requestedSpec: `Portugal ${ptShare}%, PUDO/B2B/Returns ${nonB2cShare}%, >15 kg ${over15ShareOfTotalPct.toFixed(1)}%`,
      amazonCapability: 'Excluded from Amazon Shipping Iberia scope',
      status:
        ptShare + nonB2cShare + over15ShareOfTotalPct > 0 ? 'unsupported' : 'supported',
      impactOnQuote:
        ptShare + nonB2cShare + over15ShareOfTotalPct > 0
          ? 'Carved out of serviceable volume before pricing'
          : 'No excluded flows present',
      citations: findFactCit(['portugal', 'pudo', 'return', '15 kg', '§2.1', '§5.4']),
    },
  ];

  // 5. Run Decimal.js pricing scenarios
  const pricingResult = computePricingScenarios({
    dailyServiceableParcels,
    balearicShareWithinServiceablePct,
    sodSharePct: adjusted.sodSharePct,
    otpSharePct: adjusted.otpSharePct,
    targetRateCeilingEur: adjusted.targetRateCeilingEur,
    weightBandMapping,
    hasProvisionalMix: isProvisional || needsNormalization,
    unsupportedQuoteBands,
  });

  // 6. Verdict logic (enforcing <9% automatic no-go and <13% VP approval rules)
  const hasAttemptsGap =
    adjusted.deliveryAttemptsRequested !== null && adjusted.deliveryAttemptsRequested > 2;
  const hasUnverifiedPeak = peakMultiplier !== null && peakMultiplier >= 3.5;
  const balancedScenario = pricingResult.scenarios.find((s) => s.id === 'balanced');
  const conservativeScenario = pricingResult.scenarios.find((s) => s.id === 'conservative');
  const anyFeasibleScenario = pricingResult.scenarios.some((s) => s.feasible);

  let verdict: VerdictType = 'Pursue';
  if (
    pricingResult.autoNoGoTriggered ||
    !anyFeasibleScenario && dailyServiceableParcels !== null && weightBandMapping.length > 0 ||
    serviceableSharePct < 35
  ) {
    verdict = 'Pass';
  } else if (
    isProvisional ||
    hasAttemptsGap ||
    hasUnverifiedPeak ||
    pricingResult.vpApprovalRequired ||
    !dailyServiceableParcels ||
    weightBandMapping.length === 0
  ) {
    verdict = 'Pursue with conditions';
  }

  // 7. Opportunity Attractiveness Score (0-100, neutral scale) & Historical Comparables + Win Probability
  let attractivenessScore: number | null = null;
  if (dailyServiceableParcels !== null) {
    let score = 50;
    if (dailyServiceableParcels >= 5000) score += 16;
    else if (dailyServiceableParcels >= 2000) score += 10;
    else score += 4;

    if (serviceableSharePct >= 85) score += 14;
    else if (serviceableSharePct >= 70) score += 8;
    else score -= 6;

    if (balancedScenario?.feasible && (balancedScenario.postRoundingMarginPct || 0) >= 17) score += 12;
    else if (balancedScenario?.feasible) score += 6;
    else score -= 18;

    if (hasAttemptsGap) score -= 8;
    if (hasUnverifiedPeak) score -= 5;
    attractivenessScore = Math.max(12, Math.min(96, Math.round(score)));
  }

  // Historical similarity matching using ONLY evaluation-time features (no Lost Reason / Final Margin %)
  const comparables: ComparableDeal[] = HISTORICAL_OPPORTUNITIES.map((h) => {
    const volRatio = dailyDeclared
      ? Math.min(annualDeclared! / h.annualParcels, h.annualParcels / annualDeclared!)
      : 0.5;
    const fitDiff = Math.abs(serviceableSharePct - h.serviceFitPct);
    const attemptMatch =
      (adjusted.deliveryAttemptsRequested ?? 2) === h.attemptsRequested ? 15 : 0;
    const similarity = Math.max(
      35,
      Math.min(97, Math.round(50 + volRatio * 25 + attemptMatch - fitDiff * 0.6))
    );
    return {
      oppId: h.oppId,
      sector: h.sector,
      corridor: h.corridor,
      annualParcels: h.annualParcels,
      serviceFitSummary: `${h.serviceFitPct}% fit · ${h.attemptsRequested} attempts · ${h.peakMultiplier}× peak`,
      outcome: h.outcome,
      similarityScore: similarity,
      drivers: h.drivers,
    };
  })
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, 4);

  let winProbability: number | null = null;
  const winProbabilityDrivers: OpportunityAnalysis['winProbabilityDrivers'] = [];

  if (dailyServiceableParcels === null || weightBandMapping.length === 0) {
    unavailableCalculations.push({
      metric: 'Estimated win probability',
      reason: 'Insufficient volume and weight-band evidence for historical comparable scoring.',
    });
    winProbabilityDrivers.push({
      factor: 'Evidence completeness',
      effect: 'negative',
      detail: 'Missing declared volume or weight distribution blocks quantitative win scoring.',
    });
  } else {
    const wonComps = comparables.filter((c) => c.outcome === 'Won').length;
    let prob = 52 + (wonComps - 2) * 8;
    if (serviceableSharePct >= 80) {
      prob += 10;
      winProbabilityDrivers.push({
        factor: 'Service fit alignment',
        effect: 'positive',
        detail: `${serviceableSharePct}% declared volume fits Mainland ES & Balearics B2C scope.`,
      });
    } else {
      prob -= 6;
      winProbabilityDrivers.push({
        factor: 'Out-of-scope carve-outs',
        effect: 'negative',
        detail: `${(100 - serviceableSharePct).toFixed(1)}% excluded flows require split-carrier award.`,
      });
    }
    if (hasAttemptsGap) {
      prob -= 12;
      winProbabilityDrivers.push({
        factor: '3-attempt SLA requirement',
        effect: 'negative',
        detail: 'Historical deals with unresolved 3-attempt mandates lost at higher rate (HIST-ES-118).',
      });
    } else {
      prob += 6;
      winProbabilityDrivers.push({
        factor: '2-attempt + weekend alignment',
        effect: 'positive',
        detail: 'Standard 2-attempt SLA with €0 weekend delivery matches winning Iberia benchmarks.',
      });
    }
    if (isProvisional) {
      prob -= 5;
      winProbabilityDrivers.push({
        factor: 'Provisional input evidence',
        effect: 'negative',
        detail: 'Unresolved data-review assumptions reduce forecast confidence until confirmed.',
      });
    }
    if (pricingResult.autoNoGoTriggered) {
      prob = Math.min(prob, 22);
    }
    winProbability = Math.max(10, Math.min(88, Math.round(prob)));
  }

  // 8. Risks, Positioning, and Follow-ups
  const risks: OpportunityRisk[] = [];
  if (needsNormalization || isProvisional) {
    risks.push({
      id: 'risk-mix',
      category: 'Financial',
      severity: 'High',
      title: 'Provisional shipment weight mix & margin sensitivity',
      detail: needsNormalization
        ? `Source weight bands summed to ${weightSumRounded}%; proportional normalization applied.`
        : 'Analysis relies on provisional assumptions accepted during data review.',
      mitigation: 'Obtain confirmed 100% weight-band distribution before issuing binding rates.',
      citations: findFactCit(['weight', '§5.4']),
    });
  }
  if (hasAttemptsGap) {
    risks.push({
      id: 'risk-attempts',
      category: 'Commercial',
      severity: 'High',
      title: 'Mandatory 3 home delivery attempts vs. 2-attempt SLA',
      detail: `Customer requests ${adjusted.deliveryAttemptsRequested} physical attempts; Amazon Shipping Iberia executes 2 attempts.`,
      mitigation:
        'Position OTP verification (+€0.35) + weekend delivery to raise first/second-attempt success and confirm waiver.',
      citations: findFactCit(['attempt', '§4.2', '§7.2']),
    });
  }
  if (hasUnverifiedPeak) {
    risks.push({
      id: 'risk-peak',
      category: 'Operational',
      severity: 'Medium',
      title: `Unverified ${peakMultiplier}× seasonal peak capacity`,
      detail: `Peak surge (${peakDailyParcels?.toLocaleString('en-US') ?? 'N/A'} parcels/day) lacks Iberia Network Operations sign-off.`,
      mitigation: 'Escalate peak profile to Iberia Ops for 48-hour capacity validation.',
      citations: findFactCit(['peak', '§8.1', '§8.2']),
    });
  }
  if (pricingResult.vpApprovalRequired) {
    risks.push({
      id: 'risk-margin',
      category: 'Financial',
      severity: 'High',
      title: 'Scenario margin below 13% standard floor',
      detail: 'At least one pricing scenario falls below the 13% contribution margin floor after two-decimal EUR rounding.',
      mitigation: 'Select Balanced or Conservative scenario, or obtain VP Pricing approval.',
      citations: [defaultCit],
    });
  }

  const positioningAndNegotiation = [
    {
      theme: 'Weekend residential delivery at €0 surcharge',
      guidance: 'Anchor total-cost comparison on Saturday & Sunday delivery included at zero premium.',
      proofPoint: 'Increases first-attempt residential contact rates for B2C electronics & retail.',
    },
    {
      theme: 'OTP verification as alternative to 3rd attempt',
      guidance: 'Offer OTP (+€0.35/parcel) and SMS pre-alerts to resolve delivery security without a 3rd van attempt.',
      proofPoint: 'Comparable deal HIST-ES-104 won by pairing 2-attempt SLA with OTP on high-value SKUs.',
    },
    {
      theme: 'Spain-only split award framing',
      guidance: 'Propose clean B2C Mainland Spain + Balearics award while excluding Portugal, PUDO, and >15 kg parcels.',
      proofPoint: 'Proven split-award structure (HIST-IB-129) preserves network margin and SLA speed.',
    },
  ];

  const followUps: FollowUpAction[] = [];
  let p = 1;
  if (needsNormalization) {
    followUps.push({
      priority: p++,
      owner: 'Enterprise BD + Buyer',
      action: `Confirm corrected 100% shipment weight distribution (replacing ${weightSumRounded}% sum) across §11.1 quote bands.`,
      deadline: 'Before binding quote',
      reason: 'Removes provisional tag from serviceable volume and scenario margins.',
      citations: findFactCit(['weight', '§5.4', '§11.1']),
    });
  }
  if (hasAttemptsGap) {
    followUps.push({
      priority: p++,
      owner: 'Enterprise BD',
      action: 'Confirm in writing whether customer accepts 2 standard home attempts paired with OTP verification.',
      deadline: 'Next discovery call',
      reason: 'Mandatory 3rd attempt is outside Iberia B2C operating model.',
      citations: findFactCit(['attempt', '§4.2', '§7.2']),
    });
  }
  if (hasUnverifiedPeak) {
    followUps.push({
      priority: p++,
      owner: 'Iberia Network Operations',
      action: `Validate ${peakMultiplier}× Black Friday peak capacity (${peakDailyParcels?.toLocaleString('en-US') ?? 'TBC'}/day) and EDI webhook cutover.`,
      deadline: 'Within 48 hours',
      reason: 'Prevents unbacked peak SLA commitments in final contract.',
      citations: findFactCit(['peak', '§8.1', '§8.2']),
    });
  }
  followUps.push({
    priority: p++,
    owner: 'Solutions Engineering',
    action: 'Validate label API/EDI integration timeline and Balearics island linehaul injection cutoff.',
    deadline: 'Pre-proposal review',
    reason: 'Confirms Q2/2027 onboarding readiness.',
    citations: [defaultCit],
  });

  // 9. Call Gemini for grounded Verdict Rationale + Customer Proposal Draft
  const hasFeasibleRates = pricingResult.scenarios.some((s) => s.feasible);
  const serviceFitSummary = serviceFitRows
    .map((r) => `${r.requirement}: ${r.status} (${r.amazonCapability})`)
    .join('; ');
  const exclusionsSummary =
    exclusionBreakdown.length > 0
      ? exclusionBreakdown.map((e) => `${e.reason} (${e.sharePct}%)`).join('; ')
      : 'None';

  const drafted = await draftProposalAndRationaleWithGemini({
    accountName: params.accountName,
    verdict,
    dailyServiceableParcels,
    dailyDeclaredParcels: dailyDeclared,
    volumeBasisLabel,
    isProvisional,
    acceptedAssumptions,
    serviceFitSummary,
    exclusionsSummary,
    hasFeasibleRates,
  });

  const sourceRegister = params.sources.map((s) => ({
    sourceId: s.id,
    filename: s.filename,
    status: s.status,
    locationCount: s.locationCount,
    citedFactsCount: params.facts.filter((f) => f.citation.sourceId === s.id).length,
  }));

  return {
    id: `analysis-${Date.now()}`,
    generatedAt: new Date().toISOString(),
    isProvisional,
    synopsisBasisLabel: adjusted.synopsisLabel,
    acceptedAssumptions,
    unavailableCalculations,
    verdict,
    verdictRationale: drafted.verdictRationale,
    autoNoGoTriggered: pricingResult.autoNoGoTriggered,
    vpApprovalRequired: pricingResult.vpApprovalRequired,
    attractivenessScore,
    attractivenessScaleLabel: '0–100 composite commercial & operational fit index',
    winProbability,
    winProbabilityDrivers,
    volumeSummary: {
      annualDeclaredParcels: annualDeclared,
      dailyBasisDays: basisDays,
      dailyDeclaredParcels: dailyDeclared,
      dailyServiceableParcels,
      dailyExcludedParcels,
      serviceableSharePct,
      peakDailyParcels,
      peakMultiplier,
      volumeBasisLabel,
      exclusionBreakdown,
      overlappingExclusionsNote:
        'Serviceable share applies geographic, channel, and ≤15 kg eligibility multiplicatively so overlapping exclusions (e.g. >15 kg parcels destined for Portugal) are not double-counted.',
    },
    serviceFitRows,
    weightBandMapping,
    pricingScenarios: pricingResult.scenarios,
    costBasis: {
      fxRateUsdPerEur: PRICING_WORKBOOK_CONSTANTS.fxUsdPerEur,
      balearicMultiplier: PRICING_WORKBOOK_CONSTANTS.balearicMultiplier,
      sodCostEur: PRICING_WORKBOOK_CONSTANTS.sodCostEur,
      otpCostEur: PRICING_WORKBOOK_CONSTANTS.otpCostEur,
      balearicSharePct: balearicShareWithinServiceablePct,
      sodSharePct: adjusted.sodSharePct,
      otpSharePct: adjusted.otpSharePct,
      roundingCheckNote: pricingResult.roundingCheckNote,
      costComponents: pricingResult.costComponents,
    },
    risks,
    positioningAndNegotiation,
    followUps,
    comparables,
    proposalDraft: drafted.proposalDraft,
    sourceRegister,
    versions: REFERENCE_VERSIONS,
  };
}

function mapSourceBandToQuoteBand(label: string): string {
  const lower = label.toLowerCase().replace(/\s+/g, '');
  if (lower.includes('>15') || lower.includes('15+') || lower.includes('over15')) {
    return '> 15 kg (Excluded)';
  }
  const nums = label.match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
  const maxVal = nums.length > 0 ? Math.max(...nums) : 0;
  if (maxVal > 15) return '> 15 kg (Excluded)';
  if (maxVal <= 2) return '0–2 kg';
  if (maxVal <= 5) return '2–5 kg';
  if (maxVal <= 10) return '5–10 kg';
  return '10–15 kg';
}

function findSourceId(sources: SourceDocument[], filename: string): string {
  const match = sources.find(
    (s) => s.filename.toLowerCase() === (filename || '').toLowerCase()
  );
  return match?.id || sources[0]?.id || 'src-1';
}
