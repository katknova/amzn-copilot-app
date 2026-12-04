CREATE TABLE public.copilot_workspace_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session jsonb NOT NULL,
  structured jsonb,
  revision integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX copilot_workspace_sessions_owner_updated_at
  ON public.copilot_workspace_sessions (user_id, updated_at);

ALTER TABLE public.copilot_workspace_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.copilot_workspace_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.copilot_workspace_sessions TO authenticated;

CREATE POLICY copilot_workspace_sessions_owner
  ON public.copilot_workspace_sessions FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
