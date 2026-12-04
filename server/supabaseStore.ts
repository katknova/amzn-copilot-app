import crypto from 'crypto';
import {
  OpportunityAnalysis,
  OpportunitySession,
} from '../src/types/copilot.js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export interface SupabaseTableCheck {
  table: string;
  status: 'ready' | 'missing_table' | 'rls_protected' | 'error';
  httpStatus: number;
  detail?: string;
}

export interface SupabaseCompatibilityReport {
  configured: boolean;
  authReachable: boolean;
  emailProviderEnabled: boolean;
  signupDisabled: boolean;
  emailAutoConfirm: boolean;
  schemaReady: boolean;
  rlsEnforced: boolean;
  authenticatedCheck: boolean;
  tables: SupabaseTableCheck[];
}

const SCHEMA_TABLES = [
  'profiles',
  'reference_versions',
  'historical_opportunities',
  'opportunities',
  'opportunity_sources',
  'cited_facts',
  'data_issues',
  'opportunity_analyses',
  'pricing_scenarios',
] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getValidatedSupabaseConfig(): SupabaseConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!rawUrl || !anonKey) return null;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host === '169.254.169.254'
    ) {
      return null;
    }
    return { url: parsed.origin, anonKey };
  } catch {
    return null;
  }
}

export function toDeterministicUuid(namespace: string, rawId: string): string {
  if (UUID_REGEX.test(rawId)) return rawId.toLowerCase();
  const hash = crypto
    .createHash('sha256')
    .update(`${namespace}:${rawId}`)
    .digest('hex');
  // Format 32 hex chars as valid UUID v4 variant
  const p1 = hash.slice(0, 8);
  const p2 = hash.slice(8, 12);
  const p3 = `4${hash.slice(13, 16)}`;
  const variantNibble = ['8', '9', 'a', 'b'][parseInt(hash[16], 16) % 4];
  const p4 = `${variantNibble}${hash.slice(17, 20)}`;
  const p5 = hash.slice(20, 32);
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

async function sbRestFetch(
  sb: SupabaseConfig,
  accessToken: string,
  pathWithQuery: string,
  init: RequestInit = {}
): Promise<globalThis.Response> {
  const headers = new Headers(init.headers || {});
  headers.set('apikey', sb.anonKey);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`${sb.url}/rest/v1/${pathWithQuery}`, {
    ...init,
    headers,
  });
}

export async function checkSupabaseCompatibility(
  sb: SupabaseConfig | null,
  accessToken?: string
): Promise<SupabaseCompatibilityReport> {
  if (!sb) {
    return {
      configured: false,
      authReachable: false,
      emailProviderEnabled: false,
      signupDisabled: false,
      emailAutoConfirm: false,
      schemaReady: false,
      rlsEnforced: false,
      authenticatedCheck: false,
      tables: [],
    };
  }

  let authReachable = false;
  let emailProviderEnabled = false;
  let signupDisabled = false;
  let emailAutoConfirm = false;

  try {
    const authRes = await fetch(`${sb.url}/auth/v1/settings`, {
      headers: { apikey: sb.anonKey },
    });
    if (authRes.ok) {
      authReachable = true;
      const settings = (await authRes.json().catch(() => ({}))) as any;
      emailProviderEnabled = Boolean(settings?.external?.email);
      signupDisabled = Boolean(settings?.disable_signup);
      emailAutoConfirm = Boolean(settings?.mailer_autoconfirm);
    }
  } catch {
    authReachable = false;
  }

  const bearer = accessToken || sb.anonKey;
  const tables: SupabaseTableCheck[] = await Promise.all(
    SCHEMA_TABLES.map(async (table) => {
      try {
        const res = await sbRestFetch(sb, bearer, `${table}?select=*&limit=0`);
        if (res.ok) {
          return { table, status: 'ready', httpStatus: res.status };
        }
        const body = (await res.json().catch(() => ({}))) as any;
        const code = String(body?.code || '');
        const msg = String(body?.message || '');
        if (
          res.status === 404 ||
          code === 'PGRST205' ||
          code === '42P01' ||
          msg.includes('schema cache') ||
          msg.includes('does not exist')
        ) {
          return {
            table,
            status: 'missing_table',
            httpStatus: res.status,
            detail: 'Table not created yet (run supabase/schema.sql)',
          };
        }
        if (res.status === 401 || res.status === 403) {
          return {
            table,
            status: 'rls_protected',
            httpStatus: res.status,
            detail: 'RLS enabled (requires authenticated user token)',
          };
        }
        return {
          table,
          status: 'error',
          httpStatus: res.status,
          detail: code || msg || 'Unexpected REST error',
        };
      } catch {
        return {
          table,
          status: 'error',
          httpStatus: 0,
          detail: 'Network error reaching Supabase REST API',
        };
      }
    })
  );

  const schemaReady = tables.every(
    (t) => t.status === 'ready' || t.status === 'rls_protected'
  );

  let rlsEnforced = false;
  if (schemaReady) {
    try {
      const probeId = crypto.randomUUID();
      const probeUserId = crypto.randomUUID();
      const probeRes = await sbRestFetch(sb, sb.anonKey, 'opportunities', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          id: probeId,
          user_id: probeUserId,
          account_name: '__rls_probe__',
        }),
      });
      if (probeRes.status === 401 || probeRes.status === 403) {
        rlsEnforced = true;
      } else if (probeRes.ok) {
        rlsEnforced = false;
        await sbRestFetch(sb, sb.anonKey, `opportunities?id=eq.${probeId}`, {
          method: 'DELETE',
        });
      }
    } catch {
      rlsEnforced = false;
    }
  }

  return {
    configured: true,
    authReachable,
    emailProviderEnabled,
    signupDisabled,
    emailAutoConfirm,
    schemaReady,
    rlsEnforced,
    authenticatedCheck: Boolean(accessToken),
    tables,
  };
}

export interface PersistResult {
  persisted: boolean;
  reason?: 'missing_schema' | 'unauthorized' | 'error';
  detail?: string;
}

export async function persistOpportunityToSupabase(
  sb: SupabaseConfig,
  accessToken: string,
  userId: string,
  session: OpportunitySession
): Promise<PersistResult> {
  const oppUuid = toDeterministicUuid('opp', session.id);

  try {
    // 1. Upsert core opportunity row
    const oppRes = await sbRestFetch(
      sb,
      accessToken,
      'opportunities?on_conflict=id',
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          id: oppUuid,
          user_id: userId,
          account_name: session.accountName,
          crm_id: session.crmId,
          stage: session.stage,
          review_status: session.reviewStatus,
          pasted_context: session.pastedContext,
          proposal_scenario: session.proposalConfig.selectedScenarioId,
          proposal_rate_mode: session.proposalConfig.rateMode,
          versions: session.versions,
        }),
      }
    );

    if (!oppRes.ok) {
      const errBody = (await oppRes.json().catch(() => ({}))) as any;
      const code = String(errBody?.code || '');
      if (oppRes.status === 404 || code === 'PGRST205' || code === '42P01') {
        return {
          persisted: false,
          reason: 'missing_schema',
          detail: 'Run supabase/schema.sql in Supabase SQL Editor to enable database persistence.',
        };
      }
      if (oppRes.status === 401 || oppRes.status === 403) {
        return {
          persisted: false,
          reason: 'unauthorized',
          detail: errBody?.message || 'Supabase RLS or auth token rejected write.',
        };
      }
      return {
        persisted: false,
        reason: 'error',
        detail: errBody?.message || `HTTP ${oppRes.status}`,
      };
    }

    // 2. Sync sources
    const sourceRows = session.sources.map((src) => ({
      id: toDeterministicUuid(`source:${oppUuid}`, src.id),
      opportunity_id: oppUuid,
      user_id: userId,
      filename: src.filename,
      mime_type: src.mimeType,
      size_bytes: Math.max(0, Math.round(src.sizeBytes || 0)),
      status: src.status,
      status_message: src.statusMessage,
      location_count: src.locationCount,
      is_pasted: Boolean(src.isPasted),
      sections: src.sections,
    }));

    const sourceIdSet = new Set(sourceRows.map((r) => r.id));

    if (sourceRows.length > 0) {
      await sbRestFetch(sb, accessToken, 'opportunity_sources?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(sourceRows),
      });
      const keepList = sourceRows.map((r) => r.id).join(',');
      await sbRestFetch(
        sb,
        accessToken,
        `opportunity_sources?opportunity_id=eq.${oppUuid}&id=not.in.(${keepList})`,
        { method: 'DELETE' }
      );
    } else {
      await sbRestFetch(
        sb,
        accessToken,
        `opportunity_sources?opportunity_id=eq.${oppUuid}`,
        { method: 'DELETE' }
      );
    }

    // 3. Sync cited facts
    await sbRestFetch(
      sb,
      accessToken,
      `cited_facts?opportunity_id=eq.${oppUuid}`,
      { method: 'DELETE' }
    );
    if (session.extractedFacts.length > 0) {
      const factRows = session.extractedFacts.map((f) => {
        const candidateSourceUuid = toDeterministicUuid(
          `source:${oppUuid}`,
          f.citation.sourceId
        );
        return {
          id: toDeterministicUuid(`fact:${oppUuid}`, f.id),
          opportunity_id: oppUuid,
          source_id: sourceIdSet.has(candidateSourceUuid)
            ? candidateSourceUuid
            : null,
          user_id: userId,
          field: f.field,
          label: f.label,
          value: f.value,
          category: f.category,
          filename: f.citation.filename,
          location: f.citation.location,
          excerpt: f.citation.excerpt || '',
        };
      });
      await sbRestFetch(sb, accessToken, 'cited_facts?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(factRows),
      });
    }

    // 4. Sync data issues
    await sbRestFetch(
      sb,
      accessToken,
      `data_issues?opportunity_id=eq.${oppUuid}`,
      { method: 'DELETE' }
    );
    if (session.dataIssues.length > 0) {
      const issueRows = session.dataIssues.map((iss) => ({
        id: toDeterministicUuid(`issue:${oppUuid}`, iss.id),
        opportunity_id: oppUuid,
        user_id: userId,
        title: iss.title,
        field: iss.field,
        severity: iss.severity,
        impact_area: iss.impactArea,
        summary: iss.summary,
        impact_detail: iss.impactDetail,
        competing_values: iss.competingValues,
        proposed_assumption: iss.proposedAssumption,
        unavailable_effects: iss.unavailableEffects,
        resolution: iss.resolution,
        corrected_value: iss.correctedValue ?? null,
        resolution_note: iss.resolutionNote ?? null,
        citations: iss.citations,
      }));
      await sbRestFetch(sb, accessToken, 'data_issues?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(issueRows),
      });
    }

    // 5. Persist analysis & pricing scenarios when available
    if (session.analysis) {
      const a: OpportunityAnalysis = session.analysis;
      const analysisUuid = toDeterministicUuid(`analysis:${oppUuid}`, a.id);

      const analysisRes = await sbRestFetch(
        sb,
        accessToken,
        'opportunity_analyses?on_conflict=id',
        {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            id: analysisUuid,
            opportunity_id: oppUuid,
            user_id: userId,
            is_provisional: a.isProvisional,
            synopsis_basis_label: a.synopsisBasisLabel ?? null,
            verdict: a.verdict,
            verdict_rationale: a.verdictRationale,
            auto_no_go_triggered: a.autoNoGoTriggered,
            vp_approval_required: a.vpApprovalRequired,
            attractiveness_score: a.attractivenessScore,
            win_probability: a.winProbability,
            win_probability_drivers: a.winProbabilityDrivers,
            volume_summary: a.volumeSummary,
            service_fit_rows: a.serviceFitRows,
            weight_band_mapping: a.weightBandMapping,
            cost_basis: a.costBasis,
            risks: a.risks,
            positioning_negotiation: a.positioningAndNegotiation,
            follow_ups: a.followUps,
            comparables: a.comparables,
            proposal_draft: a.proposalDraft,
            accepted_assumptions: a.acceptedAssumptions,
            unavailable_calculations: a.unavailableCalculations,
            source_register: a.sourceRegister,
            versions: a.versions,
            generated_at: a.generatedAt,
          }),
        }
      );

      if (analysisRes.ok && a.pricingScenarios.length > 0) {
        const scenarioRows = a.pricingScenarios.map((sc) => ({
          analysis_id: analysisUuid,
          opportunity_id: oppUuid,
          user_id: userId,
          scenario_key: sc.id,
          name: sc.name,
          subtitle: sc.subtitle,
          feasible: sc.feasible,
          infeasible_reason: sc.infeasibleReason ?? null,
          vp_approval_required: sc.vpApprovalRequired,
          auto_no_go: sc.autoNoGo,
          post_rounding_margin_pct: sc.postRoundingMarginPct,
          target_margin_pct: sc.targetMarginPct,
          floor_margin_pct: sc.floorMarginPct,
          no_go_threshold_pct: sc.noGoThresholdPct,
          blended_rate_eur: sc.blendedRateEur,
          total_unit_cost_eur: sc.totalUnitCostEur,
          quote_bands: sc.quoteBands,
          rationale: sc.rationale,
          negotiation_guidance: sc.negotiationGuidance,
        }));

        await sbRestFetch(
          sb,
          accessToken,
          'pricing_scenarios?on_conflict=analysis_id,scenario_key',
          {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify(scenarioRows),
          }
        );
      }
    }

    return { persisted: true };
  } catch (err) {
    return {
      persisted: false,
      reason: 'error',
      detail: err instanceof Error ? err.message : 'Supabase persistence failed.',
    };
  }
}

export async function deleteOpportunityFromSupabase(
  sb: SupabaseConfig,
  accessToken: string,
  sessionId: string
): Promise<boolean> {
  try {
    const oppUuid = toDeterministicUuid('opp', sessionId);
    const res = await sbRestFetch(
      sb,
      accessToken,
      `opportunities?id=eq.${oppUuid}`,
      { method: 'DELETE' }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchOwnProfileFromSupabase(
  sb: SupabaseConfig,
  accessToken: string,
  userId: string
): Promise<{ exists: boolean; status: number; profile?: any }> {
  try {
    const res = await sbRestFetch(
      sb,
      accessToken,
      `profiles?id=eq.${encodeURIComponent(userId)}&select=id,email,full_name,role`
    );
    if (!res.ok) {
      return { exists: false, status: res.status };
    }
    const rows = (await res.json().catch(() => [])) as any[];
    return {
      exists: Array.isArray(rows) && rows.length > 0,
      status: res.status,
      profile: rows[0],
    };
  } catch {
    return { exists: false, status: 0 };
  }
}
