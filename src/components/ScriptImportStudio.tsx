import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  FileSpreadsheet,
  FileText,
  FileType2,
  Loader2,
  Search,
  Sparkles,
  Table2,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { AiScriptImportScene } from '../types/clacket';
import {
  ParsedDocumentPayload,
  SUPPORTED_SCRIPT_ACCEPT,
  ScriptFileKind,
  detectScriptFileKind,
  formatFileSizeFa,
  getFileKindLabel,
  parseExcelSheetToScenes,
  parseRawTextStats,
  parseScreenplayBlocks,
} from '../domain/scriptFileParser';
import { getAuthHeaders } from '../firebase';
import { toPersianDigits } from '../utils/jalali';

export interface ScriptImportAiOptions {
  rawScript: string;
  episodeNumber?: number;
  pdfBase64?: string;
  fileName?: string;
}

interface ScriptImportStudioProps {
  open: boolean;
  onClose: () => void;
  onRunAiImport: (opts: ScriptImportAiOptions) => Promise<AiScriptImportScene[]>;
  onConfirmImport: (scenes: AiScriptImportScene[]) => Promise<void>;
}

const INT_EXT_FA: Record<AiScriptImportScene['intExt'], string> = {
  INT: 'داخلی',
  EXT: 'خارجی',
  INT_EXT: 'داخلی/خارجی',
};

const DAY_NIGHT_FA: Record<AiScriptImportScene['dayNight'], string> = {
  DAY: 'روز',
  NIGHT: 'شب',
  DAWN: 'سحر',
  DUSK: 'غروب',
};

function renderKindIcon(kind: ScriptFileKind, className: string) {
  switch (kind) {
    case 'pdf':
      return <FileText className={className} />;
    case 'word':
      return <FileType2 className={className} />;
    case 'excel':
      return <FileSpreadsheet className={className} />;
    default:
      return <FileText className={className} />;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('خطا در خواندن فایل از دستگاه'));
    reader.readAsDataURL(file);
  });
}

export const ScriptImportStudio: React.FC<ScriptImportStudioProps> = ({
  open,
  onClose,
  onRunAiImport,
  onConfirmImport,
}) => {
  const [sourceMode, setSourceMode] = useState<'file' | 'paste'>('file');
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [parsedDoc, setParsedDoc] = useState<ParsedDocumentPayload | null>(null);
  const [pdfObjectUrl, setPdfObjectUrl] = useState<string | null>(null);
  const [pdfBase64Cache, setPdfBase64Cache] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [episodeNumber, setEpisodeNumber] = useState<number>(1);

  const [previewTab, setPreviewTab] = useState<'visual' | 'screenplay' | 'raw'>('visual');
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [sheetSearch, setSheetSearch] = useState('');

  const [extractedScenes, setExtractedScenes] = useState<AiScriptImportScene[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up object URLs on replace/unmount
  useEffect(() => {
    return () => {
      if (pdfObjectUrl) URL.revokeObjectURL(pdfObjectUrl);
    };
  }, [pdfObjectUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeText = useMemo(() => {
    if (sourceMode === 'paste') return pastedText;
    return parsedDoc?.extractedText ?? '';
  }, [sourceMode, pastedText, parsedDoc]);

  const liveStats = useMemo(() => parseRawTextStats(activeText), [activeText]);
  const screenplayBlocks = useMemo(
    () => parseScreenplayBlocks(activeText.slice(0, 20000)),
    [activeText]
  );

  const activeSheet = parsedDoc?.sheets?.[activeSheetIdx] ?? null;

  const filteredSheetRows = useMemo(() => {
    if (!activeSheet) return [];
    const q = sheetSearch.trim().toLowerCase();
    if (!q) return activeSheet.rows;
    return activeSheet.rows.filter((row) =>
      row.some((cell) => cell.toLowerCase().includes(q))
    );
  }, [activeSheet, sheetSearch]);

  if (!open) return null;

  const clearDocument = () => {
    if (pdfObjectUrl) URL.revokeObjectURL(pdfObjectUrl);
    setPdfObjectUrl(null);
    setPdfBase64Cache(null);
    setParsedDoc(null);
    setExtractedScenes([]);
    setActiveSheetIdx(0);
    setSheetSearch('');
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileSelected = async (file: File) => {
    setErrorMsg(null);
    const kind = detectScriptFileKind(file.name, file.type);
    if (kind === 'unsupported') {
      setErrorMsg(
        'فرمت این فایل پشتیبانی نمی‌شود. فرمت‌های مجاز: PDF، Word (.docx)، Excel (.xlsx / .xls / .csv) و فایل متنی.'
      );
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('حجم فایل باید کمتر از ۱۰ مگابایت باشد.');
      return;
    }

    clearDocument();
    setSourceMode('file');
    setParsing(true);

    try {
      if (kind === 'pdf') {
        const objUrl = URL.createObjectURL(file);
        setPdfObjectUrl(objUrl);
      }

      const dataUrl = await readFileAsDataUrl(file);
      if (kind === 'pdf') {
        setPdfBase64Cache(dataUrl);
      }

      const headers = await getAuthHeaders();
      const res = await fetch('/api/scripts/parse-file', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          dataBase64: dataUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error || 'خواندن و تحلیل اولیه فایل ناموفق بود.');
      }

      const payload = json.data as ParsedDocumentPayload;
      setParsedDoc(payload);

      if (payload.kind === 'pdf') {
        setPreviewTab('visual');
      } else if (payload.kind === 'excel') {
        setPreviewTab('visual');
        // Instant automatic Excel-to-scenes preview if recognizable headers exist
        const firstSheet = payload.sheets?.[0];
        if (firstSheet) {
          const directScenes = parseExcelSheetToScenes(
            firstSheet,
            episodeNumber > 0 ? episodeNumber : undefined
          );
          if (directScenes.length > 0) {
            setExtractedScenes(directScenes);
          }
        }
      } else {
        setPreviewTab('screenplay');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در بارگذاری فایل');
    } finally {
      setParsing(false);
    }
  };

  const handleDirectExcelConvert = () => {
    if (!activeSheet) return;
    setErrorMsg(null);
    const converted = parseExcelSheetToScenes(
      activeSheet,
      episodeNumber > 0 ? episodeNumber : undefined
    );
    if (converted.length === 0) {
      setErrorMsg(
        'ستون‌های این شیت به‌صورت خودکار شناسایی نشدند (مثلاً «شماره سکانس»، «عنوان»، «لوکیشن»). می‌توانید از «تحلیل هوشمند با AI» استفاده کنید.'
      );
      return;
    }
    setExtractedScenes(converted);
  };

  const handleRunAiAnalysis = async () => {
    setErrorMsg(null);
    const useNativePdf =
      sourceMode === 'file' &&
      parsedDoc?.kind === 'pdf' &&
      pdfBase64Cache &&
      (parsedDoc.isLikelyScanned || activeText.trim().length < 80);

    if (!useNativePdf && activeText.trim().length < 25) {
      setErrorMsg('ابتدا فایل فیلم‌نامه را بارگذاری کنید یا حداقل ۲۵ کاراکتر متن وارد کنید.');
      return;
    }

    setAnalyzing(true);
    try {
      const scenes = await onRunAiImport({
        rawScript: activeText.trim(),
        episodeNumber: episodeNumber > 0 ? episodeNumber : undefined,
        pdfBase64: useNativePdf ? pdfBase64Cache : undefined,
        fileName: parsedDoc?.fileName,
      });
      setExtractedScenes(scenes);
      if (scenes.length === 0) {
        setErrorMsg('سکانسی شناسایی نشد؛ لطفاً متن یا فایل را بررسی کنید.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در تحلیل هوشمند فیلم‌نامه');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRemovePreviewScene = (index: number) => {
    setExtractedScenes((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdatePreviewScene = (
    index: number,
    patch: Partial<Pick<AiScriptImportScene, 'sceneNumber' | 'title' | 'location'>>
  ) => {
    setExtractedScenes((prev) =>
      prev.map((sc, idx) => (idx === index ? { ...sc, ...patch } : sc))
    );
  };

  const handleCommit = async () => {
    if (extractedScenes.length === 0) return;
    setCommitting(true);
    setErrorMsg(null);
    try {
      await onConfirmImport(extractedScenes);
      clearDocument();
      setPastedText('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ثبت سکانس‌ها در پروژه');
    } finally {
      setCommitting(false);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="w-full max-w-6xl h-[90vh] flex flex-col studio-surface border border-line rounded-2xl shadow-[var(--cl-shadow-overlay)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="استودیو ورود و تحلیل فیلم‌نامه"
      >
        {/* Minimal International Studio Header */}
        <header className="px-5 py-3.5 border-b border-line bg-surface-inset flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink font-display truncate">
              ورود، مشاهده و تحلیل فیلم‌نامه
            </h2>
            <p className="text-[11px] text-ink-muted truncate">
              پشتیبانی کامل از PDF، Word (.docx)، Excel (.xlsx / .csv) و متن فیلم‌نامه
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-0.5 rounded-lg bg-surface border border-line text-xs">
              <button
                type="button"
                onClick={() => setSourceMode('file')}
                className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  sourceMode === 'file'
                    ? 'bg-accent text-accent-ink font-semibold'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                آپلود فایل
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('paste')}
                className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  sourceMode === 'paste'
                    ? 'bg-accent text-accent-ink font-semibold'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                ورود متن
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main 2-Pane Split Workspace */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Right/Main Pane: Upload & Live Multi-Format Document Viewer */}
          <div className="lg:col-span-7 flex flex-col min-h-0 border-b lg:border-b-0 lg:border-l border-line overflow-hidden">
            {sourceMode === 'file' ? (
              !parsedDoc && !parsing ? (
                <div className="flex-1 p-6 flex items-center justify-center overflow-y-auto">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleFileSelected(file);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-full max-w-lg rounded-2xl border-2 border-dashed p-10 text-center space-y-5 cursor-pointer transition ${
                      dragging
                        ? 'border-accent bg-accent-soft/40'
                        : 'border-line-strong hover:border-accent-border bg-surface-inset/50'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={SUPPORTED_SCRIPT_ACCEPT}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileSelected(f);
                      }}
                    />

                    <div className="w-12 h-12 rounded-2xl bg-accent-soft border border-accent-border text-accent-text mx-auto flex items-center justify-center">
                      <UploadCloud className="w-6 h-6" />
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="text-base font-bold text-ink font-display">
                        فایل فیلم‌نامه یا جدول سکانس را اینجا رها کنید
                      </h3>
                      <p className="text-xs text-ink-secondary">
                        یا کلیک کنید و از دستگاه انتخاب نمایید (حداکثر ۱۰ مگابایت)
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-6 pt-2 text-[11px] text-ink-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-rose-500" />
                        PDF
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <FileType2 className="w-4 h-4 text-sky-500" />
                        Word (.docx)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                        Excel (.xlsx / .csv)
                      </span>
                    </div>
                  </div>
                </div>
              ) : parsing ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 text-xs text-ink-secondary">
                  <Loader2 className="w-6 h-6 animate-spin text-accent-text" />
                  <span>در حال خواندن و آماده‌سازی پیش‌نمایش فایل...</span>
                </div>
              ) : parsedDoc ? (
                <>
                  {/* Loaded File Meta Toolbar */}
                  <div className="px-4 py-2.5 border-b border-line bg-surface flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-accent-text shrink-0">
                        {renderKindIcon(parsedDoc.kind, 'w-4 h-4')}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink truncate">
                          {parsedDoc.fileName}
                        </div>
                        <div className="text-[11px] text-ink-muted tabular-nums-mono">
                          {getFileKindLabel(parsedDoc.kind)} · {formatFileSizeFa(parsedDoc.sizeBytes)}
                          {parsedDoc.pdfPageCount
                            ? ` · ${toPersianDigits(parsedDoc.pdfPageCount)} صفحه`
                            : parsedDoc.sheets
                              ? ` · ${toPersianDigits(parsedDoc.sheets.length)} شیت`
                              : ` · ${toPersianDigits(parsedDoc.wordCount)} کلمه`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="flex items-center p-0.5 rounded-lg bg-surface-inset border border-line text-[11px]">
                        {parsedDoc.kind === 'pdf' && (
                          <button
                            type="button"
                            onClick={() => setPreviewTab('visual')}
                            className={`px-2.5 py-1 rounded-md cursor-pointer ${
                              previewTab === 'visual'
                                ? 'bg-surface text-ink font-semibold'
                                : 'text-ink-muted hover:text-ink'
                            }`}
                          >
                            مشاهده PDF
                          </button>
                        )}
                        {parsedDoc.kind === 'excel' && (
                          <button
                            type="button"
                            onClick={() => setPreviewTab('visual')}
                            className={`px-2.5 py-1 rounded-md cursor-pointer ${
                              previewTab === 'visual'
                                ? 'bg-surface text-ink font-semibold'
                                : 'text-ink-muted hover:text-ink'
                            }`}
                          >
                            جدول اکسل
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewTab('screenplay')}
                          className={`px-2.5 py-1 rounded-md cursor-pointer ${
                            previewTab === 'screenplay'
                              ? 'bg-surface text-ink font-semibold'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          نمای فیلم‌نامه
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTab('raw')}
                          className={`px-2.5 py-1 rounded-md cursor-pointer ${
                            previewTab === 'raw'
                              ? 'bg-surface text-ink font-semibold'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          متن خام
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={clearDocument}
                        className="h-7 px-2 rounded-lg text-[11px] text-ink-muted hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                      >
                        تغییر فایل
                      </button>
                    </div>
                  </div>

                  {/* Warnings */}
                  {parsedDoc.warnings && parsedDoc.warnings.length > 0 && (
                    <div className="px-4 py-2 border-b border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2 shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{parsedDoc.warnings.join(' ')}</span>
                    </div>
                  )}

                  {/* Document Viewer Body */}
                  <div className="flex-1 min-h-0 overflow-hidden bg-surface-inset/40">
                    {parsedDoc.kind === 'pdf' && previewTab === 'visual' && pdfObjectUrl && (
                      <iframe
                        src={pdfObjectUrl}
                        title={parsedDoc.fileName}
                        className="w-full h-full border-0 bg-white"
                      />
                    )}

                    {parsedDoc.kind === 'excel' && previewTab === 'visual' && activeSheet && (
                      <div className="h-full flex flex-col overflow-hidden">
                        {/* Sheet Tabs & Search */}
                        <div className="px-3 py-2 border-b border-line bg-surface flex flex-wrap items-center justify-between gap-2 shrink-0">
                          <div className="flex items-center gap-1 overflow-x-auto">
                            {parsedDoc.sheets?.map((sheet, idx) => (
                              <button
                                key={sheet.name}
                                type="button"
                                onClick={() => {
                                  setActiveSheetIdx(idx);
                                  setSheetSearch('');
                                }}
                                className={`px-2.5 py-1 rounded-md text-[11px] whitespace-nowrap cursor-pointer inline-flex items-center gap-1 ${
                                  activeSheetIdx === idx
                                    ? 'bg-accent text-accent-ink font-semibold'
                                    : 'text-ink-secondary hover:bg-surface-hover'
                                }`}
                              >
                                <Table2 className="w-3 h-3" />
                                {sheet.name} ({toPersianDigits(sheet.rowCount)})
                              </button>
                            ))}
                          </div>
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-ink-muted absolute right-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={sheetSearch}
                              onChange={(e) => setSheetSearch(e.target.value)}
                              placeholder="جست‌وجو در جدول..."
                              className="h-7 pr-8 pl-2.5 rounded-md studio-input text-[11px] w-44"
                            />
                          </div>
                        </div>

                        <div className="flex-1 overflow-auto">
                          <table className="w-full text-[11px] border-collapse">
                            <thead className="sticky top-0 bg-surface-elevated border-b border-line z-10">
                              <tr>
                                <th className="py-2 px-2.5 text-right text-ink-muted font-medium border-l border-line w-10">
                                  #
                                </th>
                                {activeSheet.headers.map((h, i) => (
                                  <th
                                    key={i}
                                    className="py-2 px-3 text-right text-ink font-semibold whitespace-nowrap border-l border-line last:border-l-0"
                                  >
                                    {h || `ستون ${toPersianDigits(i + 1)}`}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                              {filteredSheetRows.slice(0, 120).map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-surface-hover/50">
                                  <td className="py-1.5 px-2.5 text-ink-muted tabular-nums-mono border-l border-line">
                                    {toPersianDigits(rIdx + 1)}
                                  </td>
                                  {activeSheet.headers.map((_, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="py-1.5 px-3 text-ink-secondary border-l border-line last:border-l-0 max-w-[220px] truncate"
                                      title={row[cIdx] || ''}
                                    >
                                      {row[cIdx] || '—'}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {previewTab === 'screenplay' && (
                      <div className="h-full overflow-y-auto p-5 sm:p-8">
                        <div className="max-w-[66ch] mx-auto bg-surface border border-line rounded-xl p-6 sm:p-8 space-y-3 text-sm leading-7">
                          {screenplayBlocks.length === 0 ? (
                            <div className="py-10 text-center text-xs text-ink-muted">
                              متن قابل نمایشی استخراج نشد. در صورت اسکن‌بودن PDF، از دکمه «تحلیل هوشمند با AI» استفاده کنید.
                            </div>
                          ) : (
                            screenplayBlocks.slice(0, 300).map((block) => {
                              if (block.type === 'slugline') {
                                return (
                                  <div
                                    key={block.id}
                                    className="pt-4 first:pt-0 pb-1 border-b border-line font-bold text-ink tracking-tight"
                                  >
                                    {block.text}
                                  </div>
                                );
                              }
                              if (block.type === 'character') {
                                return (
                                  <div
                                    key={block.id}
                                    className="pt-2 text-center font-bold text-accent-text text-xs"
                                  >
                                    {block.text}
                                  </div>
                                );
                              }
                              if (block.type === 'parenthetical') {
                                return (
                                  <div
                                    key={block.id}
                                    className="text-center text-xs text-ink-muted italic"
                                  >
                                    {block.text}
                                  </div>
                                );
                              }
                              if (block.type === 'dialogue') {
                                return (
                                  <p
                                    key={block.id}
                                    className="max-w-[44ch] mx-auto text-center text-ink text-sm leading-7"
                                  >
                                    {block.text}
                                  </p>
                                );
                              }
                              if (block.type === 'transition') {
                                return (
                                  <div
                                    key={block.id}
                                    className="pt-2 text-left text-xs font-semibold text-ink-muted"
                                  >
                                    {block.text}
                                  </div>
                                );
                              }
                              return (
                                <p key={block.id} className="text-ink-secondary text-sm leading-7">
                                  {block.text}
                                </p>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}

                    {previewTab === 'raw' && (
                      <div className="h-full overflow-y-auto p-4">
                        <pre className="whitespace-pre-wrap font-sans text-xs leading-7 text-ink-secondary bg-surface border border-line rounded-xl p-4">
                          {activeText || 'متنی استخراج نشده است.'}
                        </pre>
                      </div>
                    )}
                  </div>
                </>
              ) : null
            ) : (
              /* Direct Screenplay Paste Mode */
              <div className="flex-1 flex flex-col p-5 gap-3 min-h-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">متن فیلم‌نامه (فارسی / Fountain)</span>
                  <span className="text-ink-muted tabular-nums-mono">
                    {toPersianDigits(liveStats.wordCount)} کلمه ·{' '}
                    {toPersianDigits(liveStats.detectedSceneHeadings)} سرتیتر سکانس
                  </span>
                </div>
                <textarea
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder={
                    'سکانس ۱ - داخلی. کافه نادری - شب\nآرش کنار پنجره نشسته است و پاکت زرد را روی میز می‌گذارد.\n\nآرش:\n(آرام)\nباید همین امشب تصمیم بگیریم.'
                  }
                  className="flex-1 w-full rounded-xl studio-input p-4 text-sm leading-7 resize-none"
                />
              </div>
            )}
          </div>

          {/* Left Pane: Analysis Controls & Extracted Scene Breakdown */}
          <div className="lg:col-span-5 flex flex-col min-h-0 overflow-hidden bg-surface">
            {/* Compact Analysis Bar */}
            <div className="p-4 border-b border-line space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-ink">تجزیه و استخراج سکانس‌ها</span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <span>قسمت:</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={episodeNumber}
                    onChange={(e) => setEpisodeNumber(Number(e.target.value) || 0)}
                    className="w-14 h-7 px-2 rounded-md studio-input text-xs tabular-nums-mono"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={analyzing || parsing || (sourceMode === 'paste' && pastedText.trim().length < 25) || (sourceMode === 'file' && !parsedDoc)}
                  onClick={() => void handleRunAiAnalysis()}
                  className="flex-1 h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {analyzing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {analyzing ? 'در حال تحلیل هوشمند...' : 'تحلیل هوشمند با AI'}
                  </span>
                </button>

                {parsedDoc?.kind === 'excel' && activeSheet && (
                  <button
                    type="button"
                    onClick={handleDirectExcelConvert}
                    className="h-10 px-3 rounded-xl border border-line bg-surface-elevated hover:bg-surface-hover text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
                  >
                    خواندن مستقیم اکسل
                  </button>
                )}
              </div>

              {errorMsg && (
                <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-[11px] text-red-600 dark:text-red-300">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Extracted Scenes Preview List */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-line">
              {extractedScenes.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <div className="text-xs font-semibold text-ink-secondary">
                    هنوز سکانسی استخراج نشده است
                  </div>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    پس از بارگذاری فایل PDF، Word یا Excel و زدن دکمه «تحلیل هوشمند با AI»، سکانس‌ها و عناصر تولید اینجا جهت بازبینی نمایش داده می‌شوند.
                  </p>
                </div>
              ) : (
                extractedScenes.map((sc, idx) => (
                  <div key={`${sc.sceneNumber}_${idx}`} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <input
                          type="text"
                          value={sc.sceneNumber}
                          onChange={(e) =>
                            handleUpdatePreviewScene(idx, { sceneNumber: e.target.value })
                          }
                          aria-label="شماره سکانس"
                          className="w-14 h-7 px-2 rounded-md studio-input text-[11px] font-bold tabular-nums-mono shrink-0"
                        />
                        <input
                          type="text"
                          value={sc.title}
                          onChange={(e) =>
                            handleUpdatePreviewScene(idx, { title: e.target.value })
                          }
                          aria-label="عنوان سکانس"
                          className="flex-1 min-w-0 h-7 px-2 rounded-md studio-input text-xs font-medium"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePreviewScene(idx)}
                        aria-label="حذف سکانس از لیست"
                        className="h-7 w-7 rounded-md text-ink-muted hover:text-red-500 hover:bg-red-500/10 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
                      <span>{INT_EXT_FA[sc.intExt]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{DAY_NIGHT_FA[sc.dayNight]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums-mono">{toPersianDigits(sc.eighths)}/۸ صفحه</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{sc.location}</span>
                    </div>

                    {sc.elements.length > 0 && (
                      <div className="text-[11px] text-ink-secondary line-clamp-1">
                        عناصر ({toPersianDigits(sc.elements.length)}):{' '}
                        {sc.elements
                          .slice(0, 6)
                          .map((el) => el.name)
                          .join('، ')}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Footer Commit Action */}
            <div className="p-4 border-t border-line bg-surface-inset flex items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-ink-muted tabular-nums-mono">
                {extractedScenes.length > 0
                  ? `${toPersianDigits(extractedScenes.length)} سکانس آماده ثبت`
                  : 'منتظر تحلیل فایل'}
              </div>
              <button
                type="button"
                disabled={committing || extractedScenes.length === 0}
                onClick={() => void handleCommit()}
                className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
              >
                {committing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>
                  {committing ? 'در حال ثبت...' : 'تأیید و افزودن به پروژه'}
                </span>
                {!committing && <ArrowLeft className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};
