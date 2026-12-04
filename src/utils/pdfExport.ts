import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { OpportunitySession } from '../types/copilot';
import { getPursuitRating } from './pursuitRating';

function addFooterPageNumbers(doc: jsPDF, footerLabel: string) {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8.5);
    doc.setTextColor(69, 90, 112);
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.text(footerLabel, 14, pageHeight - 10);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 10, {
      align: 'right',
    });
  }
}

export function downloadInternalReportPdf(session: OpportunitySession): void {
  const analysis = session.analysis;
  if (!analysis) return;
  const pursuitRating = getPursuitRating(analysis);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(23, 43, 63);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(255, 153, 0);
  doc.rect(0, 28, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text('AMAZON SHIPPING · INTERNAL OPPORTUNITY ASSESSMENT REPORT', 14, 11);
  doc.setFontSize(15);
  doc.text(session.accountName || 'Enterprise Opportunity', 14, 20);
  doc.setFontSize(9);
  doc.text(
    `${session.crmId ? `${session.crmId} · ` : ''}Generated ${analysis.generatedAt.slice(0, 10)}`,
    pageWidth - 14,
    20,
    { align: 'right' }
  );

  let y = 38;

  // Verdict & Key Metrics
  doc.setTextColor(23, 43, 63);
  doc.setFontSize(12);
  doc.text(`Recommendation: ${analysis.verdict}`, 14, y);
  y += 6;
  doc.setFontSize(9.5);
  doc.setTextColor(69, 90, 112);
  const rationaleLines = doc.splitTextToSize(analysis.verdictRationale, pageWidth - 28);
  doc.text(rationaleLines, 14, y);
  y += rationaleLines.length * 4.5 + 4;

  if (analysis.isProvisional || analysis.acceptedAssumptions.length > 0) {
    doc.setFillColor(255, 244, 216);
    const assumptionText =
      'Provisional assumptions active: ' + analysis.acceptedAssumptions.join(' | ');
    const aLines = doc.splitTextToSize(assumptionText, pageWidth - 34);
    const boxH = aLines.length * 4.2 + 6;
    doc.rect(14, y, pageWidth - 28, boxH, 'F');
    doc.setTextColor(120, 72, 0);
    doc.setFontSize(8.5);
    doc.text(aLines, 17, y + 5);
    y += boxH + 6;
  }

  autoTable(doc, {
    startY: y,
    head: [[`Pursuit rating ${pursuitRating.score} / 5`, 'Decision reasoning']],
    body: [
      ['Recommendation basis', pursuitRating.rationale],
      ...pursuitRating.criteria.map((criterion) => [criterion.label, criterion.detail]),
    ],
    theme: 'grid',
    headStyles: { fillColor: [23, 43, 63], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [23, 43, 63] },
    columnStyles: { 0: { cellWidth: 48 } },
    margin: { left: 14, right: 14, bottom: 17 },
  });

  // Decision Summary Table
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    head: [['Metric', 'Value', 'Basis / Note']],
    body: [
      [
        'Attractiveness Score',
        analysis.attractivenessScore !== null ? `${analysis.attractivenessScore} / 100` : 'Unavailable',
        analysis.attractivenessScaleLabel,
      ],
      [
        'Estimated Win Probability',
        analysis.winProbability !== null ? `${analysis.winProbability}%` : 'Unavailable',
        analysis.winProbabilityDrivers.map((d) => `${d.factor}: ${d.detail}`).join(' '),
      ],
      [
        'Declared Daily Volume',
        analysis.volumeSummary.dailyDeclaredParcels !== null
          ? `${analysis.volumeSummary.dailyDeclaredParcels.toLocaleString('en-US')} parcels/day`
          : 'Unavailable',
        analysis.volumeSummary.volumeBasisLabel,
      ],
      [
        'Serviceable Daily Volume',
        analysis.volumeSummary.dailyServiceableParcels !== null
          ? `${analysis.volumeSummary.dailyServiceableParcels.toLocaleString('en-US')} parcels/day (${analysis.volumeSummary.serviceableSharePct}%)`
          : 'Unavailable',
        analysis.volumeSummary.overlappingExclusionsNote,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [23, 43, 63], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [23, 43, 63] },
    margin: { left: 14, right: 14 },
  });

  // Service Fit Table
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    head: [['Requirement', 'Requested Spec', 'Amazon Capability', 'Status', 'Citations']],
    body: analysis.serviceFitRows.map((r) => [
      r.requirement,
      r.requestedSpec,
      r.amazonCapability,
      r.status.toUpperCase(),
      r.citations.map((c) => `${c.filename} (${c.location})`).join('; '),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [23, 43, 63], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [23, 43, 63] },
    margin: { left: 14, right: 14 },
  });

  // Pricing Scenarios Comparison
  const scenarioCols = ['Quote Band / Check', 'Aggressive', 'Balanced', 'Conservative'];
  const bandLabels = ['0–2 kg', '2–5 kg', '5–10 kg', '10–15 kg'];
  const pricingBody: string[][] = bandLabels.map((band) => [
    `${band} Rate (EUR excl. VAT)`,
    ...analysis.pricingScenarios.map((sc) => {
      const qb = sc.quoteBands.find((q) => q.bandLabel === band);
      return qb && qb.rateEur !== null ? `EUR ${qb.rateEur.toFixed(2)}` : qb?.note || 'Unavailable';
    }),
  ]);
  pricingBody.push([
    'Post-Rounding Margin %',
    ...analysis.pricingScenarios.map((sc) =>
      sc.postRoundingMarginPct !== null ? `${sc.postRoundingMarginPct.toFixed(2)}%` : 'Unavailable'
    ),
  ]);
  pricingBody.push([
    'Feasibility (13% Floor / 21% Target)',
    ...analysis.pricingScenarios.map((sc) =>
      sc.feasible ? 'Feasible' : sc.infeasibleReason || 'Infeasible'
    ),
  ]);

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    head: [scenarioCols],
    body: pricingBody,
    theme: 'grid',
    headStyles: { fillColor: [0, 87, 168], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [23, 43, 63] },
    margin: { left: 14, right: 14 },
  });

  // Cost Basis & Weight Band Mapping
  if (analysis.weightBandMapping.length > 0) {
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 8,
      head: [['Source Band', 'Reported %', 'Adjusted %', 'Quote Band', 'Daily Vol', 'Note']],
      body: analysis.weightBandMapping.map((w) => [
        w.sourceBandLabel,
        w.sourceSharePct !== null ? `${w.sourceSharePct}%` : '—',
        w.adjustedSharePct !== null ? `${w.adjustedSharePct}%` : '—',
        w.quoteBandLabel,
        w.dailyVolume !== null ? w.dailyVolume.toLocaleString('en-US') : 'Unavailable',
        w.note,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [23, 43, 63], textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: [23, 43, 63] },
      margin: { left: 14, right: 14 },
    });
  }

  // Risks & Follow-ups
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    head: [['Category / Priority', 'Title / Action', 'Mitigation / Deadline', 'Citations']],
    body: [
      ...analysis.risks.map((r) => [
        `Risk (${r.category} · ${r.severity})`,
        `${r.title}: ${r.detail}`,
        r.mitigation,
        r.citations.map((c) => c.location).join(', '),
      ]),
      ...analysis.followUps.map((f) => [
        `Action P${f.priority} (${f.owner})`,
        f.action,
        `${f.deadline} — ${f.reason}`,
        f.citations.map((c) => c.location).join(', '),
      ]),
    ],
    theme: 'grid',
    headStyles: { fillColor: [23, 43, 63], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [23, 43, 63] },
    margin: { left: 14, right: 14 },
  });

  // Comparables & Source Register
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    head: [['Comparable ID', 'Sector & Corridor', 'Annual Parcels', 'Outcome', 'Drivers']],
    body: analysis.comparables.map((c) => [
      `${c.oppId} (${c.similarityScore}% match)`,
      `${c.sector} · ${c.corridor}`,
      c.annualParcels.toLocaleString('en-US'),
      c.outcome,
      c.drivers,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [23, 43, 63], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [23, 43, 63] },
    margin: { left: 14, right: 14 },
  });

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    head: [['Source File', 'Status', 'Locations', 'Cited Facts']],
    body: analysis.sourceRegister.map((s) => [
      s.filename,
      s.status,
      String(s.locationCount),
      String(s.citedFactsCount),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [69, 90, 112], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [23, 43, 63] },
    margin: { left: 14, right: 14 },
  });

  addFooterPageNumbers(
    doc,
    `Internal Assessment · ${analysis.versions.capabilityRules} · ${analysis.versions.pricingWorkbook}`
  );

  const safeFile = (session.accountName || 'Opportunity')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '');
  doc.save(`${safeFile}_Internal_Report.pdf`);
}

export function downloadProposalPdf(session: OpportunitySession): void {
  const analysis = session.analysis;
  if (!analysis) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const draft = analysis.proposalDraft;
  const { selectedScenarioId, rateMode } = session.proposalConfig;
  const selectedScenario = analysis.pricingScenarios.find(
    (s) => s.id === selectedScenarioId
  );
  const showRates =
    rateMode === 'include' && Boolean(selectedScenario && selectedScenario.feasible);

  // Customer-facing Header
  doc.setFillColor(23, 43, 63);
  doc.rect(0, 0, pageWidth, 32, 'F');
  doc.setFillColor(255, 153, 0);
  doc.rect(0, 32, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 153, 0);
  doc.setFontSize(9);
  doc.text('AMAZON SHIPPING · COMMERCIAL PROPOSAL', 14, 11);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(draft.headline, 14, 21);
  doc.setFontSize(8.5);
  doc.text(`DRAFT — INDICATIVE ONLY · ${draft.generatedDate}`, 14, 28);

  let y = 42;

  const addSection = (title: string, body: string) => {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(11);
    doc.setTextColor(23, 43, 63);
    doc.text(title, 14, y);
    y += 5.5;
    doc.setFontSize(9.5);
    doc.setTextColor(45, 58, 72);
    const lines = doc.splitTextToSize(body, pageWidth - 28);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 5;
  };

  addSection('1. Value Proposition & Verified Capabilities', draft.valueProposition);
  if (draft.verifiedCapabilities.length > 0) {
    draft.verifiedCapabilities.forEach((cap) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(9);
      doc.setTextColor(33, 98, 65);
      const lines = doc.splitTextToSize(`• ${cap}`, pageWidth - 32);
      doc.text(lines, 16, y);
      y += lines.length * 4.2 + 1.5;
    });
    y += 4;
  }

  addSection(
    '2. Proposed Scope & Service Boundaries',
    `${draft.proposedScope}\n\nExclusions: ${draft.exclusionsSummary}`
  );

  // Section 3: Pricing Approach (either Omitted or Qualified Indicative Rates)
  if (!showRates || !selectedScenario) {
    addSection(
      '3. Pricing Approach (Rates Omitted Pending Confirmation)',
      draft.pricingApproachOmitted ||
        'Binding EUR parcel rates excluding VAT will be issued upon confirmation of final shipment weight distribution and standard 2-attempt home delivery terms.'
    );
  } else {
    addSection(
      `3. Indicative Pricing (${selectedScenario.name} Option — EUR Excluding VAT)`,
      draft.pricingApproachIncluded
    );
    autoTable(doc, {
      startY: y,
      head: [['Quote Weight Band', 'Indicative Rate (EUR excl. VAT)', 'Qualification']],
      body: selectedScenario.quoteBands.map((qb) => [
        qb.bandLabel,
        qb.rateEur !== null ? `EUR ${qb.rateEur.toFixed(2)}` : 'Pending confirmation',
        qb.rateEur !== null
          ? analysis.isProvisional
            ? 'Provisional — subject to confirmed shipment mix'
            : 'Indicative — valid subject to contract SLA'
          : qb.note || 'Awaiting confirmed band volume',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [23, 43, 63], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: [23, 43, 63] },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  addSection('4. Technology & Implementation', `${draft.technologySummary}\n\n${draft.implementationPlan}`);

  if (draft.differentiators.length > 0 || draft.supportingEvidence.length > 0) {
    addSection(
      '5. Differentiators & Supporting Evidence',
      [...draft.differentiators, ...draft.supportingEvidence].map((s) => `• ${s}`).join('\n')
    );
  }

  addFooterPageNumbers(
    doc,
    `Amazon Shipping · Customer Proposal Draft for ${session.accountName} · Indicative Only`
  );

  const safeFile = (session.accountName || 'Customer')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '');
  doc.save(`${safeFile}_Customer_Proposal.pdf`);
}
