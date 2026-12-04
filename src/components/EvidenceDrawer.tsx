import { useEffect, useRef } from 'react';
import { X, FileText, Info } from 'lucide-react';
import { CitationRef } from '../types/copilot';

interface EvidenceDrawerProps {
  citation: CitationRef | null;
  onClose: () => void;
}

export function EvidenceDrawer({ citation, onClose }: EvidenceDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!citation) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [citation, onClose]);

  if (!citation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/40"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="evidence-panel-title"
        className="w-full sm:w-[440px] max-w-full h-full bg-surface border-l border-divider shadow-xl flex flex-col justify-between overflow-y-auto transition-transform duration-220"
      >
        <div>
          <header className="bg-shell text-white px-6 py-4 border-b-4 border-amazon-orange flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[13px] text-white/75">Cited source evidence</p>
              <h2
                id="evidence-panel-title"
                className="text-[16px] font-semibold text-white truncate"
              >
                {citation.location}
              </h2>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close evidence panel"
              className="inline-flex items-center justify-center w-10 h-10 rounded-[6px] text-white hover:text-amazon-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange focus-visible:ring-offset-2 focus-visible:ring-offset-shell shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </header>

          <div className="p-6 flex flex-col gap-5">
            <div className="flex items-start gap-3 pb-4 border-b border-divider">
              <FileText className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[13px] text-secondary-text">Source document</p>
                <p className="text-[14px] font-semibold text-ink break-words">
                  {citation.filename}
                </p>
                <p className="text-[13px] text-secondary-text mt-1">
                  Location: <span className="font-semibold text-ink">{citation.location}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-[13px] font-semibold text-secondary-text">
                Relevant source excerpt
              </p>
              <blockquote className="p-4 rounded-[8px] bg-canvas border border-divider text-[14px] leading-[20px] text-ink">
                {citation.excerpt || 'No verbatim excerpt recorded for this reference.'}
              </blockquote>
            </div>

            {citation.assumption && (
              <div className="p-4 rounded-[8px] bg-caution border border-on-caution/30 text-on-caution flex items-start gap-3">
                <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-[13px] font-semibold">Assumption applied</p>
                  <p className="text-[14px] leading-[20px] mt-1">{citation.assumption}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        <footer className="p-6 border-t border-divider bg-canvas flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-[6px] bg-primary text-white text-[14px] font-semibold hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Done
          </button>
        </footer>
      </aside>
    </div>
  );
}
