import { useCallback, useEffect, useRef, useState } from 'react';
import { CitationRef, OpportunitySession, ScenarioId, WorkflowStage } from './types/copilot';
import { LandingPage } from './components/LandingPage';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { IntakeView } from './components/IntakeView';
import { DataReviewView } from './components/DataReviewView';
import { InternalReportView } from './components/InternalReportView';
import { ProposalPreviewView } from './components/ProposalPreviewView';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import {
  AuthUser,
  analyzeOpportunity,
  createOpportunitySession,
  fetchSamplePacks,
  removeOpportunitySource,
  replaceOpportunitySource,
  submitReviewDecision,
  updateProposalConfig,
  uploadOpportunityFiles,
} from './utils/api';
import {
  downloadInternalReportPdf,
  downloadProposalPdf,
} from './utils/pdfExport';

interface HostedAuth {
  token: string;
  user: AuthUser;
  signOut: () => Promise<void>;
}

export default function App({ hostedAuth }: { hostedAuth?: HostedAuth }) {
  // Auth token kept strictly in React memory (never persisted to localStorage/sessionStorage)
  const [localToken, setAuthToken] = useState<string | null>(null);
  const [localUser, setAuthUser] = useState<AuthUser | null>(null);
  const authToken = hostedAuth?.token ?? localToken;
  const authUser = hostedAuth?.user ?? localUser;
  const [session, setSession] = useState<OpportunitySession | null>(null);
  const [samples, setSamples] = useState<
    { id: string; label: string; description: string }[]
  >([]);

  const [isUploading, setIsUploading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isReviewSubmitting, setIsReviewSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const [activeCitation, setActiveCitation] = useState<CitationRef | null>(null);
  const citationTriggerRef = useRef<HTMLElement | null>(null);

  const initSession = useCallback(async (token: string, sampleId?: string) => {
    setErrorMessage('');
    const [newSession, loadedSamples] = await Promise.all([
      createOpportunitySession(token, sampleId),
      fetchSamplePacks(token).catch(() => []),
    ]);
    setSession(newSession);
    if (loadedSamples.length > 0) setSamples(loadedSamples);
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (!authToken || started.current) return;
    started.current = true;
    initSession(authToken).catch((err) => {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to start opportunity session.'
      );
    });
  }, [authToken, initSession]);

  const signOut = async () => {
    try {
      if (hostedAuth) {
        await hostedAuth.signOut();
        return;
      }
      started.current = false;
      setAuthToken(null);
      setAuthUser(null);
      setSession(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Sign-out failed. Try again.');
    }
  };

  const handleLoadSample = async (sampleId: string) => {
    if (!authToken) return;
    setErrorMessage('');
    try {
      const next = await createOpportunitySession(authToken, sampleId);
      setSession(next);
      setLiveAnnouncement(`Loaded ${next.accountName || 'sample'} document pack.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not load sample pack.');
    }
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!authToken || !session) return;
    setIsUploading(true);
    setErrorMessage('');
    try {
      const updated = await uploadOpportunityFiles(authToken, session.id, files);
      setSession(updated);
      setLiveAnnouncement(`Uploaded ${files.length} file(s) to intake.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleReplaceSource = async (sourceId: string, file: File) => {
    if (!authToken || !session) return;
    setIsUploading(true);
    setErrorMessage('');
    try {
      const updated = await replaceOpportunitySource(
        authToken,
        session.id,
        sourceId,
        file
      );
      setSession(updated);
      setLiveAnnouncement(`Replaced source with ${file.name}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not replace file.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveSource = async (sourceId: string) => {
    if (!authToken || !session) return;
    setErrorMessage('');
    try {
      const updated = await removeOpportunitySource(authToken, session.id, sourceId);
      setSession(updated);
      setLiveAnnouncement('Removed source from intake list.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not remove file.');
    }
  };

  const handleUpdateFields = (fields: {
    accountName?: string;
    crmId?: string;
    pastedContext?: string;
  }) => {
    setSession((prev) => (prev ? { ...prev, ...fields } : prev));
  };

  const handleAnalyze = async () => {
    if (!authToken || !session) return;
    setIsAnalyzing(true);
    setErrorMessage('');
    setLiveAnnouncement('Extracting cited evidence and checking for material gaps.');
    try {
      const updated = await analyzeOpportunity(authToken, session.id, {
        accountName: session.accountName,
        crmId: session.crmId,
        pastedContext: session.pastedContext,
      });
      setSession(updated);
      if (updated.stage === 'review') {
        setLiveAnnouncement(
          `Detected ${updated.dataIssues.length} material issues requiring data review.`
        );
      } else {
        setLiveAnnouncement('Analysis complete. Internal report ready.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePauseReview = async () => {
    if (!authToken || !session) return;
    setIsReviewSubmitting(true);
    setErrorMessage('');
    try {
      const updated = await submitReviewDecision(authToken, session.id, {
        action: 'pause',
      });
      setSession(updated);
      setLiveAnnouncement(
        'Analysis paused. Recommendations remain hidden until issues are resolved or continued.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not pause analysis.');
    } finally {
      setIsReviewSubmitting(false);
    }
  };

  const handleContinueReview = async () => {
    if (!authToken || !session) return;
    setIsReviewSubmitting(true);
    setErrorMessage('');
    setLiveAnnouncement('Generating internal opportunity report.');
    try {
      const updated = await submitReviewDecision(authToken, session.id, {
        action: 'continue',
      });
      setSession(updated);
      setLiveAnnouncement('Internal opportunity report generated.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not generate report.');
    } finally {
      setIsReviewSubmitting(false);
    }
  };

  const handleResolveIssue = async (
    issueId: string,
    resolution: 'corrected' | 'evidence_added',
    correctedValue: string,
    resolutionNote?: string
  ) => {
    if (!authToken || !session) return;
    setIsReviewSubmitting(true);
    setErrorMessage('');
    try {
      const updated = await submitReviewDecision(authToken, session.id, {
        action: 'resolve_issue',
        issueId,
        resolution,
        correctedValue,
        resolutionNote,
      });
      setSession(updated);
      setLiveAnnouncement('Issue resolution saved and dependent values updated.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save issue fix.');
    } finally {
      setIsReviewSubmitting(false);
    }
  };

  const handleUpdateProposalConfig = async (cfg: {
    selectedScenarioId?: ScenarioId;
    rateMode?: 'omit' | 'include';
  }) => {
    if (!authToken || !session) return;
    try {
      const updated = await updateProposalConfig(authToken, session.id, cfg);
      setSession(updated);
      setLiveAnnouncement('Updated proposal pricing display.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not update proposal config.'
      );
    }
  };

  const handleNavigateStage = (stage: WorkflowStage) => {
    setErrorMessage('');
    setSession((prev) => (prev ? { ...prev, stage } : prev));
  };

  const handleInspectCitation = (citation: CitationRef, triggerEl: HTMLElement) => {
    citationTriggerRef.current = triggerEl;
    setActiveCitation(citation);
  };

  const handleCloseCitation = () => {
    setActiveCitation(null);
    setTimeout(() => {
      citationTriggerRef.current?.focus();
    }, 10);
  };

  if (!authToken) {
    return (
      <LandingPage
        onAuthenticated={(token, user) => {
          setAuthToken(token);
          setAuthUser(user);
        }}
      />
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="bg-surface border border-divider rounded-[8px] p-6 max-w-md w-full text-center">
          <p className="text-[16px] font-semibold text-ink">
            Initializing Enterprise Opportunity Copilot...
          </p>
          {errorMessage && (
            <p className="text-[14px] text-on-critical mt-2">{errorMessage}</p>
          )}
          {errorMessage && (
            <div className="mt-4 flex justify-center gap-4 text-sm font-semibold">
              <button type="button" onClick={() => initSession(authToken).catch((error: Error) => setErrorMessage(error.message))}>Try again</button>
              <button type="button" onClick={signOut}>Sign out</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <WorkspaceLayout
        session={session}
        userEmail={authUser?.email}
        onSignOut={signOut}
        onNavigateStage={handleNavigateStage}
        onNewOpportunity={() => initSession(authToken)}
        onDownloadReportPdf={() => {
          downloadInternalReportPdf(session);
          setLiveAnnouncement('Downloaded internal opportunity report PDF.');
        }}
        onDownloadProposalPdf={() => {
          downloadProposalPdf(session);
          setLiveAnnouncement('Downloaded customer proposal PDF.');
        }}
      >
        {session.stage === 'intake' && (
          <IntakeView
            session={session}
            samples={samples}
            onLoadSample={handleLoadSample}
            onUploadFiles={handleUploadFiles}
            onReplaceSource={handleReplaceSource}
            onRemoveSource={handleRemoveSource}
            onUpdateFields={handleUpdateFields}
            onAnalyze={handleAnalyze}
            isAnalyzing={isAnalyzing}
            isUploading={isUploading}
            errorMessage={errorMessage}
          />
        )}

        {session.stage === 'review' && (
          <DataReviewView
            session={session}
            onInspectCitation={handleInspectCitation}
            onPause={handlePauseReview}
            onContinue={handleContinueReview}
            onResolveIssue={handleResolveIssue}
            isSubmitting={isReviewSubmitting}
            errorMessage={errorMessage}
          />
        )}

        {session.stage === 'report' && (
          <InternalReportView
            session={session}
            onInspectCitation={handleInspectCitation}
            onReturnToReview={() => handleNavigateStage('review')}
            onCreateProposal={() => handleNavigateStage('proposal')}
            onDownloadReportPdf={() => {
              downloadInternalReportPdf(session);
              setLiveAnnouncement('Downloaded internal opportunity report PDF.');
            }}
          />
        )}

        {session.stage === 'proposal' && (
          <ProposalPreviewView
            session={session}
            onUpdateConfig={handleUpdateProposalConfig}
            onBackToReport={() => handleNavigateStage('report')}
            onDownloadProposalPdf={() => {
              downloadProposalPdf(session);
              setLiveAnnouncement('Downloaded customer proposal PDF.');
            }}
          />
        )}
      </WorkspaceLayout>

      <EvidenceDrawer citation={activeCitation} onClose={handleCloseCitation} />
    </>
  );
}
