import { ReactNode } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  AlertTriangle,
  LogOut,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { OpportunitySession, WorkflowStage } from '../types/copilot';

interface WorkspaceLayoutProps {
  session: OpportunitySession;
  userEmail?: string;
  onSignOut: () => void;
  onNavigateStage: (stage: WorkflowStage) => void;
  onNewOpportunity: () => void;
  onDownloadReportPdf?: () => void;
  onDownloadProposalPdf?: () => void;
  children: ReactNode;
}

export function WorkspaceLayout({
  session,
  userEmail,
  onSignOut,
  onNavigateStage,
  onNewOpportunity,
  onDownloadReportPdf,
  onDownloadProposalPdf,
  children,
}: WorkspaceLayoutProps) {
  const unresolvedCount = session.dataIssues.filter(
    (i) => i.resolution === 'unresolved'
  ).length;
  const issueCount =
    unresolvedCount > 0 ? unresolvedCount : session.dataIssues.length;

  const hasReport = session.analysis !== null;
  const hasReview = session.dataIssues.length > 0 || session.reviewStatus === 'skipped';

  const getStageStateLabel = (stage: WorkflowStage): string => {
    if (stage === session.stage) return 'Current';
    if (stage === 'intake') {
      return session.stage === 'intake' ? 'Current' : 'Completed';
    }
    if (stage === 'review') {
      if (session.reviewStatus === 'skipped') return 'Skipped';
      if (session.reviewStatus === 'paused') return 'Paused';
      if (session.reviewStatus === 'continued') return 'Provisional';
      if (session.reviewStatus === 'resolved') return 'Resolved';
      if (session.dataIssues.length > 0) return `${issueCount} issues`;
      return 'Pending';
    }
    if (stage === 'report') {
      if (!hasReport) return 'Pending';
      return session.analysis?.isProvisional ? 'Provisional' : 'Completed';
    }
    if (stage === 'proposal') {
      if (!hasReport) return 'Pending';
      return session.stage === 'proposal' ? 'Current' : 'Ready';
    }
    return 'Pending';
  };

  const isStageAccessible = (stage: WorkflowStage): boolean => {
    if (stage === session.stage) return true;
    if (stage === 'intake') return true;
    if (stage === 'review') return session.dataIssues.length > 0;
    if (stage === 'report') return hasReport;
    if (stage === 'proposal') return hasReport;
    return false;
  };

  const stages: { id: WorkflowStage; label: string }[] = [
    { id: 'intake', label: '1. New opportunity' },
    { id: 'review', label: '2. Data review' },
    { id: 'report', label: '3. Internal report' },
    { id: 'proposal', label: '4. Proposal preview' },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="w-full max-w-[1440px] mx-auto min-h-screen flex flex-col lg:flex-row">
        {/* Left Navigation Shell (280px Navy on Desktop, Top Bar below 1024px) */}
        <aside className="bg-shell text-white w-full lg:w-[280px] shrink-0 border-b-4 border-amazon-orange lg:border-b-0 lg:border-r-4 lg:border-r-amazon-orange p-4 lg:p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-5">
            {/* Brand & Session Context */}
            <div className="pb-4 border-b border-white/15 flex flex-col gap-1">
              <span
                className="text-[16px] leading-[24px] font-semibold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Enterprise Opportunity Copilot
              </span>
              <span className="text-[13px] leading-[18px] text-white/75">
                Amazon Shipping · Spain &amp; Portugal
              </span>
              {session.accountName ? (
                <div className="pt-2 text-[13px] leading-[18px] text-amazon-orange font-semibold truncate">
                  {session.accountName}
                  {session.crmId ? ` · ${session.crmId}` : ''}
                </div>
              ) : (
                <div className="pt-2 text-[13px] leading-[18px] text-white/70">
                  Single-session assessment
                </div>
              )}
            </div>

            {/* Workflow Stages */}
            <nav aria-label="Opportunity workflow">
              <ol className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                {stages.map((st) => {
                  const isCurrent = st.id === session.stage;
                  const accessible = isStageAccessible(st.id);
                  const stateLabel = getStageStateLabel(st.id);
                  const isCompleted =
                    !isCurrent &&
                    (stateLabel === 'Completed' || stateLabel === 'Resolved');
                  const isProvisionalOrWarn =
                    !isCurrent &&
                    (stateLabel === 'Provisional' || stateLabel === 'Paused');

                  return (
                    <li key={st.id}>
                      {isCurrent ? (
                        <div
                          aria-current="step"
                          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[6px] bg-white/12 border-l-4 border-amazon-orange text-white"
                        >
                          <span className="text-[14px] leading-[20px] font-semibold truncate">
                            {st.label}
                          </span>
                          <span className="text-[12px] font-semibold px-2 py-0.5 rounded-[4px] bg-amazon-orange text-ink whitespace-nowrap shrink-0">
                            {st.id === 'review' && issueCount > 0
                              ? `${issueCount} issues`
                              : 'Current'}
                          </span>
                        </div>
                      ) : accessible ? (
                        <button
                          type="button"
                          onClick={() => onNavigateStage(st.id)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[6px] text-left text-white/85 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange transition-colors duration-120"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {isCompleted && (
                              <CheckCircle2
                                className="w-4 h-4 text-cyan-cue shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            {isProvisionalOrWarn && (
                              <AlertTriangle
                                className="w-4 h-4 text-amazon-orange shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span className="text-[14px] leading-[20px] font-semibold truncate">
                              {st.label}
                            </span>
                          </span>
                          <span className="text-[12px] text-white/70 whitespace-nowrap shrink-0">
                            {stateLabel}
                          </span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[6px] text-white/50">
                          <span className="text-[14px] leading-[20px] truncate">
                            {st.label}
                          </span>
                          <span className="text-[12px] whitespace-nowrap shrink-0">
                            {hasReview || st.id !== 'review' ? stateLabel : 'Pending'}
                          </span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>

            {/* Stage-specific sidebar context */}
            {session.stage === 'proposal' && (
              <div className="bg-white/8 border border-white/15 rounded-[8px] p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-amazon-orange">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-[13px] font-semibold text-white">
                    Customer-facing checks
                  </span>
                </div>
                <ul className="text-[13px] leading-[18px] text-white/80 flex flex-col gap-1">
                  <li>· Internal score, margin &amp; win odds excluded</li>
                  <li>· Unverified peak surge not committed</li>
                  <li>· Standard 2-attempt SLA stated explicitly</li>
                </ul>
              </div>
            )}
          </div>

          {/* Sidebar Actions & Reference Versions */}
          <div className="pt-4 border-t border-white/15 flex flex-col gap-3">
            {session.stage === 'report' && session.analysis && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateStage('proposal')}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[6px] bg-amazon-orange text-ink text-[14px] font-semibold hover:bg-amazon-orange/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange focus-visible:ring-offset-2 focus-visible:ring-offset-shell whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Create proposal</span>
                </button>
                {onDownloadReportPdf && (
                  <button
                    type="button"
                    onClick={onDownloadReportPdf}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[6px] border border-white/40 text-white text-[14px] font-semibold hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Download report PDF</span>
                  </button>
                )}
              </>
            )}

            {session.stage === 'proposal' && session.analysis && onDownloadProposalPdf && (
              <button
                type="button"
                onClick={onDownloadProposalPdf}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[6px] bg-amazon-orange text-ink text-[14px] font-semibold hover:bg-amazon-orange/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange focus-visible:ring-offset-2 focus-visible:ring-offset-shell whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Download proposal PDF</span>
              </button>
            )}

            <div className="flex flex-col gap-1 text-[12px] leading-[16px] text-white/70">
              <span>Pricing: {session.versions.pricingWorkbook}</span>
              <span>Rules: {session.versions.capabilityRules}</span>
              {userEmail && <span className="truncate text-white/85 pt-1">{userEmail}</span>}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {session.stage !== 'intake' && (
                <button
                  type="button"
                  onClick={onNewOpportunity}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/80 hover:text-amazon-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange rounded-[4px] py-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New opportunity</span>
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/80 hover:text-amazon-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange rounded-[4px] py-1"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Work Area */}
        <main className="flex-1 min-w-0 px-4 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
