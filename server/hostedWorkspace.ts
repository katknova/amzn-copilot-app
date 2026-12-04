import type { StoredSessionRecord } from './workspaceApi.js';

const retentionMs = 6 * 60 * 60 * 1000;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export class WorkspaceError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export class HostedWorkspace {
  constructor(private readonly projectUrl: string, private readonly publicKey: string) {}

  async authenticate(token: string): Promise<{ id: string; email?: string } | null> {
    const response = await fetch(`${this.projectUrl}/auth/v1/user`, {
      headers: { apikey: this.publicKey, Authorization: `Bearer ${token}` },
    });
    if ([400, 401, 403].includes(response.status)) return null;
    if (!response.ok) throw new WorkspaceError(503, 'Sign-in could not be verified. Try again.');
    const user = await response.json();
    return typeof user.id === 'string' && uuid.test(user.id) ? user : null;
  }

  async get(token: string, owner: string, id: string): Promise<StoredSessionRecord | null> {
    if (!uuid.test(id)) return null;
    const params = new URLSearchParams({
      id: `eq.${id}`,
      user_id: `eq.${owner}`,
      updated_at: `gte.${new Date(Date.now() - retentionMs).toISOString()}`,
      select: 'session,structured,revision,updated_at',
    });
    const [row] = await (await this.request(token, params)).json();
    return row ? {
      ownerTokenId: owner,
      session: row.session,
      baseStructured: row.structured,
      revision: row.revision,
      updatedAt: Date.parse(row.updated_at),
    } : null;
  }

  async create(token: string, record: StoredSessionRecord): Promise<void> {
    await this.request(token, new URLSearchParams({
      user_id: `eq.${record.ownerTokenId}`,
      updated_at: `lt.${new Date(Date.now() - retentionMs).toISOString()}`,
    }), { method: 'DELETE' });
    await this.request(token, new URLSearchParams(), {
      method: 'POST',
      body: JSON.stringify({
        id: record.session.id,
        user_id: record.ownerTokenId,
        session: record.session,
      }),
    });
  }

  async save(token: string, record: StoredSessionRecord): Promise<void> {
    await this.change(token, record, {
      method: 'PATCH',
      body: JSON.stringify({
        session: record.session,
        structured: record.baseStructured,
        revision: (record.revision ?? 0) + 1,
        updated_at: new Date().toISOString(),
      }),
    });
  }

  async delete(token: string, record: StoredSessionRecord): Promise<void> {
    await this.change(token, record, { method: 'DELETE' });
  }

  private async change(token: string, record: StoredSessionRecord, init: RequestInit) {
    const params = new URLSearchParams({
      id: `eq.${record.session.id}`,
      user_id: `eq.${record.ownerTokenId}`,
      revision: `eq.${record.revision}`,
      select: 'id',
    });
    const rows = await (await this.request(token, params, {
      ...init,
      headers: { Prefer: 'return=representation' },
    })).json();
    if (rows.length === 0) throw new WorkspaceError(409, 'This opportunity changed during the request. Try again.');
  }

  private async request(token: string, params: URLSearchParams, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set('apikey', this.publicKey);
    headers.set('Authorization', `Bearer ${token}`);
    if (init.body) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${this.projectUrl}/rest/v1/copilot_workspace_sessions?${params}`, { ...init, headers });
    if (response.status === 401) throw new WorkspaceError(401, 'Your session expired. Please sign in again.');
    if (!response.ok) throw new WorkspaceError(503, 'The hosted opportunity workspace could not save or load data. Try again.');
    return response;
  }
}
