import { SourceDocument } from '../src/types/copilot.js';

export interface SampleCasePack {
  id: 'tecnomania' | 'fragmented' | 'pink_papaya';
  label: string;
  description: string;
  accountName: string;
  crmId: string;
  pastedContext: string;
  sources: SourceDocument[];
}

export const SAMPLE_CASE_PACKS: SampleCasePack[] = [
  {
    id: 'tecnomania',
    label: 'Tecnomania RFQ (2027)',
    description: 'Primary challenge RFQ with §5.1 2.92M annual projection, §5.4 8 bands totaling 110%, §4.2/§7.2 3-attempt SLA, and §8.1–8.2 5× peak.',
    accountName: 'Tecnomania — Iberia B2C 2027',
    crmId: 'OPP-ES-2027-0418',
    pastedContext:
      'Discovery call (02 Dec): Tecnomania is seeking a primary B2C parcel carrier for 2027 launch. Electronics SKU mix requires high delivery security (OTP/SOD). Legacy carrier struggled with weekend deliveries.',
    sources: [
      {
        id: 'src-tecno-rfq',
        filename: 'Tecnomania_RFQ_2027.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: 184320,
        status: 'parsed',
        statusMessage: '7 RFQ sections parsed',
        locationCount: 7,
        sections: [
          {
            location: 'RFQ §2.1',
            text: 'Scope covers consumer electronics B2C residential deliveries across Mainland Spain (78%), Balearic Islands (7%), and Portugal (9%), plus PUDO/return-to-sender flows (6%). Maximum parcel dimensions 80 × 80 × 60 cm; some TV/monitor SKUs exceed 15 kg.',
          },
          {
            location: 'RFQ §4.2',
            text: 'Service requirements: 1–2 business day transit with weekend residential delivery. Carrier must provide 3 mandatory home delivery attempts prior to return-to-depot and absorb seasonal peak volumes up to 5× daily baseline.',
          },
          {
            location: 'RFQ §5.1',
            text: 'Projected 2027 parcel volume is 2,920,000 total declared parcels across full calendar year 2027 (equivalent to 8,000 parcels/day on a 365-day calendar basis).',
          },
          {
            location: 'RFQ §5.4',
            text: 'Declared shipment weight distribution across 8 bands: 0–1 kg: 22%; 1–2 kg: 20%; 2–3 kg: 16%; 3–5 kg: 15%; 5–8 kg: 13%; 8–10 kg: 10%; 10–15 kg: 8%; >15 kg: 6%. (Reported total equals 110%).',
          },
          {
            location: 'RFQ §7.2',
            text: 'SLA & verification: Mandatory 3 physical home delivery attempts required in contract terms. Signature on Delivery (SOD) required on 15% of parcels and One-Time Password (OTP) verification on 25% of high-value shipments.',
          },
          {
            location: 'RFQ §8.1–8.2',
            text: 'Peak capacity & technology: Black Friday and Cyber Week surge reaches 5× daily baseline (up to 40,000 parcels/day). Carrier must commit guaranteed linehaul capacity and real-time EDI/API tracking webhook events.',
          },
          {
            location: 'RFQ §11.1',
            text: 'Commercial quote schedule requests EUR rates excluding VAT across four quote weight bands: 0–2 kg, 2–5 kg, 5–10 kg, and 10–15 kg.',
          },
        ],
      },
      {
        id: 'src-tecno-scan',
        filename: 'Legacy_Carrier_Rates_Scan.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 612400,
        status: 'unreadable',
        statusMessage: 'Unreadable scanned image PDF — no extractable text layer found. Replace with a searchable PDF or remove.',
        locationCount: 0,
        sections: [],
      },
    ],
  },
  {
    id: 'fragmented',
    label: 'Fragmented Conflict Case',
    description: 'Synthetic multi-source pack with conflicting volume & Balearic share between email, spreadsheet, and call notes.',
    accountName: 'IberiaHome Living — Synthetic Conflict Test',
    crmId: 'OPP-SYN-2027-0912',
    pastedContext:
      'Email from Procurement (29 Nov): Annual Spain B2C volume is 1,460,000 parcels/year (4,000/day over 365 days). Balearic Islands represent 14% of shipments. Target 0–2 kg benchmark rate is €3.10.',
    sources: [
      {
        id: 'src-frag-sheet',
        filename: 'IberiaHome_Forecast_2027.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        sizeBytes: 98400,
        status: 'parsed',
        statusMessage: '2 sheet ranges parsed',
        locationCount: 2,
        sections: [
          {
            location: 'Forecast!A1:D10',
            text: 'Annual Volume: 1,825,000 parcels/year (5,000/day over 365 days). Mainland Spain: 82% | Balearics: 6% | Portugal: 12% | B2B: 0%. Weight bands: 0–2 kg 45%, 2–5 kg 30%, 5–10 kg 15%, 10–15 kg 10% (Sum = 100%).',
          },
          {
            location: 'Requirements!A1:C6',
            text: 'Home delivery B2C, 2 attempts standard, 1–2 day transit, weekend delivery required. SOD on 20%, OTP on 10%. Peak multiplier: 2.5×.',
          },
        ],
      },
      {
        id: 'src-frag-notes',
        filename: 'Discovery_Notes_IberiaHome.txt',
        mimeType: 'text/plain',
        sizeBytes: 2450,
        status: 'parsed',
        statusMessage: '1 text section parsed',
        locationCount: 1,
        sections: [
          {
            location: 'Line 1–12',
            text: 'Sales rep note: Procurement email quoted 1,460,000 parcels/year and 14% Balearics, whereas Ops spreadsheet Forecast!A1:D10 lists 1,825,000 parcels/year and 6% Balearics. Buyer indicated aggressive €3.10 target ceiling on 0–2 kg.',
          },
        ],
      },
    ],
  },
  {
    id: 'pink_papaya',
    label: 'Pink Papaya (Unseen Case)',
    description: 'Clean D2C lifestyle & beauty brand pack using synopsis-based estimates with skipped data review.',
    accountName: 'Pink Papaya — Iberia D2C',
    crmId: 'OPP-ES-2027-0774',
    pastedContext:
      'Pink Papaya synopsis: Clean D2C beauty & wellness merchant shipping 1,095,000 parcels/year (3,000/day over 365 days) across Mainland Spain (92%) and Balearic Islands (8%). 100% B2C residential, 2 standard delivery attempts, 1–2 day transit, weekend delivery valued. Weight distribution: 0–2 kg 68%, 2–5 kg 24%, 5–10 kg 6%, 10–15 kg 2% (Total 100%). OTP 5%, SOD 10%, peak 2.4×.',
    sources: [
      {
        id: 'src-pp-brief',
        filename: 'Pink_Papaya_Discovery_Synopsis.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: 42100,
        status: 'parsed',
        statusMessage: '2 document sections parsed',
        locationCount: 2,
        sections: [
          {
            location: 'Synopsis §1',
            text: 'Annual declared volume: 1,095,000 parcels/year (3,000/day over 365 days), 100% B2C home delivery across Mainland Spain (92%) and Balearic Islands (8%). No Portugal, PUDO, or returns included.',
          },
          {
            location: 'Synopsis §2',
            text: 'Confirmed weight mix (sums to 100%): 0–2 kg: 68%, 2–5 kg: 24%, 5–10 kg: 6%, 10–15 kg: 2%. Standard 2 delivery attempts, 1–2 day transit, weekend delivery enabled. Peak surge 2.4× verified. SOD 10%, OTP 5%.',
          },
        ],
      },
    ],
  },
];
