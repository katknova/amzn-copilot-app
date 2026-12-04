import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  Info,
  Trash2,
  Upload,
} from 'lucide-react';
import { OpportunitySession } from '../types/copilot';

interface IntakeViewProps {
  session: OpportunitySession;
  samples: { id: string; label: string; description: string }[];
  onLoadSample: (sampleId: string) => Promise<void>;
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onReplaceSource: (sourceId: string, file: File) => Promise<void>;
  onRemoveSource: (sourceId: string) => Promise<void>;
  onUpdateFields: (fields: {
    accountName?: string;
    crmId?: string;
    pastedContext?: string;
  }) => void;
  onAnalyze: () => Promise<void>;
  isAnalyzing: boolean;
  isUploading: boolean;
  errorMessage: string;
}

export function IntakeView({
  session,
  samples,
  onLoadSample,
  onUploadFiles,
  onReplaceSource,
  onRemoveSource,
  onUpdateFields,
  onAnalyze,
  isAnalyzing,
  isUploading,
  errorMessage,
}: IntakeViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileSources = session.sources.filter((s) => !s.isPasted);
  const parsedCount = fileSources.filter((s) => s.status === 'parsed').length;
  const unreadableSources = fileSources.filter(
    (s) => s.status === 'unreadable' || s.status === 'excluded'
  );
  const hasUsableInput =
    parsedCount > 0 || session.pastedContext.trim().length > 0;

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onUploadFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await onUploadFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleReplaceFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && replacingId) {
      await onReplaceSource(replacingId, e.target.files[0]);
      setReplacingId(null);
      e.target.value = '';
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Page Title */}
      <section className="flex flex-col gap-1.5 pb-4 border-b border-divider">
        <h1 className="text-[28px] leading-[36px] font-bold text-ink">
          New opportunity — Intake and evidence
        </h1>
        <p className="text-[14px] leading-[20px] text-secondary-text max-w-[65ch]">
          Upload customer RFQs, shipment forecast tables, and discovery notes. The Copilot extracts cited facts and checks for material gaps before running service-fit and pricing models.
        </p>
      </section>

      {/* Challenge Test Packs Selector */}
      {samples.length > 0 && (
        <section
          aria-labelledby="sample-packs-heading"
          className="bg-surface border border-divider rounded-[8px] p-4 lg:p-6 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="sample-packs-heading"
              className="text-[16px] leading-[24px] font-semibold text-ink"
            >
              Quick-load evaluation document packs
            </h2>
            <span className="text-[13px] leading-[18px] text-secondary-text">
              Or upload your own PDF, DOCX, XLSX, CSV, PPTX, or TXT files below
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {samples.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={isAnalyzing || isUploading}
                onClick={() => onLoadSample(s.id)}
                className="text-left p-3.5 rounded-[6px] border border-divider bg-canvas hover:border-primary hover:bg-info/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-120 disabled:opacity-60"
              >
                <span className="block text-[14px] leading-[20px] font-semibold text-primary">
                  {s.label}
                </span>
                <span className="block text-[13px] leading-[18px] text-secondary-text mt-1">
                  {s.description}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Hidden input for replacing an unreadable file */}
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.docx,.xlsx,.csv,.pptx,.txt"
        onChange={handleReplaceFileChange}
        className="sr-only"
        aria-hidden="true"
      />

      {/* 7:5 Desktop Split: Customer Files + Paste Context */}
      <section
        aria-labelledby="intake-controls-heading"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        {/* Left 7 cols: File Drop Zone & Optional Identifiers */}
        <div className="lg:col-span-7 bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-5">
          <h2
            id="intake-controls-heading"
            className="text-[20px] leading-[28px] font-bold text-ink"
          >
            Customer documents
          </h2>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-[8px] p-6 lg:p-8 flex flex-col items-center justify-center text-center gap-4 transition-colors duration-120 ${
              isDragging
                ? 'border-primary bg-info/60'
                : 'border-control-border bg-canvas'
            }`}
          >
            <div className="w-12 h-12 rounded-full bg-amazon-orange/15 text-deep-orange flex items-center justify-center">
              <Upload className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-[16px] leading-[24px] font-semibold text-ink">
                Drop RFQ, Excel forecast, PPTX deck, or email files here
              </p>
              <p className="text-[13px] leading-[18px] text-secondary-text">
                Supports PDF, DOCX, XLSX, CSV, PPTX, and TXT · Preserves page, section, slide, and cell citations
              </p>
            </div>
            <button
              type="button"
              disabled={isUploading || isAnalyzing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[6px] bg-surface border border-primary text-primary text-[14px] font-semibold hover:bg-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <FolderOpen className="w-4 h-4" aria-hidden="true" />
              <span>{isUploading ? 'Parsing files...' : 'Select files'}</span>
            </button>
            <input
              ref={fileInputRef}
              id="intake-file-picker"
              type="file"
              multiple
              accept=".pdf,.docx,.xlsx,.csv,.pptx,.txt"
              onChange={handleFileChange}
              className="sr-only"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="account-name-input"
                className="text-[14px] leading-[20px] font-semibold text-ink"
              >
                Account / opportunity name
              </label>
              <input
                id="account-name-input"
                type="text"
                value={session.accountName}
                onChange={(e) => onUpdateFields({ accountName: e.target.value })}
                placeholder="e.g. Tecnomania — Iberia B2C 2027"
                className="w-full min-h-[44px] px-3 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="crm-id-input"
                className="text-[14px] leading-[20px] font-semibold text-ink"
              >
                CRM Opportunity ID (optional)
              </label>
              <input
                id="crm-id-input"
                type="text"
                value={session.crmId}
                onChange={(e) => onUpdateFields({ crmId: e.target.value })}
                placeholder="e.g. OPP-ES-2027-0418"
                className="w-full min-h-[44px] px-3 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              />
            </div>
          </div>
        </div>

        {/* Right 5 cols: Paste Field */}
        <div className="lg:col-span-5 bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4">
          <h2 className="text-[20px] leading-[28px] font-bold text-ink">
            Paste notes or email context
          </h2>
          <div className="flex-1 flex flex-col gap-1.5">
            <label
              htmlFor="paste-context-input"
              className="text-[14px] leading-[20px] font-semibold text-ink"
            >
              Discovery notes, call transcript, or CRM text
            </label>
            <textarea
              id="paste-context-input"
              rows={9}
              value={session.pastedContext}
              onChange={(e) => onUpdateFields({ pastedContext: e.target.value })}
              placeholder="Paste customer emails, discovery call notes, parcel volume projections, or CRM summary..."
              className="w-full flex-1 p-3 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] leading-[20px] focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            />
            <span className="text-[13px] leading-[18px] text-secondary-text">
              Pasted text is cited as “Pasted context · Lines N–M” in the evidence panel.
            </span>
          </div>
        </div>
      </section>

      {/* Full-Width Source List & Action Footer */}
      <section
        aria-labelledby="source-list-heading"
        className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-divider">
          <h2
            id="source-list-heading"
            className="text-[20px] leading-[28px] font-bold text-ink"
          >
            Uploaded source status ({fileSources.length}{' '}
            {fileSources.length === 1 ? 'file' : 'files'})
          </h2>
          <span className="text-[13px] leading-[18px] text-secondary-text">
            {parsedCount} parsed ·{' '}
            {unreadableSources.length > 0
              ? `${unreadableSources.length} unreadable file${unreadableSources.length === 1 ? '' : 's'} requires attention or removal`
              : 'All uploaded files readable'}
          </span>
        </div>

        {fileSources.length === 0 ? (
          <div className="py-6 text-center text-[14px] text-secondary-text bg-canvas rounded-[6px] border border-divider">
            No files uploaded yet. Select files above, drop documents into the upload zone, or paste discovery context.
          </div>
        ) : (
          <ul className="divide-y divide-divider">
            {fileSources.map((src) => {
              const isBad =
                src.status === 'unreadable' || src.status === 'excluded';
              return (
                <li
                  key={src.id}
                  className={`py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    isBad ? 'bg-critical/45 px-4 rounded-[6px] my-1' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {isBad ? (
                      <AlertCircle
                        className="w-5 h-5 text-on-critical shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className="w-5 h-5 text-on-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-[14px] leading-[20px] font-semibold break-words ${
                          isBad ? 'text-on-critical' : 'text-ink'
                        }`}
                      >
                        {src.filename}
                      </p>
                      <p
                        className={`text-[13px] leading-[18px] mt-0.5 ${
                          isBad ? 'text-on-critical' : 'text-secondary-text'
                        }`}
                      >
                        {formatBytes(src.sizeBytes)} · {src.statusMessage}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isBad ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReplacingId(src.id);
                            replaceInputRef.current?.click();
                          }}
                          className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-[6px] bg-surface border border-on-critical text-on-critical text-[13px] font-semibold hover:bg-critical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          Replace file
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSource(src.id)}
                          className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-[6px] bg-surface border border-control-border text-ink text-[13px] font-semibold hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-on-success px-2.5 py-1 rounded-[4px] bg-success">
                          Parsed
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${src.filename}`}
                          onClick={() => onRemoveSource(src.id)}
                          className="inline-flex items-center justify-center w-10 h-10 rounded-[6px] text-secondary-text hover:text-on-critical hover:bg-critical/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Unreadable exclusion disclosure */}
        {unreadableSources.length > 0 && (
          <div
            role="status"
            className="p-4 rounded-[6px] bg-caution border border-on-caution/30 text-on-caution flex items-start gap-3"
          >
            <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-[13px] leading-[18px]">
              <p className="font-semibold">
                Excluded unreadable {unreadableSources.length === 1 ? 'file' : 'files'}:{' '}
                {unreadableSources.map((s) => s.filename).join(', ')}
              </p>
              <p className="mt-0.5">
                If you proceed without replacing or removing {unreadableSources.length === 1 ? 'this file' : 'these files'}, {unreadableSources.length === 1 ? 'it' : 'they'} will be excluded from fact extraction while your other inputs are preserved.
              </p>
            </div>
          </div>
        )}

        {/* Error alert */}
        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-[6px] bg-critical border border-on-critical/30 text-on-critical flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-[14px] leading-[20px] font-semibold">{errorMessage}</p>
          </div>
        )}

        {/* Layout-matched loading state during extraction */}
        {isAnalyzing && (
          <div
            aria-live="polite"
            className="p-4 rounded-[6px] bg-info border border-primary/25 text-on-info flex flex-col gap-2"
          >
            <p className="text-[14px] font-semibold">
              Extracting cited requirements, shipment volumes, and weight distributions...
            </p>
            <div className="h-2 w-full rounded-[4px] bg-primary/15 overflow-hidden">
              <div className="h-full w-2/3 bg-primary rounded-[4px]" />
            </div>
          </div>
        )}

        {/* Action Footer */}
        <div className="pt-4 border-t border-divider flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2 text-secondary-text">
            <Info className="w-4 h-4 text-deep-orange shrink-0 mt-0.5" aria-hidden="true" />
            <span className="text-[13px] leading-[18px]">
              Minimum required: at least 1 readable document or non-empty pasted note.
            </span>
          </div>

          <button
            type="button"
            disabled={!hasUsableInput || isAnalyzing || isUploading}
            onClick={onAnalyze}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-[6px] bg-primary text-white text-[14px] font-semibold hover:bg-primary-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
          >
            <span>{isAnalyzing ? 'Analyzing opportunity...' : 'Analyze opportunity'}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
