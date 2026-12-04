import crypto from 'crypto';
import { Buffer } from 'node:buffer';
import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import {
  OpportunitySession,
  ScenarioId,
  SourceDocument,
  StructuredExtractionInput,
} from '../src/types/copilot.js';
import { buildDataIssues, generateFullAnalysis } from './analyzer.js';
import {
  isAllowedExtension,
  parsePastedContext,
  parseUploadedFile,
} from './fileParser.js';
import { extractFactsWithGemini } from './geminiExtractor.js';
import { REFERENCE_VERSIONS } from './referenceData.js';
import { SAMPLE_CASE_PACKS } from './samplePacks.js';
import {
  checkSupabaseCompatibility,
  deleteOpportunityFromSupabase,
  fetchOwnProfileFromSupabase,
  getValidatedSupabaseConfig,
  persistOpportunityToSupabase,
} from './supabaseStore.js';
import { WorkspaceError } from './hostedWorkspace.js';
import type { HostedWorkspace } from './hostedWorkspace.js';

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface UserRecord {
  id: string;
  email: string;
  fullName: string;
  salt: string;
  passwordHashHex: string;
  createdAt: number;
}

const userStore = new Map<string, UserRecord>();

export interface StoredSessionRecord {
  ownerTokenId: string;
  session: OpportunitySession;
  baseStructured: StructuredExtractionInput | null;
  updatedAt: number;
  revision?: number;
}

const sessionStore = new Map<string, StoredSessionRecord>();

interface SupabaseSessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

const supabaseTokenStore = new Map<string, SupabaseSessionTokens>();

function startLocalSessionCleanup() {
  setInterval(() => {
    const now = Date.now();
    const cutoff = now - 6 * 60 * 60 * 1000;
    for (const [id, rec] of sessionStore) {
      if (rec.updatedAt < cutoff) sessionStore.delete(id);
    }
    for (const [sid, tok] of supabaseTokenStore) {
      if (tok.expiresAt + 12 * 60 * 60 * 1000 < now) supabaseTokenStore.delete(sid);
    }
  }, 30 * 60 * 1000).unref();
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function signAuthToken(
  userId: string,
  email: string,
  fullName: string,
  sid?: string
): string {
  const payload = JSON.stringify({
    uid: userId,
    email,
    fullName,
    sid: sid || '',
    exp: Date.now() + 12 * 60 * 60 * 1000,
  });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAuthToken(
  token: string
): { uid: string; email: string; fullName: string; sid: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return {
      uid: String(parsed.uid),
      email: String(parsed.email || ''),
      fullName: String(parsed.fullName || ''),
      sid: String(parsed.sid || ''),
    };
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  tokenId?: string;
  userEmail?: string;
  sessionSid?: string;
  supabaseAccessToken?: string;
}

async function resolveSupabaseAccessToken(sid: string): Promise<string | null> {
  if (!sid) return null;
  const rec = supabaseTokenStore.get(sid);
  if (!rec) return null;
  if (rec.expiresAt > Date.now() + 60_000) {
    return rec.accessToken;
  }
  const sb = getValidatedSupabaseConfig();
  if (!sb || !rec.refreshToken) return rec.accessToken;
  try {
    const res = await fetch(`${sb.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: sb.anonKey,
      },
      body: JSON.stringify({ refresh_token: rec.refreshToken }),
    });
    if (!res.ok) return rec.accessToken;
    const data = (await res.json().catch(() => ({}))) as any;
    if (data?.access_token) {
      supabaseTokenStore.set(sid, {
        accessToken: String(data.access_token),
        refreshToken: String(data.refresh_token || rec.refreshToken),
        expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
      });
      return String(data.access_token);
    }
  } catch {
    // Keep existing token if refresh network call fails
  }
  return rec.accessToken;
}

async function syncToSupabaseIfConfigured(
  req: AuthedRequest,
  session: OpportunitySession
): Promise<void> {
  const sb = getValidatedSupabaseConfig();
  if (!sb || !req.tokenId || !req.sessionSid) return;
  const accessToken = await resolveSupabaseAccessToken(req.sessionSid);
  if (!accessToken) return;
  await persistOpportunityToSupabase(sb, accessToken, req.tokenId, session);
}

function requireLocalAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const verified = verifyAuthToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.tokenId = verified.uid;
  req.userEmail = verified.email;
  req.sessionSid = verified.sid;
  next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 10 },
});

function createBlankSession(): OpportunitySession {
  return {
    id: crypto.randomUUID(),
    accountName: '',
    crmId: '',
    stage: 'intake',
    reviewStatus: 'pending',
    sources: [],
    pastedContext: '',
    extractedFacts: [],
    dataIssues: [],
    analysis: null,
    proposalConfig: {
      selectedScenarioId: 'balanced',
      rateMode: 'omit',
    },
    versions: REFERENCE_VERSIONS,
  };
}

function asyncRoute(handler: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };
}

export function createWorkspaceApi(hosted?: HostedWorkspace) {
  const app = express.Router();
  app.use(express.json({ limit: '4mb' }));
  if (!hosted) startLocalSessionCleanup();

  const requireAuth = hosted ? asyncRoute(async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    const user = token ? await hosted.authenticate(token) : null;
    if (!user || !token) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    req.tokenId = user.id;
    req.userEmail = user.email;
    req.supabaseAccessToken = token;
    next();
  }) : requireLocalAuth;

  async function getOwnedSession(req: AuthedRequest) {
    const id = String(req.params.id);
    if (hosted) return hosted.get(req.supabaseAccessToken!, req.tokenId!, id);
    const record = sessionStore.get(id);
    return record?.ownerTokenId === req.tokenId ? record : null;
  }

  async function saveSession(req: AuthedRequest, record: StoredSessionRecord) {
    if (hosted) {
      await hosted.save(req.supabaseAccessToken!, record);
    } else {
      await syncToSupabaseIfConfigured(req, record.session);
    }
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, versions: REFERENCE_VERSIONS });
  });

  if (!hosted) registerLocalAuthRoutes(app);

  // The hosted demo uses the generic synthetic fixture. Challenge-specific packs stay local.
  const samples = hosted ? SAMPLE_CASE_PACKS.filter((sample) => sample.id === 'fragmented') : SAMPLE_CASE_PACKS;

  app.get('/api/samples', requireAuth, (_req, res) => {
    res.json({
      samples: samples.map((s) => ({
        id: s.id,
        label: s.label,
        description: s.description,
      })),
    });
  });

  app.post('/api/opportunities/session', requireAuth, asyncRoute(async (req, res) => {
    const sampleId = typeof req.body?.sampleId === 'string' ? req.body.sampleId : '';
    const session = createBlankSession();

    if (sampleId) {
      const sample = samples.find((s) => s.id === sampleId);
      if (!sample) {
        res.status(404).json({ error: 'Sample case pack not found.' });
        return;
      }
      session.accountName = sample.accountName;
      session.crmId = sample.crmId;
      session.pastedContext = sample.pastedContext;
      session.sources = JSON.parse(JSON.stringify(sample.sources));
    }

    const record = {
      ownerTokenId: req.tokenId!,
      session,
      baseStructured: null,
      updatedAt: Date.now(),
    };
    if (hosted) {
      await hosted.create(req.supabaseAccessToken!, record);
    } else {
      sessionStore.set(session.id, record);
      await saveSession(req, record);
    }

    res.json({ session });
  }));

  app.post(
    '/api/opportunities/:id/upload',
    requireAuth,
    upload.array('files', 10),
    asyncRoute(async (req, res) => {
      const rec = await getOwnedSession(req);
      if (!rec) {
        res.status(404).json({ error: 'Opportunity session not found.' });
        return;
      }

      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No files were attached.' });
        return;
      }

      const addedSources: SourceDocument[] = [];
      for (const file of files) {
        const srcId = crypto.randomUUID();
        const parsed = await parseUploadedFile(
          srcId,
          file.originalname,
          file.mimetype,
          file.buffer
        );
        addedSources.push(parsed);
      }

      rec.session.sources = [...rec.session.sources, ...addedSources];
      rec.updatedAt = Date.now();
      await saveSession(req, rec);
      res.json({ session: rec.session, addedSources });
    })
  );

  app.post(
    '/api/opportunities/:id/replace-source/:sourceId',
    requireAuth,
    upload.single('file'),
    asyncRoute(async (req, res) => {
      const rec = await getOwnedSession(req);
      if (!rec) {
        res.status(404).json({ error: 'Opportunity session not found.' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Replacement file is required.' });
        return;
      }
      if (!isAllowedExtension(file.originalname)) {
        res.status(400).json({
          error: 'Unsupported file type. Upload PDF, DOCX, XLSX, CSV, PPTX, or TXT.',
        });
        return;
      }
      const sourceId = String(req.params.sourceId);
      const parsed = await parseUploadedFile(
        sourceId,
        file.originalname,
        file.mimetype,
        file.buffer
      );
      rec.session.sources = rec.session.sources.map((s) =>
        s.id === sourceId ? parsed : s
      );
      rec.updatedAt = Date.now();
      await saveSession(req, rec);
      res.json({ session: rec.session });
    })
  );

  app.delete(
    '/api/opportunities/:id/sources/:sourceId',
    requireAuth,
    asyncRoute(async (req, res) => {
      const rec = await getOwnedSession(req);
      if (!rec) {
        res.status(404).json({ error: 'Opportunity session not found.' });
        return;
      }
      const sourceId = String(req.params.sourceId);
      rec.session.sources = rec.session.sources.filter((s) => s.id !== sourceId);
      rec.updatedAt = Date.now();
      await saveSession(req, rec);
      res.json({ session: rec.session });
    })
  );

  app.post('/api/opportunities/:id/analyze', requireAuth, asyncRoute(async (req, res) => {
    const rec = await getOwnedSession(req);
    if (!rec) {
      res.status(404).json({ error: 'Opportunity session not found.' });
      return;
    }

    try {
      const accountName =
        typeof req.body?.accountName === 'string'
          ? req.body.accountName.trim()
          : rec.session.accountName;
      const crmId =
        typeof req.body?.crmId === 'string'
          ? req.body.crmId.trim()
          : rec.session.crmId;
      const pastedContext =
        typeof req.body?.pastedContext === 'string'
          ? req.body.pastedContext
          : rec.session.pastedContext;

      rec.session.accountName = accountName;
      rec.session.crmId = crmId;
      rec.session.pastedContext = pastedContext;

      const fileSources = rec.session.sources.filter((s) => !s.isPasted);
      const pastedDoc = parsePastedContext(pastedContext);
      const allSources = pastedDoc ? [...fileSources, pastedDoc] : [...fileSources];

      const usableSources = allSources.filter((s) => s.status === 'parsed');
      if (usableSources.length === 0) {
        res.status(400).json({
          error:
            'At least one readable file or pasted discovery note is required before running analysis.',
        });
        return;
      }

      // Exclude unreadable files from analysis payload while retaining their status in source list
      rec.session.sources = allSources.map((s) =>
        s.status === 'unreadable' ? { ...s, status: 'excluded' } : s
      );

      const extracted = await extractFactsWithGemini(accountName, usableSources);
      rec.session.accountName = accountName || extracted.accountName;
      rec.session.extractedFacts = extracted.facts;
      rec.baseStructured = extracted.structured;

      const issues = buildDataIssues(
        extracted.structured,
        extracted.conflicts,
        extracted.facts,
        rec.session.sources
      );
      rec.session.dataIssues = issues;

      if (issues.length > 0) {
        rec.session.stage = 'review';
        rec.session.reviewStatus = 'pending';
        rec.session.analysis = null;
      } else {
        rec.session.reviewStatus = 'skipped';
        rec.session.analysis = await generateFullAnalysis({
          sessionId: rec.session.id,
          accountName: rec.session.accountName,
          sources: rec.session.sources,
          facts: rec.session.extractedFacts,
          structured: rec.baseStructured,
          issues: [],
        });
        rec.session.stage = 'report';
      }

      rec.updatedAt = Date.now();
      await saveSession(req, rec);
      res.json({ session: rec.session });
    } catch (err) {
      if (err instanceof WorkspaceError) throw err;
      const msg = err instanceof Error ? err.message : 'Analysis failed.';
      res.status(502).json({ error: msg });
    }
  }));

  app.post('/api/opportunities/:id/review', requireAuth, asyncRoute(async (req, res) => {
    const rec = await getOwnedSession(req);
    if (!rec) {
      res.status(404).json({ error: 'Opportunity session not found.' });
      return;
    }

    try {
      const action = String(req.body?.action || '');

      if (action === 'pause') {
        rec.session.reviewStatus = 'paused';
        rec.session.analysis = null;
        rec.session.stage = 'review';
        rec.updatedAt = Date.now();
        await saveSession(req, rec);
        res.json({ session: rec.session });
        return;
      }

      if (action === 'resolve_issue') {
        const issueId = String(req.body?.issueId || '');
        const resolution =
          req.body?.resolution === 'evidence_added' ? 'evidence_added' : 'corrected';
        const correctedValue =
          typeof req.body?.correctedValue === 'string'
            ? req.body.correctedValue.trim()
            : '';
        const resolutionNote =
          typeof req.body?.resolutionNote === 'string'
            ? req.body.resolutionNote.trim()
            : '';

        if (!correctedValue && !resolutionNote) {
          res.status(400).json({ error: 'Enter a corrected value or supporting evidence note.' });
          return;
        }

        rec.session.dataIssues = rec.session.dataIssues.map((iss) =>
          iss.id === issueId
            ? {
                ...iss,
                resolution,
                correctedValue: correctedValue || resolutionNote,
                resolutionNote:
                  resolutionNote || `Updated in data review (${correctedValue})`,
              }
            : iss
        );

        const allResolved = rec.session.dataIssues.every(
          (i) => i.resolution === 'corrected' || i.resolution === 'evidence_added'
        );

        if (allResolved && rec.baseStructured) {
          rec.session.reviewStatus = 'resolved';
          rec.session.analysis = await generateFullAnalysis({
            sessionId: rec.session.id,
            accountName: rec.session.accountName,
            sources: rec.session.sources,
            facts: rec.session.extractedFacts,
            structured: rec.baseStructured,
            issues: rec.session.dataIssues,
          });
          rec.session.stage = 'report';
        } else if (rec.session.analysis && rec.baseStructured) {
          // Recalculate existing provisional report when returning from report to fix an issue
          rec.session.analysis = await generateFullAnalysis({
            sessionId: rec.session.id,
            accountName: rec.session.accountName,
            sources: rec.session.sources,
            facts: rec.session.extractedFacts,
            structured: rec.baseStructured,
            issues: rec.session.dataIssues,
          });
        }

        rec.updatedAt = Date.now();
        await saveSession(req, rec);
        res.json({ session: rec.session });
        return;
      }

      if (action === 'continue') {
        if (!rec.baseStructured) {
          res.status(400).json({ error: 'Run extraction analysis before continuing.' });
          return;
        }

        rec.session.dataIssues = rec.session.dataIssues.map((iss) =>
          iss.resolution === 'unresolved'
            ? {
                ...iss,
                resolution: 'accepted_provisional',
                resolutionNote: iss.proposedAssumption,
              }
            : iss
        );

        const anyProvisional = rec.session.dataIssues.some(
          (i) => i.resolution === 'accepted_provisional'
        );
        rec.session.reviewStatus = anyProvisional ? 'continued' : 'resolved';

        rec.session.analysis = await generateFullAnalysis({
          sessionId: rec.session.id,
          accountName: rec.session.accountName,
          sources: rec.session.sources,
          facts: rec.session.extractedFacts,
          structured: rec.baseStructured,
          issues: rec.session.dataIssues,
        });
        rec.session.stage = 'report';

        // Pick default feasible scenario for proposal config (Balanced preferred, else Conservative)
        const feasibleScenarios = rec.session.analysis.pricingScenarios.filter((s) => s.feasible);
        const preferred =
          feasibleScenarios.find((s) => s.id === 'balanced') || feasibleScenarios[0];
        if (preferred) {
          rec.session.proposalConfig.selectedScenarioId = preferred.id;
        }

        rec.updatedAt = Date.now();
        await saveSession(req, rec);
        res.json({ session: rec.session });
        return;
      }

      res.status(400).json({ error: 'Unsupported review action.' });
    } catch (err) {
      if (err instanceof WorkspaceError) throw err;
      const msg = err instanceof Error ? err.message : 'Review processing failed.';
      res.status(502).json({ error: msg });
    }
  }));

  app.post('/api/opportunities/:id/proposal-config', requireAuth, asyncRoute(async (req, res) => {
    const rec = await getOwnedSession(req);
    if (!rec) {
      res.status(404).json({ error: 'Opportunity session not found.' });
      return;
    }

    const selectedScenarioId = req.body?.selectedScenarioId as ScenarioId | undefined;
    const rateMode = req.body?.rateMode as 'omit' | 'include' | undefined;

    if (selectedScenarioId && ['aggressive', 'balanced', 'conservative'].includes(selectedScenarioId)) {
      rec.session.proposalConfig.selectedScenarioId = selectedScenarioId;
    }
    if (rateMode && ['omit', 'include'].includes(rateMode)) {
      rec.session.proposalConfig.rateMode = rateMode;
    }

    rec.updatedAt = Date.now();
    await saveSession(req, rec);
    res.json({ session: rec.session });
  }));

  app.delete('/api/opportunities/:id', requireAuth, asyncRoute(async (req, res) => {
    const id = String(req.params.id);
    const rec = await getOwnedSession(req);
    if (!rec) {
      res.status(404).json({ error: 'Opportunity session not found.' });
      return;
    }
    if (hosted) {
      await hosted.delete(req.supabaseAccessToken!, rec);
      res.json({ deleted: true });
      return;
    }
    sessionStore.delete(id);
    const sb = getValidatedSupabaseConfig();
    if (sb && req.sessionSid) {
      const accessToken = await resolveSupabaseAccessToken(req.sessionSid);
      if (accessToken) {
        await deleteOpportunityFromSupabase(sb, accessToken, id);
      }
    }
    res.json({ deleted: true });
  }));

  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
    } else if (err instanceof WorkspaceError) {
      res.status(err.status).json({ error: err.message });
    } else if (err instanceof multer.MulterError) {
      res.status(400).json({ error: err.message });
    } else {
      const status = (err as Error & { status?: number }).status;
      res.status(status === 400 || status === 413 ? status : 500).json({
        error: status === 413 ? 'Request is too large.' : status === 400 ? 'Invalid request.' : 'The workspace could not complete this request.',
      });
    }
  });

  return app;
}

function registerLocalAuthRoutes(app: express.Router) {
  app.get('/api/auth/status', (_req, res) => {
    const sb = getValidatedSupabaseConfig();
    res.json({
      provider: sb ? 'supabase' : 'workspace',
    });
  });

  app.get('/api/supabase/check', async (req, res) => {
    const sb = getValidatedSupabaseConfig();
    let accessToken: string | undefined;
    let userId: string | undefined;
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      const verified = verifyAuthToken(header.slice('Bearer '.length).trim());
      if (verified?.sid) {
        const resolved = await resolveSupabaseAccessToken(verified.sid);
        if (resolved) {
          accessToken = resolved;
          userId = verified.uid;
        }
      }
    }
    const report = await checkSupabaseCompatibility(sb, accessToken);
    let profileSynced: boolean | undefined;
    if (sb && accessToken && userId) {
      const prof = await fetchOwnProfileFromSupabase(sb, accessToken, userId);
      profileSynced = prof.exists;
    }
    res.json({ ...report, profileSynced });
  });

  app.post('/api/auth/signup', async (req, res) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const fullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : '';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid work email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const sb = getValidatedSupabaseConfig();
    if (sb) {
      try {
        const sbRes = await fetch(`${sb.url}/auth/v1/signup`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: sb.anonKey,
          },
          body: JSON.stringify({
            email,
            password,
            data: { full_name: fullName },
          }),
        });
        const sbData = (await sbRes.json().catch(() => ({}))) as any;
        if (!sbRes.ok) {
          res.status(sbRes.status).json({
            error: sbData.msg || sbData.error_description || 'Sign-up failed in Supabase.',
          });
          return;
        }
        const userId = String(sbData.user?.id || sbData.id || crypto.randomUUID());
        const requiresConfirmation = !sbData.access_token;
        if (requiresConfirmation) {
          res.json({
            requiresEmailConfirmation: true,
            message: 'Account created. Check your email to confirm your address before signing in.',
          });
          return;
        }
        const sid = crypto.randomUUID();
        supabaseTokenStore.set(sid, {
          accessToken: String(sbData.access_token),
          refreshToken: String(sbData.refresh_token || ''),
          expiresAt: Date.now() + Number(sbData.expires_in || 3600) * 1000,
        });
        const token = signAuthToken(userId, email, fullName, sid);
        res.json({ token, user: { id: userId, email, fullName } });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach Supabase authentication service.' });
        return;
      }
    }

    if (userStore.has(email)) {
      res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
      return;
    }

    const id = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHashHex = hashPassword(password, salt);
    userStore.set(email, {
      id,
      email,
      fullName,
      salt,
      passwordHashHex,
      createdAt: Date.now(),
    });

    const token = signAuthToken(id, email, fullName);
    res.json({ token, user: { id, email, fullName } });
  });

  app.post('/api/auth/signin', async (req, res) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid work email address.' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Enter your password.' });
      return;
    }

    const sb = getValidatedSupabaseConfig();
    if (sb) {
      try {
        const sbRes = await fetch(`${sb.url}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: sb.anonKey,
          },
          body: JSON.stringify({ email, password }),
        });
        const sbData = (await sbRes.json().catch(() => ({}))) as any;
        if (!sbRes.ok) {
          res.status(401).json({
            error: sbData.error_description || sbData.msg || 'Invalid email or password.',
          });
          return;
        }
        const userId = String(sbData.user?.id || crypto.randomUUID());
        const fullName = String(sbData.user?.user_metadata?.full_name || '');
        const sid = crypto.randomUUID();
        if (sbData.access_token) {
          supabaseTokenStore.set(sid, {
            accessToken: String(sbData.access_token),
            refreshToken: String(sbData.refresh_token || ''),
            expiresAt: Date.now() + Number(sbData.expires_in || 3600) * 1000,
          });
        }
        const token = signAuthToken(userId, email, fullName, sid);
        res.json({ token, user: { id: userId, email, fullName } });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach Supabase authentication service.' });
        return;
      }
    }

    const user = userStore.get(email);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const computedHex = hashPassword(password, user.salt);
    const a = Buffer.from(computedHex, 'hex');
    const b = Buffer.from(user.passwordHashHex, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signAuthToken(user.id, user.email, user.fullName);
    res.json({ token, user: { id: user.id, email: user.email, fullName: user.fullName } });
  });
}
