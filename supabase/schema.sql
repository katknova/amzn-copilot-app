-- ============================================================================
-- Amazon Shipping — Enterprise Opportunity Copilot
-- Supabase PostgreSQL Schema (Auth Profiles, Opportunities, Sources, Facts,
-- Data Review Issues, Analyses, Pricing Scenarios, Reference Data & RLS)
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3. User Profiles (synced with Supabase Auth sign-up & sign-in)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text,
  role text NOT NULL DEFAULT 'enterprise_bd' CHECK (role IN ('enterprise_bd', 'manager', 'pricing_vp', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically create a profile row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 4. Reference Versions & Evaluation-Time Historical Comparables
CREATE TABLE IF NOT EXISTS public.reference_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capability_rules_version text NOT NULL,
  pricing_workbook_version text NOT NULL,
  historical_dataset_version text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Stores evaluation-time features + Outcome ONLY (excludes Lost Reason & Final Margin %)
CREATE TABLE IF NOT EXISTS public.historical_opportunities (
  opp_id text PRIMARY KEY,
  sector text NOT NULL,
  corridor text NOT NULL,
  annual_parcels integer NOT NULL CHECK (annual_parcels > 0),
  avg_weight_kg numeric(5, 2) NOT NULL,
  service_fit_pct numeric(5, 2) NOT NULL,
  attempts_requested integer NOT NULL,
  peak_multiplier numeric(4, 2) NOT NULL,
  pricing_position text NOT NULL CHECK (pricing_position IN ('aggressive', 'balanced', 'conservative')),
  outcome text NOT NULL CHECK (outcome IN ('Won', 'Lost')),
  drivers text NOT NULL,
  dataset_version text NOT NULL DEFAULT 'Historical_Opportunities.xlsx v2026.1',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Opportunities (core workflow aggregate)
CREATE TABLE IF NOT EXISTS public.opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_name text NOT NULL DEFAULT '',
  crm_id text NOT NULL DEFAULT '',
  stage text NOT NULL DEFAULT 'intake' CHECK (stage IN ('intake', 'review', 'report', 'proposal')),
  review_status text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'paused', 'continued', 'resolved', 'skipped')),
  pasted_context text NOT NULL DEFAULT '',
  proposal_scenario text NOT NULL DEFAULT 'balanced' CHECK (proposal_scenario IN ('aggressive', 'balanced', 'conservative')),
  proposal_rate_mode text NOT NULL DEFAULT 'omit' CHECK (proposal_rate_mode IN ('omit', 'include')),
  versions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_opportunities_user_id ON public.opportunities(user_id);

DROP TRIGGER IF EXISTS trg_opportunities_updated_at ON public.opportunities;
CREATE TRIGGER trg_opportunities_updated_at
  BEFORE UPDATE ON public.opportunities
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Uploaded / Pasted Sources
CREATE TABLE IF NOT EXISTS public.opportunity_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL DEFAULT 0,
  status text NOT NULL CHECK (status IN ('parsed', 'unreadable', 'excluded')),
  status_message text NOT NULL DEFAULT '',
  location_count integer NOT NULL DEFAULT 0,
  is_pasted boolean NOT NULL DEFAULT false,
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_opportunity_sources_opp_id ON public.opportunity_sources(opportunity_id);

-- 7. Extracted Cited Facts
CREATE TABLE IF NOT EXISTS public.cited_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  source_id uuid REFERENCES public.opportunity_sources(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  field text NOT NULL,
  label text NOT NULL,
  value text NOT NULL,
  category text NOT NULL CHECK (category IN ('volume', 'weight_mix', 'geography', 'service', 'sla', 'commercial', 'peak', 'risk')),
  filename text NOT NULL,
  location text NOT NULL,
  excerpt text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cited_facts_opp_id ON public.cited_facts(opportunity_id);

-- 8. Data Review Issues & User Resolutions
CREATE TABLE IF NOT EXISTS public.data_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  field text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('high', 'medium')),
  impact_area text NOT NULL,
  summary text NOT NULL,
  impact_detail text NOT NULL,
  competing_values jsonb NOT NULL DEFAULT '[]'::jsonb,
  proposed_assumption text NOT NULL,
  unavailable_effects jsonb NOT NULL DEFAULT '[]'::jsonb,
  resolution text NOT NULL DEFAULT 'unresolved' CHECK (resolution IN ('unresolved', 'corrected', 'evidence_added', 'accepted_provisional')),
  corrected_value text,
  resolution_note text,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_data_issues_opp_id ON public.data_issues(opportunity_id);

DROP TRIGGER IF EXISTS trg_data_issues_updated_at ON public.data_issues;
CREATE TRIGGER trg_data_issues_updated_at
  BEFORE UPDATE ON public.data_issues
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 9. Versioned Opportunity Analyses
CREATE TABLE IF NOT EXISTS public.opportunity_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_provisional boolean NOT NULL DEFAULT false,
  synopsis_basis_label text,
  verdict text NOT NULL CHECK (verdict IN ('Pursue', 'Pursue with conditions', 'Pass')),
  verdict_rationale text NOT NULL,
  auto_no_go_triggered boolean NOT NULL DEFAULT false,
  vp_approval_required boolean NOT NULL DEFAULT false,
  attractiveness_score numeric(5, 2),
  win_probability numeric(5, 2),
  win_probability_drivers jsonb NOT NULL DEFAULT '[]'::jsonb,
  volume_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  service_fit_rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  weight_band_mapping jsonb NOT NULL DEFAULT '[]'::jsonb,
  cost_basis jsonb NOT NULL DEFAULT '{}'::jsonb,
  risks jsonb NOT NULL DEFAULT '[]'::jsonb,
  positioning_negotiation jsonb NOT NULL DEFAULT '[]'::jsonb,
  follow_ups jsonb NOT NULL DEFAULT '[]'::jsonb,
  comparables jsonb NOT NULL DEFAULT '[]'::jsonb,
  proposal_draft jsonb NOT NULL DEFAULT '{}'::jsonb,
  accepted_assumptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  unavailable_calculations jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_register jsonb NOT NULL DEFAULT '[]'::jsonb,
  versions jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_opportunity_analyses_opp_id ON public.opportunity_analyses(opportunity_id);

-- 10. Pricing Scenarios (Aggressive, Balanced, Conservative per Analysis)
CREATE TABLE IF NOT EXISTS public.pricing_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id uuid NOT NULL REFERENCES public.opportunity_analyses(id) ON DELETE CASCADE,
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scenario_key text NOT NULL CHECK (scenario_key IN ('aggressive', 'balanced', 'conservative')),
  name text NOT NULL,
  subtitle text NOT NULL,
  feasible boolean NOT NULL DEFAULT false,
  infeasible_reason text,
  vp_approval_required boolean NOT NULL DEFAULT false,
  auto_no_go boolean NOT NULL DEFAULT false,
  post_rounding_margin_pct numeric(6, 2),
  target_margin_pct numeric(5, 2) NOT NULL DEFAULT 21.00,
  floor_margin_pct numeric(5, 2) NOT NULL DEFAULT 13.00,
  no_go_threshold_pct numeric(5, 2) NOT NULL DEFAULT 9.00,
  blended_rate_eur numeric(10, 2),
  total_unit_cost_eur numeric(10, 2),
  quote_bands jsonb NOT NULL DEFAULT '[]'::jsonb,
  rationale text NOT NULL,
  negotiation_guidance text NOT NULL,
  UNIQUE (analysis_id, scenario_key)
);

CREATE INDEX IF NOT EXISTS idx_pricing_scenarios_analysis_id ON public.pricing_scenarios(analysis_id);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reference_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historical_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunity_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cited_facts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunity_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_scenarios ENABLE ROW LEVEL SECURITY;

-- Profiles: users can view and update only their own profile
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Reference data: read-only for signed-in users
DROP POLICY IF EXISTS "reference_versions_read_authenticated" ON public.reference_versions;
CREATE POLICY "reference_versions_read_authenticated"
  ON public.reference_versions FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "historical_opportunities_read_authenticated" ON public.historical_opportunities;
CREATE POLICY "historical_opportunities_read_authenticated"
  ON public.historical_opportunities FOR SELECT
  TO authenticated
  USING (true);

-- User-owned opportunity tables: full CRUD scoped strictly to auth.uid() = user_id
DROP POLICY IF EXISTS "opportunities_owner_all" ON public.opportunities;
CREATE POLICY "opportunities_owner_all"
  ON public.opportunities FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "opportunity_sources_owner_all" ON public.opportunity_sources;
CREATE POLICY "opportunity_sources_owner_all"
  ON public.opportunity_sources FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "cited_facts_owner_all" ON public.cited_facts;
CREATE POLICY "cited_facts_owner_all"
  ON public.cited_facts FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "data_issues_owner_all" ON public.data_issues;
CREATE POLICY "data_issues_owner_all"
  ON public.data_issues FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "opportunity_analyses_owner_all" ON public.opportunity_analyses;
CREATE POLICY "opportunity_analyses_owner_all"
  ON public.opportunity_analyses FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "pricing_scenarios_owner_all" ON public.pricing_scenarios;
CREATE POLICY "pricing_scenarios_owner_all"
  ON public.pricing_scenarios FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 11. Initial Reference Versions Seed (idempotent)
INSERT INTO public.reference_versions (
  capability_rules_version,
  pricing_workbook_version,
  historical_dataset_version,
  is_active
)
SELECT
  'Capability_Rules.xlsx v2026.2',
  'Pricing_Workbook.xlsx v2026.3',
  'Historical_Opportunities.xlsx v2026.1',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.reference_versions WHERE is_active = true
);
