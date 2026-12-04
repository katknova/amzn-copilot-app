import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FilePlus2,
  PauseCircle,
} from 'lucide-react';
import { CitationRef, DataIssue, OpportunitySession } from '../types/copilot';

interface DataReviewViewProps {
  session: OpportunitySession;
  onInspectCitation: (citation: CitationRef, triggerEl: HTMLElement) => void;
  onPause: () => Promise<void>;
  onContinue: () => Promise<void>;
  onResolveIssue: (
    issueId: string,
    resolution: 'corrected' | 'evidence_added',
    correctedValue: string,
    resolutionNote?: string
  ) => Promise<void>;
  isSubmitting: boolean;
  errorMessage: string;
}

export function DataReviewView({
  session,
  onInspectCitation,
  onPause,
  onContinue,
  onResolveIssue,
  isSubmitting,
  errorMessage,
}: DataReviewViewProps) {
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState<'corrected' | 'evidence_added'>('corrected');
  const [inputValue, setInputValue] = useState('');
  const [inputNote, setInputNote] = useState('');
  const [formError, setFormError] = useState('');

  const issues = session.dataIssues;
  const unresolvedIssues = issues.filter((i) => i.resolution === 'unresolved');
  const isPaused = session.reviewStatus === 'paused';

  const startEdit = (issue: DataIssue, mode: 'corrected' | 'evidence_added') => {
    setEditingIssueId(issue.id);
    setEditMode(mode);
    setFormError('');
    setInputNote('');
    if (issue.field === 'weightBands' && mode === 'corrected') {
      setInputValue('0-2 kg: 40, 2-5 kg: 30, 5-10 kg: 20, 10-15 kg: 10');
    } else if (issue.field === 'deliveryAttemptsRequested') {
      setInputValue('2');
    } else {
      setInputValue('');
    }
  };

  const handleSaveResolution = async (issue: DataIssue) => {
    if (!inputValue.trim() && !inputNote.trim()) {
      setFormError('Enter a corrected value or supporting evidence before saving.');
      return;
    }
    setFormError('');
    await onResolveIssue(
      issue.id,
      editMode,
      inputValue.trim() || inputNote.trim(),
      inputNote.trim() || undefined
    );
    setEditingIssueId(null);
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Page Title */}
      <section className="flex flex-col gap-1.5 pb-4 border-b border-divider">
        <h1 className="text-[28px] leading-[36px] font-bold text-ink">
          Data review — Resolve material gaps before recommendations
        </h1>
        <p className="text-[14px] leading-[20px] text-secondary-text max-w-[65ch]">
          Issues are ordered by their impact on service fit, serviceable volume, and contribution margin. Pause to confirm figures with the buyer, or continue with provisional assumptions documented.
        </p>
      </section>

      {/* Paused Status Alert */}
      {isPaused && (
        <div
          role="status"
          className="p-4 rounded-[8px] bg-info border border-primary/30 text-on-info flex items-start gap-3"
        >
          <PauseCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-[14px] leading-[20px]">
            <p className="font-semibold">
              Analysis paused — recommendations remain hidden
            </p>
            <p className="mt-0.5">
              All uploaded documents and extracted facts are retained for this session. Resolve the material issues below or select <strong>Continue with available data</strong> when ready to generate the internal report.
            </p>
          </div>
        </div>
      )}

      {/* Compact Decision-Impact Issue Summary Strip */}
      <section
        aria-label="Material issue summary"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {issues.map((issue) => {
          const isHigh = issue.severity === 'high';
          const isResolved =
            issue.resolution === 'corrected' || issue.resolution === 'evidence_added';
          return (
            <div
              key={issue.id}
              className="bg-surface border border-divider rounded-[8px] p-4 flex items-start gap-3"
            >
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  isResolved
                    ? 'bg-success text-on-success'
                    : isHigh
                    ? 'bg-critical text-on-critical'
                    : 'bg-caution text-on-caution'
                }`}
              >
                {isResolved ? (
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                ) : isHigh ? (
                  <AlertCircle className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[14px] leading-[20px] font-semibold text-ink">
                  {issue.title}
                </p>
                <p className="text-[13px] leading-[18px] text-secondary-text mt-0.5">
                  {issue.citations[0]?.location || 'Source'} · {issue.impactArea}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Detailed Issue Groups Ordered by Impact */}
      <section aria-label="Material data issues" className="flex flex-col gap-6">
        {issues.map((issue, idx) => {
          const isResolved =
            issue.resolution === 'corrected' || issue.resolution === 'evidence_added';
          const isEditing = editingIssueId === issue.id;

          return (
            <article
              key={issue.id}
              className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-divider">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] text-[13px] font-semibold ${
                      isResolved
                        ? 'bg-success text-on-success'
                        : issue.severity === 'high'
                        ? 'bg-critical text-on-critical'
                        : 'bg-caution text-on-caution'
                    }`}
                  >
                    {isResolved ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : issue.severity === 'high' ? (
                      <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isResolved
                        ? 'Resolved'
                        : issue.severity === 'high'
                        ? 'High impact'
                        : 'Medium impact'}{' '}
                      · {issue.impactArea}
                    </span>
                  </span>
                  <h2 className="text-[16px] leading-[24px] font-semibold text-ink">
                    {idx + 1}. {issue.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {issue.citations.map((cit, cIdx) => (
                    <button
                      key={`${cit.location}-${cIdx}`}
                      type="button"
                      onClick={(e) => onInspectCitation(cit, e.currentTarget)}
                      className="text-[13px] leading-[18px] font-semibold text-primary hover:text-primary-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-[4px] whitespace-nowrap"
                    >
                      Inspect {cit.location}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Competing Values */}
                <div className="lg:col-span-5 flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold text-secondary-text">
                    Cited values extracted from sources
                  </span>
                  <div className="bg-canvas border border-divider rounded-[6px] p-4 text-[14px] leading-[20px] tabular-nums flex flex-col gap-1.5">
                    {issue.competingValues.map((cv, cvIdx) => {
                      const isTotalBad =
                        cv.label.toLowerCase().includes('total') &&
                        cv.value !== '100%';
                      return (
                        <div
                          key={`${cv.label}-${cvIdx}`}
                          className={`flex items-center justify-between gap-4 ${
                            isTotalBad
                              ? 'pt-2 mt-1 border-t border-divider text-on-critical font-semibold'
                              : ''
                          }`}
                        >
                          <span className="text-ink">{cv.label}</span>
                          <span className="font-semibold text-right">{cv.value}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Impact + Proposed Handling + Resolution Actions */}
                <div className="lg:col-span-7 flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-3">
                    <div>
                      <span className="text-[13px] font-semibold text-secondary-text">
                        Decision impact (no pricing published until review completes)
                      </span>
                      <p className="text-[14px] leading-[20px] text-ink mt-0.5">
                        {issue.impactDetail}
                      </p>
                    </div>

                    {isResolved ? (
                      <div className="bg-success border border-on-success/25 rounded-[6px] p-4 text-on-success">
                        <p className="text-[13px] font-semibold">
                          User resolution recorded
                        </p>
                        <p className="text-[14px] leading-[20px] mt-0.5">
                          {issue.correctedValue}
                        </p>
                      </div>
                    ) : (
                      <div className="bg-caution border border-on-caution/25 rounded-[6px] p-4 text-on-caution">
                        <p className="text-[13px] font-semibold">
                          Proposed handling if continuing with available data
                        </p>
                        <p className="text-[14px] leading-[20px] mt-0.5">
                          {issue.proposedAssumption}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Resolution Controls */}
                  {!isEditing ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => startEdit(issue, 'corrected')}
                        className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-[6px] bg-surface border border-primary text-primary text-[14px] font-semibold hover:bg-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {isResolved ? 'Update correction' : 'Enter corrected value'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(issue, 'evidence_added')}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] font-semibold hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                        <span>Add supporting evidence</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-[6px] bg-canvas border border-control-border flex flex-col gap-3">
                      <label
                        htmlFor={`issue-input-${issue.id}`}
                        className="text-[13px] font-semibold text-ink"
                      >
                        {editMode === 'corrected'
                          ? issue.field === 'weightBands'
                            ? 'Enter corrected weight shares summing to 100% (format: band: %)'
                            : `Enter corrected value for ${issue.field}`
                          : 'Record customer waiver, Ops sign-off, or supporting evidence'}
                      </label>
                      <input
                        id={`issue-input-${issue.id}`}
                        type="text"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        placeholder={
                          editMode === 'corrected'
                            ? 'Enter confirmed value...'
                            : 'e.g. Ops confirmed 5x Black Friday surge capacity on 03 Dec'
                        }
                        className="w-full min-h-[40px] px-3 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <input
                        type="text"
                        aria-label="Optional note or citation"
                        value={inputNote}
                        onChange={(e) => setInputNote(e.target.value)}
                        placeholder="Optional source citation or note (e.g. Buyer email 03 Dec)"
                        className="w-full min-h-[40px] px-3 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      {formError && (
                        <p role="alert" className="text-[13px] font-semibold text-on-critical">
                          {formError}
                        </p>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleSaveResolution(issue)}
                          className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-[6px] bg-primary text-white text-[13px] font-semibold hover:bg-primary-hover disabled:opacity-50"
                        >
                          {isSubmitting ? 'Saving...' : 'Save & apply'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingIssueId(null)}
                          className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-[6px] bg-surface border border-control-border text-ink text-[13px] font-semibold hover:bg-canvas"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-[6px] bg-critical border border-on-critical/30 text-on-critical flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[14px] font-semibold">{errorMessage}</p>
        </div>
      )}

      {/* Decision Bar: Pause vs Continue with Available Data */}
      <section
        aria-label="Review decision"
        className="bg-surface border-2 border-amazon-orange/60 rounded-[8px] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="flex flex-col gap-2 max-w-2xl">
          <h2 className="text-[16px] leading-[24px] font-semibold text-ink">
            {unresolvedIssues.length > 0
              ? 'If continuing with available data:'
              : 'All material issues addressed'}
          </h2>
          {unresolvedIssues.length > 0 ? (
            <ul className="text-[14px] leading-[20px] text-secondary-text list-disc pl-5 flex flex-col gap-1">
              {unresolvedIssues.flatMap((u) => u.unavailableEffects).map((eff, i) => (
                <li key={i}>{eff}</li>
              ))}
              <li>
                Resulting report and estimates will carry a visible{' '}
                <strong className="text-ink">Provisional</strong> notice with{' '}
                <strong className="text-ink">Return to data review</strong>.
              </li>
            </ul>
          ) : (
            <p className="text-[14px] leading-[20px] text-secondary-text">
              Continue to generate or refresh the internal opportunity report using your confirmed inputs.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onPause}
            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[6px] bg-surface border border-primary text-primary text-[14px] font-semibold hover:bg-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
          >
            Pause analysis
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onContinue}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-[6px] bg-primary text-white text-[14px] font-semibold hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <span>
              {isSubmitting ? 'Generating report...' : 'Continue with available data'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
