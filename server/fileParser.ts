import path from 'path';
import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { extractText } from 'unpdf';
import { SourceDocument } from '../src/types/copilot.js';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.xlsx', '.csv', '.pptx', '.txt']);

export function isAllowedExtension(filename: string): boolean {
  const ext = path.extname(filename).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
}

export async function parseUploadedFile(
  id: string,
  filename: string,
  mimeType: string,
  buffer: Buffer
): Promise<SourceDocument> {
  const safeName = path.basename(filename).replace(/[^\w.\- ()]/g, '_');
  const ext = path.extname(safeName).toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      id,
      filename: safeName,
      mimeType,
      sizeBytes: buffer.length,
      status: 'unreadable',
      statusMessage: `Unsupported file type (${ext || 'unknown'}). Upload PDF, DOCX, XLSX, CSV, PPTX, or TXT.`,
      locationCount: 0,
      sections: [],
    };
  }

  try {
    if (ext === '.txt') {
      const content = buffer.toString('utf8').trim();
      if (!content) {
        return unreadableDoc(id, safeName, mimeType, buffer.length, 'Text file is empty.');
      }
      const sections = splitTextBySectionHeadings(content, 'Line');
      return {
        id,
        filename: safeName,
        mimeType,
        sizeBytes: buffer.length,
        status: 'parsed',
        statusMessage: `${sections.length} text section${sections.length === 1 ? '' : 's'} parsed`,
        locationCount: sections.length,
        sections,
      };
    }

    if (ext === '.docx') {
      const result = await mammoth.extractRawText({ buffer });
      const raw = (result.value || '').trim();
      if (!raw) {
        return unreadableDoc(
          id,
          safeName,
          mimeType,
          buffer.length,
          'DOCX contains no extractable text (may contain embedded images only).'
        );
      }
      const sections = splitTextBySectionHeadings(raw, 'Paragraph');
      return {
        id,
        filename: safeName,
        mimeType,
        sizeBytes: buffer.length,
        status: 'parsed',
        statusMessage: `${sections.length} document section${sections.length === 1 ? '' : 's'} parsed`,
        locationCount: sections.length,
        sections,
      };
    }

    if (ext === '.pdf') {
      const uint8 = new Uint8Array(buffer);
      const pdfResult = await extractText(uint8, { mergePages: false });
      const pages = Array.isArray(pdfResult.text)
        ? pdfResult.text
        : [String(pdfResult.text || '')];
      const sections: { location: string; text: string }[] = [];
      pages.forEach((pageText, idx) => {
        const cleaned = (pageText || '').replace(/\s+/g, ' ').trim();
        if (cleaned.length > 0) {
          sections.push({
            location: `Page ${idx + 1}`,
            text: cleaned,
          });
        }
      });
      if (sections.length === 0) {
        return unreadableDoc(
          id,
          safeName,
          mimeType,
          buffer.length,
          'Unreadable scanned image PDF — no extractable text layer found. Replace with a searchable PDF or remove.'
        );
      }
      return {
        id,
        filename: safeName,
        mimeType,
        sizeBytes: buffer.length,
        status: 'parsed',
        statusMessage: `${sections.length} page${sections.length === 1 ? '' : 's'} parsed`,
        locationCount: sections.length,
        sections,
      };
    }

    if (ext === '.csv') {
      const csvText = buffer.toString('utf8').trim();
      if (!csvText) {
        return unreadableDoc(id, safeName, mimeType, buffer.length, 'CSV file has no readable rows.');
      }
      const lines = csvText.split(/\r?\n/).slice(0, 120);
      const rowSummaries: string[] = [];
      lines.forEach((line, rIdx) => {
        const cells = parseCsvLine(line);
        const nonEmpty = cells
          .map((val, cIdx) => (val ? `${columnLetter(cIdx + 1)}${rIdx + 1}=${val}` : ''))
          .filter(Boolean);
        if (nonEmpty.length > 0) rowSummaries.push(nonEmpty.join(' | '));
      });
      if (rowSummaries.length === 0) {
        return unreadableDoc(id, safeName, mimeType, buffer.length, 'CSV file has no readable cells.');
      }
      return {
        id,
        filename: safeName,
        mimeType,
        sizeBytes: buffer.length,
        status: 'parsed',
        statusMessage: `${rowSummaries.length} CSV row${rowSummaries.length === 1 ? '' : 's'} parsed`,
        locationCount: 1,
        sections: [{ location: `CSV!A1:Z${rowSummaries.length}`, text: rowSummaries.join('\n') }],
      };
    }

    if (ext === '.xlsx') {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer as any);
      const sections: { location: string; text: string }[] = [];

      workbook.eachSheet((sheet) => {
        const rowSummaries: string[] = [];
        let maxCol = 1;
        const maxRow = Math.min(sheet.rowCount || 0, 120);
        for (let r = 1; r <= maxRow; r++) {
          const row = sheet.getRow(r);
          const rowCells: string[] = [];
          row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
            if (colNumber <= 24) {
              maxCol = Math.max(maxCol, colNumber);
              const val = extractCellText(cell.value);
              if (val) {
                rowCells.push(`${cell.address}=${val}`);
              }
            }
          });
          if (rowCells.length > 0) {
            rowSummaries.push(rowCells.join(' | '));
          }
        }
        if (rowSummaries.length > 0) {
          sections.push({
            location: `${sheet.name}!A1:${columnLetter(maxCol)}${maxRow}`,
            text: rowSummaries.join('\n'),
          });
        }
      });

      if (sections.length === 0) {
        return unreadableDoc(
          id,
          safeName,
          mimeType,
          buffer.length,
          'Spreadsheet has no readable cells.'
        );
      }

      return {
        id,
        filename: safeName,
        mimeType,
        sizeBytes: buffer.length,
        status: 'parsed',
        statusMessage: `${sections.length} sheet range${sections.length === 1 ? '' : 's'} parsed`,
        locationCount: sections.length,
        sections,
      };
    }

    if (ext === '.pptx') {
      const zip = await JSZip.loadAsync(buffer);
      const slideFiles = Object.keys(zip.files)
        .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
        .sort((a, b) => {
          const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
          const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
          return numA - numB;
        });

      const sections: { location: string; text: string }[] = [];
      for (const slidePath of slideFiles) {
        const xml = await zip.files[slidePath].async('string');
        const matches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
          m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
        );
        const slideText = matches.filter(Boolean).join(' ');
        const slideNum = slidePath.match(/slide(\d+)\.xml/i)?.[1] || '?';
        if (slideText) {
          sections.push({
            location: `Slide ${slideNum}`,
            text: slideText,
          });
        }
      }

      if (sections.length === 0) {
        return unreadableDoc(
          id,
          safeName,
          mimeType,
          buffer.length,
          'PPTX contains no extractable slide text.'
        );
      }

      return {
        id,
        filename: safeName,
        mimeType,
        sizeBytes: buffer.length,
        status: 'parsed',
        statusMessage: `${sections.length} slide${sections.length === 1 ? '' : 's'} parsed`,
        locationCount: sections.length,
        sections,
      };
    }

    return unreadableDoc(id, safeName, mimeType, buffer.length, 'Unable to parse file format.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Parser error';
    return unreadableDoc(
      id,
      safeName,
      mimeType,
      buffer.length,
      `Could not read file (${msg}). Replace with a valid file or remove it.`
    );
  }
}

export function parsePastedContext(text: string): SourceDocument | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const lines = trimmed.split(/\r?\n/);
  const sections: { location: string; text: string }[] = [];
  let chunkStart = 1;
  let buffer: string[] = [];

  lines.forEach((line, idx) => {
    if (line.trim() === '' && buffer.length > 0) {
      sections.push({
        location: `Pasted context · Lines ${chunkStart}–${idx}`,
        text: buffer.join(' ').trim(),
      });
      buffer = [];
      chunkStart = idx + 2;
    } else if (line.trim() !== '') {
      if (buffer.length === 0) chunkStart = idx + 1;
      buffer.push(line.trim());
    }
  });

  if (buffer.length > 0) {
    sections.push({
      location: `Pasted context · Lines ${chunkStart}–${lines.length}`,
      text: buffer.join(' ').trim(),
    });
  }

  return {
    id: 'src-pasted',
    filename: 'Pasted discovery & CRM context',
    mimeType: 'text/plain',
    sizeBytes: new TextEncoder().encode(trimmed).byteLength,
    status: 'parsed',
    statusMessage: `${sections.length} context block${sections.length === 1 ? '' : 's'} parsed`,
    locationCount: sections.length,
    isPasted: true,
    sections,
  };
}

function splitTextBySectionHeadings(
  text: string,
  fallbackPrefix: string
): { location: string; text: string }[] {
  const lines = text.split(/\r?\n/);
  const sections: { location: string; text: string }[] = [];
  let currentLoc = `${fallbackPrefix} 1`;
  let currentLines: string[] = [];
  let idxCounter = 1;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const secMatch = line.match(/^(§\s*\d+(?:\.\d+)*|\d+\.\d+(?:\.\d+)?)\b(.*)$/);
    if (secMatch) {
      if (currentLines.length > 0) {
        sections.push({
          location: currentLoc,
          text: currentLines.join(' ').trim(),
        });
        currentLines = [];
      }
      const normalizedSec = secMatch[1].startsWith('§') ? secMatch[1].replace(/\s+/g, '') : `§${secMatch[1]}`;
      currentLoc = `RFQ ${normalizedSec}`;
      currentLines.push(line);
    } else {
      if (currentLines.length >= 8) {
        sections.push({
          location: currentLoc,
          text: currentLines.join(' ').trim(),
        });
        idxCounter += 1;
        currentLoc = `${fallbackPrefix} ${idxCounter}`;
        currentLines = [];
      }
      currentLines.push(line);
    }
  }

  if (currentLines.length > 0) {
    sections.push({
      location: currentLoc,
      text: currentLines.join(' ').trim(),
    });
  }

  return sections;
}

function unreadableDoc(
  id: string,
  filename: string,
  mimeType: string,
  sizeBytes: number,
  statusMessage: string
): SourceDocument {
  return {
    id,
    filename,
    mimeType,
    sizeBytes,
    status: 'unreadable',
    statusMessage,
    locationCount: 0,
    sections: [],
  };
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === ';') && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function columnLetter(col: number): string {
  let n = col;
  let s = '';
  while (n > 0) {
    const mod = (n - 1) % 26;
    s = String.fromCharCode(65 + mod) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s || 'A';
}

function extractCellText(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join('').trim();
    }
  }
  return '';
}

