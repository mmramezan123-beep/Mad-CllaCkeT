import { describe, expect, it } from 'vitest';
import {
  detectScriptFileKind,
  formatFileSizeFa,
  isSupportedScriptFile,
  parseExcelSheetToScenes,
  parseRawTextStats,
  parseScreenplayBlocks,
} from '../scriptFileParser';

describe('scriptFileParser', () => {
  it('detects PDF, Word, Excel, Text, and rejects unsupported formats', () => {
    expect(detectScriptFileKind('script_v2.pdf', 'application/pdf')).toBe('pdf');
    expect(detectScriptFileKind('draft.docx')).toBe('word');
    expect(detectScriptFileKind('legacy.doc', 'application/msword')).toBe('word');
    expect(detectScriptFileKind('breakdown.xlsx')).toBe('excel');
    expect(detectScriptFileKind('schedule.xls')).toBe('excel');
    expect(detectScriptFileKind('scenes.csv', 'text/csv')).toBe('excel');
    expect(detectScriptFileKind('ep1.fountain')).toBe('text');
    expect(detectScriptFileKind('movie.mp4', 'video/mp4')).toBe('unsupported');

    expect(isSupportedScriptFile('draft.pdf')).toBe(true);
    expect(isSupportedScriptFile('draft.docx')).toBe(true);
    expect(isSupportedScriptFile('sheet.xlsx')).toBe(true);
    expect(isSupportedScriptFile('archive.zip')).toBe(false);
  });

  it('formats file sizes clearly in Persian digits', () => {
    expect(formatFileSizeFa(512)).toBe('۵۱۲ بایت');
    expect(formatFileSizeFa(2048)).toBe('۲ کیلوبایت');
    expect(formatFileSizeFa(2 * 1024 * 1024)).toBe('۲/۰ مگابایت');
  });

  it('parses Persian screenplay headings, actions, characters, and dialogues into formatted blocks', () => {
    const sample = `
سکانس ۱ - داخلی. کافه نادری - شب
آرش کنار پنجره نشسته است و باران به شیشه می‌خورد.

آرش:
(آرام و خسته)
باید همین امشب پرونده را ببندیم.

کات به:
    `;

    const blocks = parseScreenplayBlocks(sample);
    expect(blocks.map((b) => b.type)).toEqual([
      'slugline',
      'action',
      'character',
      'parenthetical',
      'dialogue',
      'transition',
    ]);

    const stats = parseRawTextStats(sample);
    expect(stats.detectedSceneHeadings).toBe(1);
    expect(stats.wordCount).toBeGreaterThan(15);
    expect(stats.pageEstimate).toBe(1);
  });

  it('converts a structured Persian Excel breakdown sheet directly into scenes and elements', () => {
    const scenes = parseExcelSheetToScenes(
      {
        name: 'برنامه سکانس‌ها',
        headers: ['شماره سکانس', 'عنوان', 'فضا', 'زمان', 'لوکیشن', 'هشتم صفحه', 'بازیگران', 'آکسسوار'],
        rows: [
          ['1A', 'ملاقات در باران', 'خارجی', 'شب', 'خیابان ولیعصر', '12', 'آرش، مریم', 'چتر سیاه، پاکت زرد'],
          ['2', 'گفت‌وگوی دفتر', 'داخلی', 'روز', 'دفتر روزنامه', '8', 'مریم، کامران', 'پرونده قدیمی'],
        ],
        rowCount: 2,
      },
      3
    );

    expect(scenes).toHaveLength(2);
    expect(scenes[0].sceneNumber).toBe('1A');
    expect(scenes[0].intExt).toBe('EXT');
    expect(scenes[0].dayNight).toBe('NIGHT');
    expect(scenes[0].eighths).toBe(12);
    expect(scenes[0].episodeNumber).toBe('3');
    expect(scenes[0].elements.filter((e) => e.category === 'cast')).toHaveLength(2);
    expect(scenes[0].elements.filter((e) => e.category === 'props')).toHaveLength(2);
    expect(scenes[0].elements.some((e) => e.category === 'location')).toBe(true);
  });
});
