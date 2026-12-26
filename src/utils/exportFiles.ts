import { ContinuityTake } from '../types/clacket';
import { generateUtf8Csv } from '../domain/productionEngines';

/**
 * Triggers a clean browser file download without popups.
 */
export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const csv = generateUtf8Csv(headers, rows);
  downloadTextFile(filename.endsWith('.csv') ? filename : `${filename}.csv`, csv, 'text/csv;charset=utf-8');
}

/**
 * Generates an Avid Log Exchange (.ale) tab-delimited file from Continuity Slate takes
 * compatible with Avid Media Composer, DaVinci Resolve, and Premiere Pro metadata import.
 */
export function generateContinuityAle(takes: ContinuityTake[], projectTitle: string): string {
  const lines: string[] = [
    'Heading',
    'FIELD_DELIM\tTABS',
    'VIDEO_FORMAT\t1080',
    'FPS\t24',
    `PROJECT\t${projectTitle.replace(/\t|\r|\n/g, ' ')}`,
    '',
    'Column',
    'Name\tScene\tShot\tTake\tTape\tSoundroll\tLens\tDurationSec\tCircle\tStatus\tComments',
    '',
    'Data',
  ];

  for (const tk of takes) {
    const clean = (v: string | number) => String(v ?? '').replace(/\t|\r|\n/g, ' ');
    const clipName = `S${tk.sceneNumber}_${tk.shotNumber}_T${tk.takeNumber}`;
    lines.push(
      [
        clean(clipName),
        clean(tk.sceneNumber),
        clean(tk.shotNumber),
        clean(tk.takeNumber),
        clean(tk.cameraRoll),
        clean(tk.soundRoll),
        clean(tk.lensSpec),
        clean(tk.durationSec),
        tk.isCircleTake ? 'YES' : 'NO',
        clean(tk.status.toUpperCase()),
        clean(`${tk.eyeline ? `[Eyeline: ${tk.eyeline}] ` : ''}${tk.continuityNotes}`),
      ].join('\t')
    );
  }

  return lines.join('\r\n');
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
