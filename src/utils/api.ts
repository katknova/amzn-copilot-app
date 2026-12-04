import { OpportunitySession } from '../types/copilot';

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
}

export async function getAuthStatus(): Promise<{
  provider: 'supabase' | 'workspace';
}> {
  const res = await fetch('/api/auth/status');
  if (!res.ok) throw new ApiError('Unable to check workspace auth status.', res.status);
  return res.json();
}

export async function signUpUser(payload: {
  email: string;
  password: string;
  fullName: string;
}): Promise<{
  token?: string;
  user?: AuthUser;
  requiresEmailConfirmation?: boolean;
  message?: string;
}> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || 'Sign-up failed.', res.status);
  }
  return data;
}

export async function signInUser(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || 'Sign-in failed.', res.status);
  }
  return data;
}

function workspaceFetch(path: string, init: RequestInit) {
  if (import.meta.env.VITE_AUTH_MODE !== 'supabase') return fetch(path, init);

  const headers = new Headers(init.headers);
  headers.set('apikey', import.meta.env.VITE_SUPABASE_PUBLIC_KEY);
  const url = new URL(`/functions/v1/copilot-workspace${path}`, import.meta.env.VITE_SUPABASE_URL);
  return fetch(url, { ...init, headers });
}

export async function fetchSamplePacks(
  token: string
): Promise<{ id: string; label: string; description: string }[]> {
  const res = await workspaceFetch('/api/samples', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Failed to load samples.', res.status);
  return data.samples || [];
}

export async function createOpportunitySession(
  token: string,
  sampleId?: string
): Promise<OpportunitySession> {
  const res = await workspaceFetch('/api/opportunities/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(sampleId ? { sampleId } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Failed to create session.', res.status);
  return data.session;
}

export async function uploadOpportunityFiles(
  token: string,
  sessionId: string,
  files: FileList | File[]
): Promise<OpportunitySession> {
  const form = new FormData();
  Array.from(files).forEach((f) => form.append('files', f));
  const res = await workspaceFetch(`/api/opportunities/${encodeURIComponent(sessionId)}/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'File upload failed.', res.status);
  return data.session;
}

export async function replaceOpportunitySource(
  token: string,
  sessionId: string,
  sourceId: string,
  file: File
): Promise<OpportunitySession> {
  const form = new FormData();
  form.append('file', file);
  const res = await workspaceFetch(
    `/api/opportunities/${encodeURIComponent(sessionId)}/replace-source/${encodeURIComponent(sourceId)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'File replacement failed.', res.status);
  return data.session;
}

export async function removeOpportunitySource(
  token: string,
  sessionId: string,
  sourceId: string
): Promise<OpportunitySession> {
  const res = await workspaceFetch(
    `/api/opportunities/${encodeURIComponent(sessionId)}/sources/${encodeURIComponent(sourceId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Could not remove source.', res.status);
  return data.session;
}

export async function analyzeOpportunity(
  token: string,
  sessionId: string,
  payload: { accountName: string; crmId: string; pastedContext: string }
): Promise<OpportunitySession> {
  const res = await workspaceFetch(`/api/opportunities/${encodeURIComponent(sessionId)}/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Analysis failed.', res.status);
  return data.session;
}

export async function submitReviewDecision(
  token: string,
  sessionId: string,
  payload:
    | { action: 'pause' }
    | { action: 'continue' }
    | {
        action: 'resolve_issue';
        issueId: string;
        resolution: 'corrected' | 'evidence_added';
        correctedValue: string;
        resolutionNote?: string;
      }
): Promise<OpportunitySession> {
  const res = await workspaceFetch(`/api/opportunities/${encodeURIComponent(sessionId)}/review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Could not save review decision.', res.status);
  return data.session;
}

export async function updateProposalConfig(
  token: string,
  sessionId: string,
  payload: { selectedScenarioId?: string; rateMode?: 'omit' | 'include' }
): Promise<OpportunitySession> {
  const res = await workspaceFetch(
    `/api/opportunities/${encodeURIComponent(sessionId)}/proposal-config`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Could not update proposal settings.', res.status);
  return data.session;
}
