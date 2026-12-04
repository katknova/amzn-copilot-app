import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Download,
  Euro,
  PackageCheck,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { FleetStripIllustration } from './LogisticsIllustration';
import { OpportunitySession, ScenarioId } from '../types/copilot';

interface ProposalPreviewViewProps {
  session: OpportunitySession;
  onUpdateConfig: (cfg: {
    selectedScenarioId?: ScenarioId;
    rateMode?: 'omit' | 'include';
  }) => Promise<void>;
  onBackToReport: () => void;
  onDownloadProposalPdf: () => void;
}

export function ProposalPreviewView({
  session,
  onUpdateConfig,
  onBackToReport,
  onDownloadProposalPdf,
}: ProposalPreviewViewProps) {
  const analysis = session.analysis;

  if (!analysis) {
    return (
      <div className="bg-surface border border-divider rounded-[8px] p-8 text-center">
        <h1 className="text-[20px] font-bold text-ink">
          Proposal preview unavailable
        </h1>
        <p className="text-[14px] text-secondary-text mt-2">
          Generate the internal report first to preview and export a customer proposal.
        </p>
      </div>
    );
  }

  const draft = analysis.proposalDraft;
  const { selectedScenarioId, rateMode } = session.proposalConfig;
  const selectedScenario =
    analysis.pricingScenarios.find((s) => s.id === selectedScenarioId) ||
    analysis.pricingScenarios.find((s) => s.feasible) ||
    analysis.pricingScenarios[1];

  const anyFeasible = analysis.pricingScenarios.some(
    (s) => s.feasible && s.quoteBands.some((qb) => qb.rateEur !== null)
  );
  const showRates =
    rateMode === 'include' &&
    Boolean(selectedScenario && selectedScenario.feasible && anyFeasible);

  return (
    <div className="flex flex-col gap-6">
      {/* Page Title */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-divider">
        <div>
          <h1 className="text-[28px] leading-[36px] font-bold text-ink">
            Customer proposal preview — {session.accountName}
          </h1>
          <p className="text-[13px] leading-[18px] text-secondary-text mt-1">
            Internal scoring, margins, win probability, and negotiation tactics are excluded from this customer document.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToReport}
          className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-[6px] bg-surface border border-primary text-primary text-[14px] font-semibold hover:bg-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to internal report</span>
        </button>
      </section>

      {/* 7:5 Desktop Configuration Row */}
      <section
        aria-label="Proposal configuration"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4"
      >
        {/* Left 7 cols: Pricing scenario selection */}
        <div className="lg:col-span-7 bg-surface border border-divider rounded-[8px] p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-deep-orange" aria-hidden="true" />
            <h2 className="text-[16px] leading-[24px] font-semibold text-ink">
              Pricing scenario
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {analysis.pricingScenarios.map((sc) => {
              const isSelected = selectedScenario?.id === sc.id;
              const disabled = !sc.feasible;

              return (
                <label
                  key={sc.id}
                  className={`flex items-start gap-2.5 p-3 rounded-[6px] border ${
                    disabled
                      ? 'border-divider bg-canvas opacity-80 cursor-not-allowed'
                      : isSelected
                      ? 'border-primary bg-info/45 cursor-pointer'
                      : 'border-divider hover:border-control-border cursor-pointer'
                  }`}
                >
                  <input
                    type="radio"
                    name="proposal-scenario"
                    value={sc.id}
                    checked={isSelected}
                    disabled={disabled}
                    onChange={() => onUpdateConfig({ selectedScenarioId: sc.id })}
                    className="mt-1 text-primary focus:ring-primary"
                  />
                  <span className="flex flex-col gap-0.5 min-w-0">
                    <span
                      className={`text-[14px] font-semibold ${
                        disabled ? 'text-secondary-text' : 'text-ink'
                      }`}
                    >
                      {sc.name}
                      {sc.id === 'balanced' && sc.feasible ? ' (Recommended)' : ''}
                    </span>
                    <span
                      className={`text-[12px] leading-[16px] ${
                        disabled ? 'text-on-critical font-semibold' : 'text-secondary-text'
                      }`}
                    >
                      {disabled
                        ? sc.infeasibleReason || 'Unavailable in customer proposal'
                        : sc.subtitle}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Right 5 cols: Rate inclusion toggle (defaults to Omit) */}
        <div className="lg:col-span-5 bg-surface border border-divider rounded-[8px] p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-primary" aria-hidden="true" />
            <h2 className="text-[16px] leading-[24px] font-semibold text-ink">
              Rate inclusion
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            <label
              className={`flex items-start gap-2.5 p-2.5 rounded-[6px] border cursor-pointer ${
                rateMode === 'omit'
                  ? 'border-primary bg-info/40'
                  : 'border-divider hover:border-control-border'
              }`}
            >
              <input
                type="radio"
                name="proposal-rate-mode"
                value="omit"
                checked={rateMode === 'omit'}
                onChange={() => onUpdateConfig({ rateMode: 'omit' })}
                className="mt-1 text-primary focus:ring-primary"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-[14px] font-semibold text-ink">
                  Omit rates pending confirmation
                </span>
                <span className="text-[12px] leading-[16px] text-secondary-text">
                  Default safe option — withholds rate card until shipment mix and SLA terms are confirmed.
                </span>
              </span>
            </label>

            <label
              className={`flex items-start gap-2.5 p-2.5 rounded-[6px] border ${
                !anyFeasible
                  ? 'border-divider bg-canvas opacity-70 cursor-not-allowed'
                  : rateMode === 'include'
                  ? 'border-primary bg-info/40 cursor-pointer'
                  : 'border-divider hover:border-control-border cursor-pointer'
              }`}
            >
              <input
                type="radio"
                name="proposal-rate-mode"
                value="include"
                disabled={!anyFeasible}
                checked={rateMode === 'include'}
                onChange={() => onUpdateConfig({ rateMode: 'include' })}
                className="mt-1 text-primary focus:ring-primary"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-[14px] font-semibold text-ink">
                  Include indicative rates
                </span>
                <span className="text-[12px] leading-[16px] text-secondary-text">
                  {anyFeasible
                    ? 'Displays qualified EUR excl. VAT rates for supported quote weight bands.'
                    : 'Disabled — no feasible scenario rates are available from current inputs.'}
                </span>
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* Mobile/narrow guardrails & download action near preview */}
      <section className="lg:hidden bg-surface border border-divider rounded-[8px] p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2 text-ink">
          <ShieldCheck className="w-4 h-4 text-primary" aria-hidden="true" />
          <span className="text-[14px] font-semibold">Customer-facing checks</span>
        </div>
        <ul className="text-[13px] text-secondary-text flex flex-col gap-1">
          {draft.customerGuardrails.map((g, i) => (
            <li key={i}>· {g}</li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onDownloadProposalPdf}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[6px] bg-amazon-orange text-ink text-[14px] font-semibold hover:bg-amazon-orange/90"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Download proposal PDF</span>
        </button>
      </section>

      {/* Single A4 Customer-Facing Document Preview */}
      <article
        aria-label="A4 Customer Proposal Preview"
        className="bg-surface border border-control-border/70 rounded-[8px] overflow-hidden shadow-md flex flex-col max-w-[960px]"
      >
        {/* Illustrative Fleet Strip + Separate Navy Title Band */}
        <div>
          <FleetStripIllustration />
          <div className="bg-shell text-white px-6 lg:px-8 py-5 border-t-4 border-amazon-orange flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold tracking-wide text-amazon-orange">
                AMAZON SHIPPING · COMMERCIAL PROPOSAL
              </span>
              <h2 className="text-[20px] leading-[28px] font-bold text-white">
                {draft.headline}
              </h2>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-[4px] bg-surface text-deep-orange border border-amazon-orange text-[12px] font-semibold whitespace-nowrap shrink-0 self-start sm:self-center">
              DRAFT — INDICATIVE ONLY
            </span>
          </div>
        </div>

        <div className="p-6 lg:p-8 flex flex-col gap-6">
          {/* 1. Value Proposition & Verified Capabilities */}
          <section className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-[6px] bg-amazon-orange/15 text-deep-orange flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-[16px] leading-[24px] font-semibold text-ink">
                1. Value proposition and verified capabilities
              </h3>
              <p className="text-[14px] leading-[20px] text-ink max-w-[65ch]">
                {draft.valueProposition}
              </p>
              {draft.verifiedCapabilities.length > 0 && (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[13px] leading-[18px] text-on-success">
                  {draft.verifiedCapabilities.map((cap, idx) => (
                    <li
                      key={idx}
                      className="p-2.5 rounded-[4px] bg-success/55 border border-on-success/20"
                    >
                      {cap}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* 2. Proposed Scope & Exclusions */}
          <section className="flex items-start gap-4 pt-5 border-t border-divider">
            <div className="w-9 h-9 rounded-[6px] bg-info text-primary flex items-center justify-center shrink-0">
              <PackageCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-[16px] leading-[24px] font-semibold text-ink">
                2. Proposed scope and service boundaries
              </h3>
              <p className="text-[14px] leading-[20px] text-ink max-w-[65ch]">
                {draft.proposedScope}
              </p>
              <p className="text-[13px] leading-[18px] text-secondary-text">
                <strong>Out of scope:</strong> {draft.exclusionsSummary}
              </p>
            </div>
          </section>

          {/* 3. Pricing Approach (Omitted vs Qualified Indicative Rates) */}
          <section className="flex items-start gap-4 pt-5 border-t border-divider">
            <div className="w-9 h-9 rounded-[6px] bg-success text-on-success flex items-center justify-center shrink-0">
              <Euro className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-3">
              {showRates && selectedScenario ? (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-[16px] leading-[24px] font-semibold text-ink">
                      3. Indicative pricing ({selectedScenario.name} option — EUR excluding VAT)
                    </h3>
                    <span className="text-[13px] font-semibold text-deep-orange">
                      {analysis.isProvisional
                        ? 'Provisional — subject to confirmed shipment mix'
                        : 'Indicative — non-binding commercial schedule'}
                    </span>
                  </div>

                  <p className="text-[14px] leading-[20px] text-ink max-w-[65ch]">
                    {draft.pricingApproachIncluded}
                  </p>

                  <div className="overflow-x-auto border border-divider rounded-[6px]">
                    <table className="w-full border-collapse text-left min-w-[520px]">
                      <thead>
                        <tr className="bg-canvas border-b border-divider text-[13px] font-semibold text-secondary-text">
                          <th scope="col" className="py-2.5 px-4">Quote weight band</th>
                          <th scope="col" className="py-2.5 px-4 text-right">
                            Indicative rate (EUR excl. VAT)
                          </th>
                          <th scope="col" className="py-2.5 px-4">Qualification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-divider text-[14px] leading-[20px]">
                        {selectedScenario.quoteBands.map((qb) => (
                          <tr key={qb.bandLabel}>
                            <td className="py-2.5 px-4 font-semibold text-ink">
                              {qb.bandLabel}
                            </td>
                            <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-ink">
                              {qb.rateEur !== null ? `€${qb.rateEur.toFixed(2)}` : 'Pending confirmation'}
                            </td>
                            <td className="py-2.5 px-4 text-[13px] text-secondary-text">
                              {qb.rateEur !== null
                                ? analysis.isProvisional
                                  ? 'Provisional — subject to confirmed shipment weight mix'
                                  : 'Indicative rate excl. VAT, subject to standard 2-attempt SLA'
                                : qb.note || 'Awaiting confirmed band allocation'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[13px] leading-[18px] text-secondary-text">
                    Rates are indicative in EUR excluding VAT. Balearic Islands regional pricing and optional verification services (Signature on Delivery and OTP) are scoped per confirmed shipment profile.
                  </p>
                </>
              ) : (
                <>
                  <h3 className="text-[16px] leading-[24px] font-semibold text-ink">
                    3. Pricing approach (rates omitted pending confirmation)
                  </h3>
                  <p className="text-[14px] leading-[20px] text-secondary-text max-w-[65ch]">
                    {draft.pricingApproachOmitted ||
                      'Binding EUR parcel rates excluding VAT will be issued once final weight-band distribution, regional volume shares, and standard 2-attempt delivery terms are confirmed.'}
                  </p>
                </>
              )}
            </div>
          </section>

          {/* 4. Technology, Implementation & Differentiators */}
          <section className="flex items-start gap-4 pt-5 border-t border-divider">
            <div className="w-9 h-9 rounded-[6px] bg-canvas border border-divider text-primary flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-[16px] leading-[24px] font-semibold text-ink">
                4. Technology, implementation &amp; key differentiators
              </h3>
              <p className="text-[14px] leading-[20px] text-ink max-w-[65ch]">
                {draft.technologySummary}
              </p>
              <p className="text-[14px] leading-[20px] text-ink max-w-[65ch]">
                {draft.implementationPlan}
              </p>
              {(draft.differentiators.length > 0 || draft.supportingEvidence.length > 0) && (
                <ul className="list-disc pl-5 text-[13px] leading-[18px] text-secondary-text flex flex-col gap-1 pt-1">
                  {draft.differentiators.map((d, i) => (
                    <li key={`diff-${i}`}>{d}</li>
                  ))}
                  {draft.supportingEvidence.map((e, i) => (
                    <li key={`ev-${i}`}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </article>
    </div>
  );
}
