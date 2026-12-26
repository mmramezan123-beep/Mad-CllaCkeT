import type {
  AiScriptImportScene,
  BreakdownCategory,
  DepartmentId,
} from '../types/clacket';
import { BREAKDOWN_CATEGORY_META } from '../types/clacket';
import { toPersianDigits } from '../utils/jalali';

export type ScriptFileKind = 'pdf' | 'word' | 'excel' | 'text' | 'unsupported';

export const SUPPORTED_SCRIPT_ACCEPT =
  '.pdf,.docx,.doc,.xlsx,.xls,.csv,.txt,.fountain,.md';

export interface ParsedExcelSheet {
  name: string;
  headers: string[];
  rows: string[][];
  rowCount: number;
}

export interface ParsedDocumentPayload {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: ScriptFileKind;
  extractedText: string;
  wordCount: number;
  pageEstimate: number;
  pdfPageCount?: number;
  isLikelyScanned?: boolean;
  sheets?: ParsedExcelSheet[];
  warnings?: string[];
}

export type ScreenplayBlockType =
  | 'slugline'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition';

export interface ScreenplayBlock {
  id: number;
  type: ScreenplayBlockType;
  text: string;
}

export function detectScriptFileKind(
  fileName: string,
  mimeType: string = ''
): ScriptFileKind {
  const lowerName = fileName.trim().toLowerCase();
  const lowerMime = mimeType.trim().toLowerCase();

  if (lowerName.endsWith('.pdf') || lowerMime === 'application/pdf') {
    return 'pdf';
  }
  if (
    lowerName.endsWith('.docx') ||
    lowerName.endsWith('.doc') ||
    lowerMime.includes('wordprocessingml') ||
    lowerMime === 'application/msword'
  ) {
    return 'word';
  }
  if (
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.csv') ||
    lowerMime.includes('spreadsheetml') ||
    lowerMime.includes('ms-excel') ||
    lowerMime === 'text/csv'
  ) {
    return 'excel';
  }
  if (
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.fountain') ||
    lowerName.endsWith('.md') ||
    lowerMime.startsWith('text/')
  ) {
    return 'text';
  }
  return 'unsupported';
}

export function isSupportedScriptFile(fileName: string, mimeType: string = ''): boolean {
  return detectScriptFileKind(fileName, mimeType) !== 'unsupported';
}

export function getFileKindLabel(kind: ScriptFileKind): string {
  switch (kind) {
    case 'pdf':
      return 'PDF';
    case 'word':
      return 'Word';
    case 'excel':
      return 'Excel';
    case 'text':
      return 'متن / Fountain';
    default:
      return 'نامشخص';
  }
}

export function formatFileSizeFa(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  if (bytes < 1024) return `${toPersianDigits(Math.round(bytes))} بایت`;
  if (bytes < 1024 * 1024) {
    return `${toPersianDigits(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
  }
  const mb = (bytes / (1024 * 1024)).toFixed(1).replace('.', '/');
  return `${toPersianDigits(mb)} مگابایت`;
}

export function parseRawTextStats(text: string): {
  wordCount: number;
  lineCount: number;
  pageEstimate: number;
  detectedSceneHeadings: number;
} {
  const trimmed = text.trim();
  if (!trimmed) {
    return { wordCount: 0, lineCount: 0, pageEstimate: 0, detectedSceneHeadings: 0 };
  }
  const lines = trimmed.split(/\r?\n/);
  const words = trimmed.split(/\s+/).filter(Boolean);
  const headingRegex =
    /^(?:\s*)(?:سکانس\s*[\d۰-۹]+|(?:داخلی|خارجی|داخل\/خارج|INT\.?|EXT\.?|INT\.?\/EXT\.?)\b)/i;
  const detectedSceneHeadings = lines.filter((line) => headingRegex.test(line)).length;
  const pageEstimate = Math.max(1, Math.ceil(words.length / 240));
  return {
    wordCount: words.length,
    lineCount: lines.length,
    pageEstimate,
    detectedSceneHeadings,
  };
}

const SLUGLINE_RE =
  /^(?:(?:سکانس\s*[\d۰-۹A-Za-z]+\s*[-–—:.]?\s*)?(?:داخلی|خارجی|داخلی\s*\/\s*خارجی|خارجی\s*\/\s*داخلی|INT\.?|EXT\.?|INT\.?\/EXT\.?|I\/E\.?)\b|سکانس\s*[\d۰-۹]+)/i;

const TRANSITION_RE =
  /^(?:کات\s*به:?|فید\s*(?:این|آوت)|برش\s*به:?|دیزالو\s*به:?|CUT\s+TO:?|FADE\s+(?:IN|OUT|TO)|DISSOLVE\s+TO:?|SMASH\s+CUT\s+TO:?)$/i;

export function parseScreenplayBlocks(text: string): ScreenplayBlock[] {
  const rawLines = text.split(/\r?\n/);
  const blocks: ScreenplayBlock[] = [];
  let prevType: ScreenplayBlockType | null = null;

  for (let i = 0; i < rawLines.length; i += 1) {
    const trimmed = rawLines[i].trim();
    if (!trimmed) {
      prevType = null;
      continue;
    }

    let type: ScreenplayBlockType = 'action';
    if (SLUGLINE_RE.test(trimmed) && trimmed.length <= 140) {
      type = 'slugline';
    } else if (TRANSITION_RE.test(trimmed)) {
      type = 'transition';
    } else if (trimmed.startsWith('(') && trimmed.endsWith(')') && trimmed.length <= 80) {
      type = 'parenthetical';
    } else if (
      trimmed.endsWith(':') &&
      trimmed.length <= 36 &&
      !trimmed.includes('.') &&
      prevType !== 'dialogue'
    ) {
      type = 'character';
    } else if (
      /^[A-Z][A-Z0-9\s.'()-]{1,32}$/.test(trimmed) &&
      trimmed.split(/\s+/).length <= 4
    ) {
      type = 'character';
    } else if (prevType === 'character' || prevType === 'parenthetical') {
      type = 'dialogue';
    } else if (prevType === 'dialogue' && trimmed.length <= 180) {
      type = 'dialogue';
    }

    blocks.push({ id: i, type, text: trimmed });
    prevType = type;
  }

  return blocks;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findColumnIndex(headers: string[], patterns: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const pat of patterns) {
    const idx = normalized.findIndex((h) => h.includes(pat));
    if (idx !== -1) return idx;
  }
  return -1;
}

function normalizeIntExt(raw: string): AiScriptImportScene['intExt'] {
  const lower = raw.trim().toLowerCase();
  if ((lower.includes('داخلی') && lower.includes('خارجی')) || lower.includes('int/ext') || lower.includes('i/e')) {
    return 'INT_EXT';
  }
  if (lower.includes('خارجی') || lower.startsWith('ext')) {
    return 'EXT';
  }
  return 'INT';
}

function normalizeDayNight(raw: string): AiScriptImportScene['dayNight'] {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('سحر') || lower.includes('سپیده') || lower.includes('dawn')) return 'DAWN';
  if (lower.includes('غروب') || lower.includes('عصر') || lower.includes('dusk')) return 'DUSK';
  if (lower.includes('شب') || lower.includes('night')) return 'NIGHT';
  return 'DAY';
}

function parseEighthsValue(raw: string): number {
  if (!raw.trim()) return 8;
  const cleaned = raw
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim();
  const fractionMatch = cleaned.match(/(\d+)\s*\/\s*8/);
  if (fractionMatch) {
    return Math.max(1, Math.min(64, Number(fractionMatch[1]) || 8));
  }
  const num = Number(cleaned.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return 8;
  // If value looks like pages (e.g. 1.5), convert to eighths; if integer >= 8 or labeled, clamp
  const eighths = num <= 4 && cleaned.includes('.') ? Math.round(num * 8) : Math.round(num);
  return Math.max(1, Math.min(64, eighths));
}

function splitListItems(raw: string): string[] {
  return raw
    .split(/[،,;/|\n]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2)
    .slice(0, 12);
}

function buildElement(name: string, category: BreakdownCategory) {
  const department: DepartmentId = BREAKDOWN_CATEGORY_META[category].department;
  return {
    name: name.slice(0, 100),
    category,
    quantity: 1,
    department,
  };
}

export function parseExcelSheetToScenes(
  sheet: ParsedExcelSheet,
  defaultEpisode?: number
): AiScriptImportScene[] {
  const { headers, rows } = sheet;
  if (headers.length === 0 || rows.length === 0) return [];

  const sceneNoIdx = findColumnIndex(headers, ['شماره سکانس', 'شماره', 'سکانس', 'scene no', 'scene #', 'sc', 'scene']);
  const titleIdx = findColumnIndex(headers, ['عنوان', 'خلاصه', 'شرح', 'title', 'summary', 'synopsis', 'description']);
  const intExtIdx = findColumnIndex(headers, ['داخلی', 'خارجی', 'فضا', 'int/ext', 'int', 'ext', 'i/e']);
  const dayNightIdx = findColumnIndex(headers, ['روز/شب', 'زمان', 'day/night', 'time', 'd/n']);
  const locationIdx = findColumnIndex(headers, ['لوکیشن', 'مکان', 'location', 'loc', 'set']);
  const eighthsIdx = findColumnIndex(headers, ['هشتم', 'صفحه', 'حجم', 'eighths', 'page', 'length']);
  const episodeIdx = findColumnIndex(headers, ['قسمت', 'اپیزود', 'episode', 'ep']);
  const castIdx = findColumnIndex(headers, ['بازیگر', 'cast', 'actors']);
  const propsIdx = findColumnIndex(headers, ['آکسسوار', 'ابزار', 'props', 'prop']);
  const wardrobeIdx = findColumnIndex(headers, ['لباس', 'wardrobe', 'costume']);
  const excerptIdx = findColumnIndex(headers, ['متن', 'دیالوگ', 'script', 'notes', 'یادداشت']);

  const hasRecognizedHeader =
    sceneNoIdx !== -1 || titleIdx !== -1 || locationIdx !== -1;

  if (!hasRecognizedHeader) return [];

  const results: AiScriptImportScene[] = [];

  for (let i = 0; i < rows.length && results.length < 40; i += 1) {
    const row = rows[i];
    const nonEmptyCount = row.filter((cell) => cell.trim().length > 0).length;
    if (nonEmptyCount === 0) continue;

    const sceneNumber =
      (sceneNoIdx !== -1 ? row[sceneNoIdx] : '')?.trim() || String(results.length + 1);
    const title =
      (titleIdx !== -1 ? row[titleIdx] : '')?.trim() ||
      (locationIdx !== -1 ? row[locationIdx] : '')?.trim() ||
      `سکانس ${sceneNumber}`;
    const location =
      (locationIdx !== -1 ? row[locationIdx] : '')?.trim() || 'لوکیشن ثبت‌شده';
    const intExt = normalizeIntExt(intExtIdx !== -1 ? row[intExtIdx] || '' : title);
    const dayNight = normalizeDayNight(dayNightIdx !== -1 ? row[dayNightIdx] || '' : title);
    const eighths = parseEighthsValue(eighthsIdx !== -1 ? row[eighthsIdx] || '' : '');
    const epRaw = episodeIdx !== -1 ? row[episodeIdx] || '' : '';
    const epParsed = Number(
      epRaw.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^\d]/g, '')
    );
    const epNum =
      epParsed > 0
        ? epParsed
        : defaultEpisode && defaultEpisode > 0
          ? defaultEpisode
          : undefined;
    const episodeNumber = epNum ? String(epNum) : undefined;
    const excerpt =
      (excerptIdx !== -1 ? row[excerptIdx] : '')?.trim() ||
      `${intExt === 'INT' ? 'داخلی' : intExt === 'EXT' ? 'خارجی' : 'داخلی/خارجی'}. ${location} — ${title}`;

    const elements: AiScriptImportScene['elements'] = [];
    if (castIdx !== -1 && row[castIdx]) {
      for (const name of splitListItems(row[castIdx])) {
        elements.push(buildElement(name, 'cast'));
      }
    }
    if (propsIdx !== -1 && row[propsIdx]) {
      for (const name of splitListItems(row[propsIdx])) {
        elements.push(buildElement(name, 'props'));
      }
    }
    if (wardrobeIdx !== -1 && row[wardrobeIdx]) {
      for (const name of splitListItems(row[wardrobeIdx])) {
        elements.push(buildElement(name, 'wardrobe'));
      }
    }
    if (location && location !== 'لوکیشن ثبت‌شده') {
      elements.push(buildElement(location, 'location'));
    }

    results.push({
      sceneNumber: sceneNumber.slice(0, 24),
      title: title.slice(0, 140),
      intExt,
      dayNight,
      eighths,
      location: location.slice(0, 120),
      synopsis: title.slice(0, 200),
      scriptExcerpt: excerpt.slice(0, 3000),
      ...(episodeNumber ? { episodeNumber } : {}),
      elements,
    });
  }

  return results;
}
