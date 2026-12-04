import { ApiError, GoogleGenAI, Type } from '@google/genai';
import type { GenerateContentParameters } from '@google/genai';
import {
  CitedFact,
  ProposalDraft,
  SourceDocument,
  StructuredExtractionInput,
} from '../src/types/copilot.js';

function getGeminiClient(): GoogleGenAI {
  const hostedKey = process.env.COPILOT_WORKSPACE_GEMINI_API_KEY;
  const apiKey = hostedKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to run AI extraction.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(hostedKey ? { timeout: 30_000, retryOptions: { attempts: 1 } } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateContent(params: Omit<GenerateContentParameters, 'model'>) {
  const { models } = getGeminiClient();
  try {
    return await models.generateContent({ ...params, model: 'gemini-4-hydrogen' });
  } catch (error) {
    const retryable = error instanceof ApiError && [408, 429, 502, 503, 504].includes(error.status);
    const timedOut = error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name);
    if (!retryable && !timedOut) throw error;
    return models.generateContent({ ...params, model: 'gemini-3.5-flash' });
  }
}

export interface ConflictDetectionFromAI {
  field: string;
  title: string;
  impactArea: string;
  severity: 'high' | 'medium';
  summary: string;
  competingValues: {
    label: string;
    value: string;
    filename: string;
    location: string;
    excerpt: string;
  }[];
  proposedAssumption: string;
}

export interface GeminiExtractionOutput {
  accountName: string;
  facts: CitedFact[];
  structured: StructuredExtractionInput;
  conflicts: ConflictDetectionFromAI[];
}

export async function extractFactsWithGemini(
  accountNameHint: string,
  sources: SourceDocument[]
): Promise<GeminiExtractionOutput> {
  const parsedSources = sources.filter((s) => s.status === 'parsed' && s.sections.length > 0);
  if (parsedSources.length === 0) {
    throw new Error('At least one parsed source or pasted note is required before analysis.');
  }

  const sourcePayload = parsedSources.map((s) => ({
    sourceId: s.id,
    filename: s.filename,
    sections: s.sections.map((sec) => ({
      location: sec.location,
      text: sec.text.slice(0, 4000),
    })),
  }));

  const systemInstruction = `You are a precision enterprise logistics analyst for Amazon Shipping Iberia (Spain & Portugal B2C parcels).
Extract ONLY facts explicitly present in the provided customer sources. Never invent numbers, dates, or claims.
Every extracted fact MUST reference the exact sourceId, filename, location, and a short verbatim excerpt.
Pay special attention to:
- Annual or daily declared parcel volumes and whether a calendar basis (e.g. 365 days or 260 business days) is stated.
- All weight bands and their reported percentage shares (preserve exact percentages even if they do NOT sum to 100%, e.g., 110%).
- Geographic shares (Mainland Spain, Balearic Islands, Portugal, Canary Islands/Ceuta/Melilla/Other) and non-B2C flows (B2B, PUDO, returns, >15kg or oversize >80x80x60cm).
- Delivery attempts requested (e.g. 2 vs 3 attempts), peak surge multiplier (e.g. 5x), SOD %, OTP %, and any buyer target rate ceiling in EUR.
- Any conflicting values across different sources or sections (report them in conflicts).
- Any unverified mandatory requirements (e.g., 3 delivery attempts when standard is 2, unverified peak surge capacity, unverified tech SLA commitments).`;

  const response = await generateContent({
    contents: `Account hint: ${accountNameHint || 'Unspecified Account'}\n\nSources JSON:\n${JSON.stringify(sourcePayload, null, 2)}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          accountName: { type: Type.STRING },
          facts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                field: { type: Type.STRING },
                label: { type: Type.STRING },
                value: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  description:
                    'One of: volume, weight_mix, geography, service, sla, commercial, peak, risk',
                },
                sourceId: { type: Type.STRING },
                filename: { type: Type.STRING },
                location: { type: Type.STRING },
                excerpt: { type: Type.STRING },
              },
              required: [
                'field',
                'label',
                'value',
                'category',
                'sourceId',
                'filename',
                'location',
                'excerpt',
              ],
            },
          },
          structured: {
            type: Type.OBJECT,
            properties: {
              accountName: { type: Type.STRING },
              annualParcels: { type: Type.NUMBER, nullable: true },
              dailyDeclaredParcels: { type: Type.NUMBER, nullable: true },
              dailyBasisDays: { type: Type.NUMBER },
              mainlandSpainSharePct: { type: Type.NUMBER, nullable: true },
              balearicSharePct: { type: Type.NUMBER, nullable: true },
              portugalSharePct: { type: Type.NUMBER, nullable: true },
              otherExcludedGeoSharePct: { type: Type.NUMBER, nullable: true },
              b2bOrPudoOrReturnsSharePct: { type: Type.NUMBER, nullable: true },
              overLimitSharePct: { type: Type.NUMBER, nullable: true },
              sodSharePct: { type: Type.NUMBER },
              otpSharePct: { type: Type.NUMBER },
              deliveryAttemptsRequested: { type: Type.NUMBER, nullable: true },
              peakMultiplier: { type: Type.NUMBER, nullable: true },
              targetRateCeilingEur: { type: Type.NUMBER, nullable: true },
              weightBands: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    sharePct: { type: Type.NUMBER, nullable: true },
                    citationLocation: { type: Type.STRING },
                    citationFilename: { type: Type.STRING },
                    excerpt: { type: Type.STRING },
                  },
                  required: [
                    'label',
                    'sharePct',
                    'citationLocation',
                    'citationFilename',
                    'excerpt',
                  ],
                },
              },
              unverifiedClaims: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              synopsisLabel: { type: Type.STRING, nullable: true },
            },
            required: [
              'accountName',
              'dailyBasisDays',
              'sodSharePct',
              'otpSharePct',
              'weightBands',
              'unverifiedClaims',
            ],
          },
          conflicts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                field: { type: Type.STRING },
                title: { type: Type.STRING },
                impactArea: { type: Type.STRING },
                severity: { type: Type.STRING },
                summary: { type: Type.STRING },
                competingValues: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.STRING },
                      filename: { type: Type.STRING },
                      location: { type: Type.STRING },
                      excerpt: { type: Type.STRING },
                    },
                    required: ['label', 'value', 'filename', 'location', 'excerpt'],
                  },
                },
                proposedAssumption: { type: Type.STRING },
              },
              required: [
                'field',
                'title',
                'impactArea',
                'severity',
                'summary',
                'competingValues',
                'proposedAssumption',
              ],
            },
          },
        },
        required: ['accountName', 'facts', 'structured', 'conflicts'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty extraction response.');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Gemini extraction returned invalid JSON.');
  }

  const allowedCategories = new Set([
    'volume',
    'weight_mix',
    'geography',
    'service',
    'sla',
    'commercial',
    'peak',
    'risk',
  ]);

  const facts: CitedFact[] = (parsed.facts || []).map((f: any, idx: number) => ({
    id: `fact-${idx + 1}`,
    field: String(f.field || `field_${idx + 1}`),
    label: String(f.label || 'Extracted fact'),
    value: String(f.value || ''),
    category: allowedCategories.has(f.category) ? f.category : 'service',
    citation: {
      sourceId: String(f.sourceId || parsedSources[0].id),
      filename: String(f.filename || parsedSources[0].filename),
      location: String(f.location || 'Document'),
      excerpt: String(f.excerpt || ''),
    },
  }));

  const st = parsed.structured || {};
  const structured: StructuredExtractionInput = {
    accountName: String(st.accountName || parsed.accountName || accountNameHint || 'Customer Opportunity'),
    annualParcels: typeof st.annualParcels === 'number' ? st.annualParcels : null,
    dailyDeclaredParcels: typeof st.dailyDeclaredParcels === 'number' ? st.dailyDeclaredParcels : null,
    dailyBasisDays: typeof st.dailyBasisDays === 'number' && st.dailyBasisDays > 0 ? st.dailyBasisDays : 365,
    mainlandSpainSharePct: typeof st.mainlandSpainSharePct === 'number' ? st.mainlandSpainSharePct : null,
    balearicSharePct: typeof st.balearicSharePct === 'number' ? st.balearicSharePct : null,
    portugalSharePct: typeof st.portugalSharePct === 'number' ? st.portugalSharePct : null,
    otherExcludedGeoSharePct: typeof st.otherExcludedGeoSharePct === 'number' ? st.otherExcludedGeoSharePct : null,
    b2bOrPudoOrReturnsSharePct: typeof st.b2bOrPudoOrReturnsSharePct === 'number' ? st.b2bOrPudoOrReturnsSharePct : null,
    overLimitSharePct: typeof st.overLimitSharePct === 'number' ? st.overLimitSharePct : null,
    sodSharePct: typeof st.sodSharePct === 'number' ? st.sodSharePct : 0,
    otpSharePct: typeof st.otpSharePct === 'number' ? st.otpSharePct : 0,
    deliveryAttemptsRequested: typeof st.deliveryAttemptsRequested === 'number' ? st.deliveryAttemptsRequested : null,
    peakMultiplier: typeof st.peakMultiplier === 'number' ? st.peakMultiplier : null,
    targetRateCeilingEur: typeof st.targetRateCeilingEur === 'number' ? st.targetRateCeilingEur : null,
    weightBands: Array.isArray(st.weightBands) ? st.weightBands : [],
    unverifiedClaims: Array.isArray(st.unverifiedClaims) ? st.unverifiedClaims.map(String) : [],
    synopsisLabel: typeof st.synopsisLabel === 'string' && st.synopsisLabel ? st.synopsisLabel : undefined,
  };

  const conflicts: ConflictDetectionFromAI[] = Array.isArray(parsed.conflicts)
    ? parsed.conflicts
    : [];

  return {
    accountName: structured.accountName,
    facts,
    structured,
    conflicts,
  };
}

export async function draftProposalAndRationaleWithGemini(params: {
  accountName: string;
  verdict: string;
  dailyServiceableParcels: number | null;
  dailyDeclaredParcels: number | null;
  volumeBasisLabel: string;
  isProvisional: boolean;
  acceptedAssumptions: string[];
  serviceFitSummary: string;
  exclusionsSummary: string;
  hasFeasibleRates: boolean;
}): Promise<{
  verdictRationale: string;
  proposalDraft: ProposalDraft;
}> {
  const systemInstruction = `You are drafting commercial text for Amazon Shipping Iberia (Spain & Balearics B2C delivery).
Strictly ground all statements in the provided facts.
CRITICAL RULES FOR THE CUSTOMER PROPOSAL:
- NEVER mention internal opportunity scores, contribution margins, win probabilities, negotiation tactics, or internal approval thresholds.
- Do NOT commit to unverified peak capacity or 3 delivery attempts; state standard 2 delivery attempts and note peak surge requires operational sign-off.
- Keep language clear, concise, professional, and customer-facing.`;

  const response = await generateContent({
    contents: `Draft a crisp verdictRationale (2 sentences max) for the internal report and a complete customer-facing ProposalDraft JSON based on:\n${JSON.stringify(params, null, 2)}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          verdictRationale: { type: Type.STRING },
          proposalDraft: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              valueProposition: { type: Type.STRING },
              verifiedCapabilities: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              proposedScope: { type: Type.STRING },
              exclusionsSummary: { type: Type.STRING },
              pricingApproachOmitted: { type: Type.STRING },
              pricingApproachIncluded: { type: Type.STRING },
              technologySummary: { type: Type.STRING },
              implementationPlan: { type: Type.STRING },
              supportingEvidence: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              differentiators: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'headline',
              'valueProposition',
              'verifiedCapabilities',
              'proposedScope',
              'exclusionsSummary',
              'pricingApproachOmitted',
              'pricingApproachIncluded',
              'technologySummary',
              'implementationPlan',
              'supportingEvidence',
              'differentiators',
            ],
          },
        },
        required: ['verdictRationale', 'proposalDraft'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty drafting response.');
  }
  const parsed = JSON.parse(rawText);
  const pd = parsed.proposalDraft || {};
  const today = new Date().toISOString().slice(0, 10);

  return {
    verdictRationale: String(parsed.verdictRationale || ''),
    proposalDraft: {
      headline: String(pd.headline || `B2C Parcel Delivery Proposal for ${params.accountName}`),
      customerName: params.accountName,
      generatedDate: today,
      valueProposition: String(pd.valueProposition || ''),
      verifiedCapabilities: Array.isArray(pd.verifiedCapabilities) ? pd.verifiedCapabilities.map(String) : [],
      proposedScope: String(pd.proposedScope || ''),
      exclusionsSummary: String(pd.exclusionsSummary || params.exclusionsSummary),
      pricingApproachOmitted: String(pd.pricingApproachOmitted || ''),
      pricingApproachIncluded: String(pd.pricingApproachIncluded || ''),
      technologySummary: String(pd.technologySummary || ''),
      implementationPlan: String(pd.implementationPlan || ''),
      supportingEvidence: Array.isArray(pd.supportingEvidence) ? pd.supportingEvidence.map(String) : [],
      differentiators: Array.isArray(pd.differentiators) ? pd.differentiators.map(String) : [],
      customerGuardrails: [
        'Internal scoring, margin, and win probability excluded',
        'Unverified peak surge capacity not committed',
        'Standard 2 home delivery attempts stated explicitly',
      ],
    },
  };
}
