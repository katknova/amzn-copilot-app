import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  Euro,
  Files,
  FileText,
  Handshake,
  History,
  Home,
  Info,
  ListChecks,
  Package,
  Repeat,
  ShieldCheck,
  Star,
  Target,
  TrendingUp,
  Truck,
  XCircle,
} from 'lucide-react';
import { CitationRef, OpportunitySession } from '../types/copilot';
import { getPursuitRating, pursuitRatingScale } from '../utils/pursuitRating';

const criterionIcons = {
  service: Package,
  operations: Truck,
  pricing: Euro,
  commercial: Handshake,
  'follow-up': ClipboardCheck,
};

interface InternalReportViewProps {
  session: OpportunitySession;
  onInspectCitation: (citation: CitationRef, triggerEl: HTMLElement) => void;
  onReturnToReview: () => void;
  onCreateProposal: () => void;
  onDownloadReportPdf: () => void;
}

export function InternalReportView({
  session,
  onInspectCitation,
  onReturnToReview,
  onCreateProposal,
  onDownloadReportPdf,
}: InternalReportViewProps) {
  const [costBasisExpanded, setCostBasisExpanded] = useState(false);
  const analysis = session.analysis;

  if (!analysis) {
    return (
      <div className="bg-surface border border-divider rounded-[8px] p-8 text-center">
        <h1 className="text-[20px] font-bold text-ink">
          Internal report not yet generated
        </h1>
        <p className="text-[14px] text-secondary-text mt-2">
          Complete intake or resolve data review to view recommendations and pricing scenarios.
        </p>
      </div>
    );
  }

  const verdictStyle =
    analysis.verdict === 'Pursue'
      ? {
          bg: 'bg-success',
          text: 'text-on-success',
          border: 'border-on-success/30',
          Icon: CheckCircle2,
        }
      : analysis.verdict === 'Pass'
      ? {
          bg: 'bg-critical',
          text: 'text-on-critical',
          border: 'border-on-critical/30',
          Icon: XCircle,
        }
      : {
          bg: 'bg-caution',
          text: 'text-on-caution',
          border: 'border-on-caution/30',
          Icon: AlertTriangle,
        };

  const VerdictIcon = verdictStyle.Icon;

  const quoteBands = ['0–2 kg', '2–5 kg', '5–10 kg', '10–15 kg'];
  const scorePct = analysis.attractivenessScore ?? 0;
  const winPct = analysis.winProbability ?? 0;
  const pursuitRating = getPursuitRating(analysis);

  return (
    <div className="flex flex-col gap-8">
      {/* Executive War Room Opening: Verdict Banner */}
      <section
        id="verdict"
        aria-labelledby="report-page-title"
        className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`w-12 h-12 rounded-full ${verdictStyle.bg} ${verdictStyle.text} flex items-center justify-center shrink-0`}
            >
              <VerdictIcon className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <h1
                  id="report-page-title"
                  className="text-[28px] leading-[36px] font-bold text-ink"
                >
                  {session.accountName || 'Opportunity Assessment'}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] border ${verdictStyle.bg} ${verdictStyle.text} ${verdictStyle.border} text-[14px] font-semibold`}
                >
                  <VerdictIcon className="w-4 h-4" aria-hidden="true" />
                  <span>{analysis.verdict}</span>
                </span>
              </div>
              <p className="text-[14px] leading-[20px] text-secondary-text max-w-[65ch]">
                {analysis.verdictRationale}
              </p>
            </div>
          </div>

          {/* Mobile/narrow action buttons (desktop uses sidebar) */}
          <div className="flex lg:hidden flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onCreateProposal}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[6px] bg-primary text-white text-[14px] font-semibold hover:bg-primary-hover"
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              <span>Create proposal</span>
            </button>
            <button
              type="button"
              onClick={onDownloadReportPdf}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[6px] bg-surface border border-primary text-primary text-[14px] font-semibold hover:bg-info"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download report PDF</span>
            </button>
          </div>
        </div>

        {/* Provisional / Synopsis Callout */}
        {(analysis.isProvisional || analysis.acceptedAssumptions.length > 0) && (
          <div
            role="status"
            className="bg-caution border border-on-caution/30 rounded-[6px] p-4 text-on-caution flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-[13px] leading-[18px]">
                <p className="font-semibold">
                  {analysis.synopsisBasisLabel
                    ? `Synopsis-based estimates active (${analysis.synopsisBasisLabel})`
                    : 'Provisional estimates active — unconfirmed review assumptions applied'}
                </p>
                {analysis.acceptedAssumptions.length > 0 && (
                  <ul className="list-disc pl-4 mt-1 flex flex-col gap-0.5">
                    {analysis.acceptedAssumptions.map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            {session.dataIssues.length > 0 && (
              <button
                type="button"
                onClick={onReturnToReview}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-[6px] bg-surface border border-on-caution/40 text-on-caution text-[13px] font-semibold hover:bg-caution/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Return to data review</span>
              </button>
            )}
          </div>
        )}

        {/* Section Jump Links within Report */}
        <nav
          aria-label="Report sections"
          className="pt-3 border-t border-divider flex flex-wrap items-center gap-4 text-[13px] font-semibold"
        >
          <span className="text-secondary-text">Jump to:</span>
          <a href="#pursuit-rating" className="text-primary hover:underline">
            Pursuit rating
          </a>
          <a href="#summary-charts" className="text-primary hover:underline">
            Decision summary
          </a>
          <a href="#capability-grid" className="text-primary hover:underline">
            Capabilities &amp; actions
          </a>
          <a href="#service-fit" className="text-primary hover:underline">
            Service fit
          </a>
          <a href="#pricing-matrix" className="text-primary hover:underline">
            Pricing scenarios
          </a>
          <a href="#risks-playbook" className="text-primary hover:underline">
            Risks &amp; negotiation
          </a>
          <a href="#comparables" className="text-primary hover:underline">
            Historical comparables
          </a>
          <a href="#source-register" className="text-primary hover:underline">
            Source register
          </a>
        </nav>
      </section>

      <section
        id="pursuit-rating"
        aria-labelledby="pursuit-rating-title"
        className="rounded-[8px] border border-divider bg-surface p-5 sm:p-6 scroll-mt-4"
      >
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div className="max-w-[65ch]">
            <h2 id="pursuit-rating-title" className="flex items-center gap-2 text-[20px] leading-7 font-bold text-ink">
              <Target className="size-5 shrink-0 text-primary" aria-hidden="true" />
              Pursuit rating
            </h2>
            <p className="mt-2 text-[14px] leading-5 text-secondary-text">{pursuitRating.rationale}</p>
            <details className="mt-2 text-[13px] text-secondary-text">
              <summary className="w-fit cursor-pointer font-semibold text-primary">View rating scale</summary>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {pursuitRatingScale.map((level) => <li key={level}>{level}</li>)}
              </ul>
            </details>
          </div>
          <div className="flex w-fit shrink-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-[6px] border border-divider bg-canvas px-4 py-2">
            <p className="text-[26px] font-bold tabular-nums text-ink">
              {pursuitRating.score}<span className="text-[16px] font-medium text-secondary-text"> / 5</span>
            </p>
            <div className="flex gap-1" aria-hidden="true">
              {pursuitRatingScale.map((level, index) => (
                <Star
                  key={level}
                  className={index < pursuitRating.score ? 'size-4 fill-current text-primary' : 'size-4 text-secondary-text'}
                />
              ))}
            </div>
          </div>
        </div>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {pursuitRating.criteria.map((criterion) => {
            const Icon = criterionIcons[criterion.id];
            return (
              <li key={criterion.id} className="flex min-w-0 items-start gap-3 rounded-[6px] border border-divider bg-canvas p-3.5 sm:last:col-span-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-info text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-[14px] font-semibold text-ink">{criterion.label}</h3>
                  <p className="mt-1 text-[13px] leading-5 text-secondary-text">{criterion.detail}</p>
                  <a href={`#${criterion.section}`} className="mt-1 inline-block text-[13px] font-semibold text-primary hover:underline">
                    {criterion.link}
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Grouped Decision Summary Charts */}
      <section
        id="summary-charts"
        aria-label="Decision summary charts"
        className="grid grid-cols-1 md:grid-cols-3 gap-6"
      >
        {/* Chart 1: Neutral Score & Win Probability */}
        <article className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] leading-[24px] font-semibold text-ink">
              <ChartNoAxesCombined className="size-5 shrink-0 text-primary" aria-hidden="true" />
              Deal attractiveness &amp; win estimate
            </h2>
            <p className="text-[13px] leading-[18px] text-secondary-text mt-0.5">
              Neutral scales separate from Pursue/Pass verdict
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 items-center">
            <div className="flex flex-col items-center gap-1.5">
              {analysis.attractivenessScore !== null ? (
                <svg
                  viewBox="0 0 100 100"
                  className="w-24 h-24"
                  role="img"
                  aria-label={`Opportunity attractiveness score ${analysis.attractivenessScore} out of 100`}
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#D8E2EC"
                    strokeWidth="9"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#455A70"
                    strokeWidth="9"
                    strokeDasharray={`${Math.round((scorePct / 100) * 239)} 239`}
                    strokeLinecap="round"
                    transform="rotate(-90 50 50)"
                  />
                  <text
                    x="50"
                    y="55"
                    textAnchor="middle"
                    fill="#172B3F"
                    fontSize="20"
                    fontWeight="700"
                  >
                    {analysis.attractivenessScore}
                  </text>
                </svg>
              ) : (
                <div className="w-24 h-24 rounded-full border-4 border-divider flex items-center justify-center text-[13px] font-semibold text-secondary-text text-center px-2">
                  Unavailable
                </div>
              )}
              <span className="text-[13px] font-semibold text-secondary-text text-center">
                Score / 100
              </span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              {analysis.winProbability !== null ? (
                <svg
                  viewBox="0 0 100 100"
                  className="w-24 h-24"
                  role="img"
                  aria-label={`Estimated win probability ${analysis.winProbability} percent`}
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#D8E2EC"
                    strokeWidth="9"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#0057A8"
                    strokeWidth="9"
                    strokeDasharray={`${Math.round((winPct / 100) * 239)} 239`}
                    strokeLinecap="round"
                    transform="rotate(-90 50 50)"
                  />
                  <text
                    x="50"
                    y="55"
                    textAnchor="middle"
                    fill="#172B3F"
                    fontSize="19"
                    fontWeight="700"
                  >
                    {analysis.winProbability}%
                  </text>
                </svg>
              ) : (
                <div className="w-24 h-24 rounded-full border-4 border-divider flex items-center justify-center text-[13px] font-semibold text-secondary-text text-center px-2">
                  Unavailable
                </div>
              )}
              <span className="text-[13px] font-semibold text-secondary-text text-center">
                Win probability
              </span>
            </div>
          </div>

          <div className="text-[13px] leading-[18px] text-secondary-text pt-2 border-t border-divider">
            <a href="#comparables" className="text-primary font-semibold hover:underline">
              Grounded in {analysis.comparables.length} historical comparables
            </a>
            {analysis.isProvisional && ' · Reduced confidence due to provisional inputs'}
          </div>
        </article>

        {/* Chart 2: Daily Volume Split */}
        <article className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[16px] leading-[24px] font-semibold text-ink">
                <Package className="size-5 shrink-0 text-primary" aria-hidden="true" />
                Daily parcel split
              </h2>
              <p className="text-[13px] leading-[18px] text-secondary-text mt-0.5">
                {analysis.isProvisional
                  ? 'Provisional estimate · Common declared basis'
                  : 'Common declared-volume basis'}
              </p>
            </div>
            {analysis.isProvisional && (
              <span className="text-[12px] font-semibold px-2 py-0.5 rounded-[4px] bg-caution text-on-caution">
                Provisional
              </span>
            )}
          </div>

          {analysis.volumeSummary.dailyServiceableParcels !== null &&
          analysis.volumeSummary.dailyDeclaredParcels !== null ? (
            <>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-[28px] leading-[36px] font-bold text-ink">
                  {analysis.volumeSummary.dailyServiceableParcels.toLocaleString('en-US')}
                </span>
                <span className="text-[13px] text-secondary-text">
                  of {analysis.volumeSummary.dailyDeclaredParcels.toLocaleString('en-US')}/day declared
                </span>
              </div>

              <svg
                viewBox="0 0 300 32"
                className="w-full h-8"
                role="img"
                aria-label={`${analysis.volumeSummary.serviceableSharePct}% serviceable volume, ${(
                  100 - (analysis.volumeSummary.serviceableSharePct || 0)
                ).toFixed(1)}% excluded`}
              >
                <rect
                  x="0"
                  y="4"
                  width={Math.max(
                    8,
                    Math.round(((analysis.volumeSummary.serviceableSharePct || 0) / 100) * 300)
                  )}
                  height="24"
                  rx="4"
                  fill="#0057A8"
                />
                <rect
                  x={Math.round(((analysis.volumeSummary.serviceableSharePct || 0) / 100) * 300) + 2}
                  y="4"
                  width={Math.max(
                    0,
                    300 - Math.round(((analysis.volumeSummary.serviceableSharePct || 0) / 100) * 300) - 2
                  )}
                  height="24"
                  rx="4"
                  fill="#A12723"
                />
              </svg>

              <div className="flex items-center justify-between text-[13px] tabular-nums">
                <span className="font-semibold text-ink">
                  {analysis.volumeSummary.serviceableSharePct}% Serviceable
                </span>
                <span className="font-semibold text-on-critical">
                  {(100 - (analysis.volumeSummary.serviceableSharePct || 0)).toFixed(1)}% Excluded
                </span>
              </div>
            </>
          ) : (
            <div className="py-6 text-[14px] text-secondary-text">
              Unavailable — declared volume was not provided.
            </div>
          )}

          <p className="text-[13px] leading-[18px] text-secondary-text pt-2 border-t border-divider">
            {analysis.volumeSummary.volumeBasisLabel}
          </p>
        </article>

        {/* Chart 3: Post-Rounding Scenario Margins vs 13% Floor & 21% Target */}
        <article className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] leading-[24px] font-semibold text-ink">
              <Euro className="size-5 shrink-0 text-primary" aria-hidden="true" />
              Post-rounding margin vs. thresholds
            </h2>
            <p className="text-[13px] leading-[18px] text-secondary-text mt-0.5">
              13% floor · 21% target · &lt;9% automatic no-go
            </p>
          </div>

          {analysis.pricingScenarios.some((s) => s.postRoundingMarginPct !== null) ? (
            <svg
              viewBox="0 0 300 138"
              className="w-full h-[138px]"
              role="img"
              aria-label={analysis.pricingScenarios
                .map(
                  (s) =>
                    `${s.name}: ${
                      s.postRoundingMarginPct !== null
                        ? `${s.postRoundingMarginPct}%`
                        : 'Unavailable'
                    }`
                )
                .join(', ')}
            >
              {/* Scale 0% to 28% mapped from y=110 down to y=12 */}
              {/* 21% Target Line: y = 110 - (21/28)*98 = 36.5 */}
              <line
                x1="0"
                y1="36.5"
                x2="300"
                y2="36.5"
                stroke="#216241"
                strokeDasharray="4 3"
                strokeWidth="1.5"
              />
              <text
                x="296"
                y="32"
                textAnchor="end"
                fill="#216241"
                fontSize="10"
                fontWeight="600"
              >
                21% Target
              </text>

              {/* 13% Floor Line: y = 110 - (13/28)*98 = 64.5 */}
              <line
                x1="0"
                y1="64.5"
                x2="300"
                y2="64.5"
                stroke="#A12723"
                strokeDasharray="4 3"
                strokeWidth="1.5"
              />
              <text
                x="296"
                y="60"
                textAnchor="end"
                fill="#A12723"
                fontSize="10"
                fontWeight="600"
              >
                13% Floor
              </text>

              {analysis.pricingScenarios.map((sc, idx) => {
                const x = 22 + idx * 96;
                const val = sc.postRoundingMarginPct ?? 0;
                const clamped = Math.max(0, Math.min(28, val));
                const barH = (clamped / 28) * 98;
                const barY = 110 - barH;
                const fill = !sc.feasible
                  ? '#A12723'
                  : val >= 21
                  ? '#216241'
                  : '#0057A8';

                return (
                  <g key={sc.id}>
                    <rect
                      x={x}
                      y={barY}
                      width="52"
                      height={barH}
                      rx="4"
                      fill={fill}
                    />
                    <text
                      x={x + 26}
                      y={Math.max(12, barY - 4)}
                      textAnchor="middle"
                      fill="#172B3F"
                      fontSize="11"
                      fontWeight="700"
                    >
                      {sc.postRoundingMarginPct !== null
                        ? `${sc.postRoundingMarginPct.toFixed(1)}%`
                        : 'N/A'}
                    </text>
                    <text
                      x={x + 26}
                      y="128"
                      textAnchor="middle"
                      fill="#455A70"
                      fontSize="11"
                      fontWeight="600"
                    >
                      {sc.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <div className="py-6 text-[14px] text-secondary-text">
              Unavailable — missing volume or weight mix for margin calculation.
            </div>
          )}

          <p className="text-[13px] leading-[18px] text-secondary-text pt-2 border-t border-divider">
            <a href="#pricing-matrix" className="text-primary font-semibold hover:underline">
              Inspect full pricing matrix &amp; cost basis
            </a>
          </p>
        </article>
      </section>

      {/* Capability Overview & Priority Deal Actions */}
      <section
        id="capability-grid"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        <div className="lg:col-span-7 bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[20px] leading-[28px] font-bold text-ink">
              <Truck className="size-5 shrink-0 text-primary" aria-hidden="true" />
              Service capability overview
            </h2>
            <span className="text-[13px] text-secondary-text">
              {analysis.serviceFitRows.length} evaluated criteria
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {analysis.serviceFitRows.map((row, idx) => {
              const Icon =
                idx === 0
                  ? Home
                  : idx === 1
                  ? Calendar
                  : idx === 2
                  ? ShieldCheck
                  : idx === 3
                  ? Repeat
                  : idx === 4
                  ? TrendingUp
                  : AlertCircle;

              const badgeStyle =
                row.status === 'supported'
                  ? 'bg-canvas border-divider text-on-success'
                  : row.status === 'conditional' || row.status === 'unverified'
                  ? 'bg-caution/55 border-on-caution/30 text-on-caution'
                  : 'bg-critical/50 border-on-critical/30 text-on-critical';

              return (
                <div
                  key={row.id}
                  className={`border rounded-[6px] p-3.5 flex items-start gap-3 ${badgeStyle}`}
                >
                  <Icon className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-ink">{row.requirement}</p>
                    <p className="text-[13px] font-semibold mt-0.5 capitalize">
                      {row.status} · {row.amazonCapability}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div id="priority-actions" className="lg:col-span-5 bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4">
          <h2 className="flex items-center gap-2 text-[20px] leading-[28px] font-bold text-ink">
            <ListChecks className="size-5 shrink-0 text-primary" aria-hidden="true" />
            Priority deal actions
          </h2>
          <ol className="flex flex-col gap-2.5">
            {analysis.followUps.slice(0, 4).map((act) => (
              <li
                key={act.priority}
                className="p-3.5 rounded-[6px] bg-canvas border border-divider flex items-start gap-3"
              >
                <span className="w-6 h-6 rounded-[4px] bg-shell text-white text-[13px] font-bold flex items-center justify-center shrink-0">
                  {act.priority}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] leading-[20px] font-semibold text-ink">
                    {act.action}
                  </p>
                  <p className="text-[13px] leading-[18px] text-secondary-text mt-0.5">
                    Owner: {act.owner} · Due: {act.deadline}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Cited Service-Fit Assessment Table + Exclusion Breakdown */}
      <section
        id="service-fit"
        className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[20px] leading-[28px] font-bold text-ink">
            <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden="true" />
            Cited service-fit assessment
          </h2>
          <span className="text-[13px] text-secondary-text">
            {analysis.versions.capabilityRules}
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Service-fit assessment table"
          className="overflow-x-auto border border-divider rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <table className="w-full border-collapse text-left min-w-[720px]">
            <thead>
              <tr className="bg-canvas border-b border-divider text-[13px] font-semibold text-secondary-text">
                <th scope="col" className="py-3 px-4">Requirement</th>
                <th scope="col" className="py-3 px-4">Requested specification</th>
                <th scope="col" className="py-3 px-4">Amazon Shipping capability</th>
                <th scope="col" className="py-3 px-4">Status</th>
                <th scope="col" className="py-3 px-4">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider text-[14px] leading-[20px]">
              {analysis.serviceFitRows.map((row) => (
                <tr key={row.id}>
                  <td className="py-3 px-4 font-semibold text-ink">{row.requirement}</td>
                  <td className="py-3 px-4 text-ink">{row.requestedSpec}</td>
                  <td className="py-3 px-4 text-secondary-text">{row.amazonCapability}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-[4px] text-[13px] font-semibold capitalize ${
                        row.status === 'supported'
                          ? 'bg-success text-on-success'
                          : row.status === 'unsupported'
                          ? 'bg-critical text-on-critical'
                          : 'bg-caution text-on-caution'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-2">
                      {row.citations.map((cit, cIdx) => (
                        <button
                          key={`${row.id}-cit-${cIdx}`}
                          type="button"
                          onClick={(e) => onInspectCitation(cit, e.currentTarget)}
                          className="text-[13px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-[4px] whitespace-nowrap"
                        >
                          {cit.location}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Overlapping exclusions & volume note */}
        <div className="bg-canvas border border-divider rounded-[6px] p-4 flex flex-col gap-2">
          <p className="text-[14px] font-semibold text-ink">
            Exclusion &amp; overlapping-volume methodology
          </p>
          <p className="text-[13px] leading-[18px] text-secondary-text">
            {analysis.volumeSummary.overlappingExclusionsNote}
          </p>
          {analysis.volumeSummary.exclusionBreakdown.length > 0 && (
            <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-[13px] tabular-nums">
              {analysis.volumeSummary.exclusionBreakdown.map((ex, i) => (
                <li key={i} className="bg-surface border border-divider rounded-[4px] p-3">
                  <span className="font-semibold text-ink block">{ex.reason}</span>
                  <span className="text-secondary-text">
                    {ex.sharePct !== null ? `${ex.sharePct}% share` : 'Unknown'} ·{' '}
                    {ex.dailyParcels !== null
                      ? `${ex.dailyParcels.toLocaleString('en-US')}/day gross`
                      : 'Unavailable'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Weight Band Mapping + Complete 3-Scenario Pricing Matrix */}
      <section
        id="pricing-matrix"
        className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[20px] leading-[28px] font-bold text-ink">
              <Euro className="size-5 shrink-0 text-primary" aria-hidden="true" />
              Pricing scenarios comparison (EUR excluding VAT)
            </h2>
            <p className="text-[13px] text-secondary-text mt-0.5">
              Aggressive, Balanced, and Conservative tiers checked against 13% floor and 21% target after 2-decimal rounding
            </p>
          </div>
          <span className="text-[13px] text-secondary-text">
            {analysis.versions.pricingWorkbook}
          </span>
        </div>

        {/* Comparison Table */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Pricing scenario comparison table"
          className="overflow-x-auto border border-divider rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <table className="w-full border-collapse text-left min-w-[740px]">
            <thead>
              <tr className="bg-canvas border-b border-divider text-[13px] font-semibold text-secondary-text">
                <th scope="col" className="py-3 px-4 w-[240px]">Quote band / commercial check</th>
                {analysis.pricingScenarios.map((sc) => (
                  <th key={sc.id} scope="col" className="py-3 px-4 text-right">
                    <span className="text-ink font-bold block">{sc.name}</span>
                    <span className="text-[12px] font-normal text-secondary-text block">
                      {sc.feasible ? 'Feasible standard tier' : 'Infeasible'}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider text-[14px] leading-[20px]">
              {quoteBands.map((band) => (
                <tr key={band}>
                  <td className="py-3 px-4 font-semibold text-ink">{band} rate (EUR excl. VAT)</td>
                  {analysis.pricingScenarios.map((sc) => {
                    const qb = sc.quoteBands.find((q) => q.bandLabel === band);
                    return (
                      <td key={`${sc.id}-${band}`} className="py-3 px-4 text-right tabular-nums">
                        {qb && qb.rateEur !== null ? (
                          <div>
                            <span className="font-semibold text-ink">
                              €{qb.rateEur.toFixed(2)}
                            </span>
                            {qb.note && (
                              <span className="block text-[12px] text-secondary-text">
                                {qb.note}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[13px] text-secondary-text">
                            {qb?.note || 'Unavailable'}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}

              <tr className="bg-canvas/60">
                <td className="py-3 px-4 font-semibold text-ink">Blended deal unit rate</td>
                {analysis.pricingScenarios.map((sc) => (
                  <td key={`${sc.id}-blended`} className="py-3 px-4 text-right tabular-nums font-semibold">
                    {sc.blendedRateEur !== null ? `€${sc.blendedRateEur.toFixed(2)}` : 'Unavailable'}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-ink">Post-rounding margin %</td>
                {analysis.pricingScenarios.map((sc) => (
                  <td key={`${sc.id}-margin`} className="py-3 px-4 text-right tabular-nums">
                    {sc.postRoundingMarginPct !== null ? (
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-[4px] text-[13px] font-semibold ${
                          !sc.feasible
                            ? 'bg-critical text-on-critical'
                            : sc.postRoundingMarginPct >= 21
                            ? 'bg-success text-on-success'
                            : 'bg-info text-on-info'
                        }`}
                      >
                        {sc.postRoundingMarginPct.toFixed(2)}%
                      </span>
                    ) : (
                      <span className="text-secondary-text">Unavailable</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-ink">Margin threshold check</td>
                {analysis.pricingScenarios.map((sc) => (
                  <td key={`${sc.id}-status`} className="py-3 px-4 text-right text-[13px]">
                    {sc.feasible ? (
                      <span className="text-on-success font-semibold">
                        Clears 13% floor
                        {sc.postRoundingMarginPct !== null && sc.postRoundingMarginPct >= 21
                          ? ' & 21% target'
                          : ''}
                      </span>
                    ) : (
                      <span className="text-on-critical font-semibold">
                        {sc.infeasibleReason}
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-ink">Scenario rationale</td>
                {analysis.pricingScenarios.map((sc) => (
                  <td key={`${sc.id}-rat`} className="py-3 px-4 text-left text-[13px] text-secondary-text align-top">
                    {sc.rationale}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-ink">Negotiation guidance</td>
                {analysis.pricingScenarios.map((sc) => (
                  <td key={`${sc.id}-neg`} className="py-3 px-4 text-left text-[13px] text-ink align-top">
                    {sc.negotiationGuidance}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Weight Band Mapping Table (showing actual 8 bands -> 4 quote bands) */}
        {analysis.weightBandMapping.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-[16px] leading-[24px] font-semibold text-ink">
              Declared weight-band mapping to quote bands
            </h3>
            <div
              tabIndex={0}
              role="region"
              aria-label="Weight-band mapping table"
              className="overflow-x-auto border border-divider rounded-[6px]"
            >
              <table className="w-full border-collapse text-left min-w-[640px]">
                <thead>
                  <tr className="bg-canvas border-b border-divider text-[13px] font-semibold text-secondary-text">
                    <th scope="col" className="py-2.5 px-4">Source band</th>
                    <th scope="col" className="py-2.5 px-4 text-right">Reported %</th>
                    <th scope="col" className="py-2.5 px-4 text-right">Eligible mix %</th>
                    <th scope="col" className="py-2.5 px-4">Mapped quote band</th>
                    <th scope="col" className="py-2.5 px-4">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider text-[13px] leading-[18px] tabular-nums">
                  {analysis.weightBandMapping.map((wm, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-4 font-semibold text-ink">{wm.sourceBandLabel}</td>
                      <td className="py-2.5 px-4 text-right">
                        {wm.sourceSharePct !== null ? `${wm.sourceSharePct}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold">
                        {wm.status === 'excluded'
                          ? 'Excluded'
                          : wm.adjustedSharePct !== null
                          ? `${wm.adjustedSharePct}%`
                          : 'Unavailable'}
                      </td>
                      <td className="py-2.5 px-4">{wm.quoteBandLabel}</td>
                      <td className="py-2.5 px-4 text-secondary-text">{wm.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Expandable Cost Basis, Rounding Check & Assumptions */}
        <div className="border border-divider rounded-[6px]">
          <button
            type="button"
            aria-expanded={costBasisExpanded}
            onClick={() => setCostBasisExpanded((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 bg-canvas text-[14px] font-semibold text-ink hover:bg-canvas/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-[6px]"
          >
            <span>Cost basis, FX conversion (1 EUR = 1.16 USD), rounding check &amp; assumptions</span>
            {costBasisExpanded ? (
              <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
          </button>

          {costBasisExpanded && (
            <div className="p-4 flex flex-col gap-4 border-t border-divider">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[13px] tabular-nums">
                <div className="p-3 bg-canvas rounded-[4px] border border-divider">
                  <span className="text-secondary-text block">FX rate</span>
                  <span className="font-semibold text-ink">
                    1 EUR = {analysis.costBasis.fxRateUsdPerEur.toFixed(2)} USD
                  </span>
                </div>
                <div className="p-3 bg-canvas rounded-[4px] border border-divider">
                  <span className="text-secondary-text block">Balearic multiplier</span>
                  <span className="font-semibold text-ink">
                    {analysis.costBasis.balearicMultiplier}× on {analysis.costBasis.balearicSharePct}% share
                  </span>
                </div>
                <div className="p-3 bg-canvas rounded-[4px] border border-divider">
                  <span className="text-secondary-text block">SOD add-on</span>
                  <span className="font-semibold text-ink">
                    +€{analysis.costBasis.sodCostEur.toFixed(2)} × {analysis.costBasis.sodSharePct}%
                  </span>
                </div>
                <div className="p-3 bg-canvas rounded-[4px] border border-divider">
                  <span className="text-secondary-text block">OTP add-on</span>
                  <span className="font-semibold text-ink">
                    +€{analysis.costBasis.otpCostEur.toFixed(2)} × {analysis.costBasis.otpSharePct}%
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-divider rounded-[6px]">
                <table className="w-full border-collapse text-left min-w-[680px]">
                  <thead>
                    <tr className="bg-canvas border-b border-divider text-[12px] font-semibold text-secondary-text">
                      <th scope="col" className="py-2 px-3">Band</th>
                      <th scope="col" className="py-2 px-3 text-right">First-mile (USD)</th>
                      <th scope="col" className="py-2 px-3 text-right">Middle-mile (USD)</th>
                      <th scope="col" className="py-2 px-3 text-right">Home del. (USD)</th>
                      <th scope="col" className="py-2 px-3 text-right">Fixed (USD)</th>
                      <th scope="col" className="py-2 px-3 text-right">Geo-adj (EUR)</th>
                      <th scope="col" className="py-2 px-3 text-right">Add-ons (EUR)</th>
                      <th scope="col" className="py-2 px-3 text-right">Total cost (EUR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider text-[13px] tabular-nums">
                    {analysis.costBasis.costComponents.map((c) => (
                      <tr key={c.bandLabel}>
                        <td className="py-2 px-3 font-semibold text-ink">{c.bandLabel}</td>
                        <td className="py-2 px-3 text-right">${c.firstMileUsd.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">${c.middleMileUsd.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">${c.homeDeliveryUsd.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">${c.fixedUsd.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">€{c.geographyAdjustedEur.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">€{c.premiumAddOnEur.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right font-semibold text-ink">
                          €{c.totalCostEur.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-[13px] text-secondary-text">
                {analysis.costBasis.roundingCheckNote}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Risks + Positioning & Negotiation */}
      <section
        id="risks-playbook"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        <div className="lg:col-span-6 bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4">
          <h2 className="flex items-center gap-2 text-[20px] leading-[28px] font-bold text-ink">
            <AlertTriangle className="size-5 shrink-0 text-primary" aria-hidden="true" />
            Operational, commercial &amp; financial risks
          </h2>
          <div className="flex flex-col gap-3">
            {analysis.risks.map((risk) => (
              <div
                key={risk.id}
                className="p-4 rounded-[6px] bg-canvas border border-divider flex flex-col gap-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-on-critical">
                    {risk.category} · {risk.severity} severity
                  </span>
                  {risk.citations[0] && (
                    <button
                      type="button"
                      onClick={(e) => onInspectCitation(risk.citations[0], e.currentTarget)}
                      className="text-[13px] font-semibold text-primary hover:underline"
                    >
                      {risk.citations[0].location}
                    </button>
                  )}
                </div>
                <p className="text-[14px] font-semibold text-ink">{risk.title}</p>
                <p className="text-[13px] text-secondary-text">{risk.detail}</p>
                <p className="text-[13px] text-ink">
                  <strong>Mitigation:</strong> {risk.mitigation}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div id="negotiation-playbook" className="lg:col-span-6 bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4">
          <h2 className="flex items-center gap-2 text-[20px] leading-[28px] font-bold text-ink">
            <Handshake className="size-5 shrink-0 text-primary" aria-hidden="true" />
            Positioning &amp; negotiation playbook
          </h2>
          <div className="flex flex-col gap-3">
            {analysis.positioningAndNegotiation.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-[6px] bg-canvas border border-divider flex flex-col gap-1"
              >
                <p className="text-[14px] font-semibold text-ink">{item.theme}</p>
                <p className="text-[13px] leading-[18px] text-ink">{item.guidance}</p>
                <p className="text-[13px] leading-[18px] text-secondary-text">
                  Proof point: {item.proofPoint}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Historical Comparables & Win Drivers */}
      <section
        id="comparables"
        className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[20px] leading-[28px] font-bold text-ink">
              <History className="size-5 shrink-0 text-primary" aria-hidden="true" />
              Historical comparables &amp; win probability drivers
            </h2>
            <p className="text-[13px] text-secondary-text mt-0.5">
              Evaluation-time features only (Outcome label; Lost Reason &amp; Final Margin % excluded)
            </p>
          </div>
          <span className="text-[13px] text-secondary-text">
            {analysis.versions.historicalDataset}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {analysis.winProbabilityDrivers.map((drv, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-[6px] border ${
                drv.effect === 'positive'
                  ? 'bg-success/55 border-on-success/25 text-on-success'
                  : 'bg-caution/55 border-on-caution/25 text-on-caution'
              }`}
            >
              <p className="text-[13px] font-semibold">{drv.factor}</p>
              <p className="text-[13px] text-ink mt-1">{drv.detail}</p>
            </div>
          ))}
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Comparable historical opportunities table"
          className="overflow-x-auto border border-divider rounded-[6px]"
        >
          <table className="w-full border-collapse text-left min-w-[680px]">
            <thead>
              <tr className="bg-canvas border-b border-divider text-[13px] font-semibold text-secondary-text">
                <th scope="col" className="py-2.5 px-4">Opportunity ID</th>
                <th scope="col" className="py-2.5 px-4">Sector &amp; corridor</th>
                <th scope="col" className="py-2.5 px-4 text-right">Annual parcels</th>
                <th scope="col" className="py-2.5 px-4">Profile</th>
                <th scope="col" className="py-2.5 px-4">Outcome</th>
                <th scope="col" className="py-2.5 px-4">Key evaluation drivers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider text-[13px] leading-[18px]">
              {analysis.comparables.map((comp) => (
                <tr key={comp.oppId}>
                  <td className="py-2.5 px-4 font-semibold text-ink tabular-nums">
                    {comp.oppId} ({comp.similarityScore}% match)
                  </td>
                  <td className="py-2.5 px-4">
                    {comp.sector} · {comp.corridor}
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums">
                    {comp.annualParcels.toLocaleString('en-US')}
                  </td>
                  <td className="py-2.5 px-4 text-secondary-text">{comp.serviceFitSummary}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-[4px] font-semibold ${
                        comp.outcome === 'Won'
                          ? 'bg-success text-on-success'
                          : 'bg-critical text-on-critical'
                      }`}
                    >
                      {comp.outcome}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-secondary-text">{comp.drivers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Source Register */}
      <section
        id="source-register"
        className="bg-surface border border-divider rounded-[8px] p-6 flex flex-col gap-4"
      >
        <h2 className="flex items-center gap-2 text-[20px] leading-[28px] font-bold text-ink">
          <Files className="size-5 shrink-0 text-primary" aria-hidden="true" />
          Source register &amp; reference versions
        </h2>
        <div className="overflow-x-auto border border-divider rounded-[6px]">
          <table className="w-full border-collapse text-left min-w-[540px]">
            <thead>
              <tr className="bg-canvas border-b border-divider text-[13px] font-semibold text-secondary-text">
                <th scope="col" className="py-2.5 px-4">Source name</th>
                <th scope="col" className="py-2.5 px-4">Parsing state</th>
                <th scope="col" className="py-2.5 px-4 text-right">Locations</th>
                <th scope="col" className="py-2.5 px-4 text-right">Cited facts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider text-[13px] tabular-nums">
              {analysis.sourceRegister.map((src) => (
                <tr key={src.sourceId}>
                  <td className="py-2.5 px-4 font-semibold text-ink">{src.filename}</td>
                  <td className="py-2.5 px-4 capitalize">{src.status}</td>
                  <td className="py-2.5 px-4 text-right">{src.locationCount}</td>
                  <td className="py-2.5 px-4 text-right">{src.citedFactsCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[12px] text-secondary-text">
          Versions applied: {analysis.versions.capabilityRules} · {analysis.versions.pricingWorkbook} · {analysis.versions.historicalDataset}
        </p>
      </section>
    </div>
  );
}
