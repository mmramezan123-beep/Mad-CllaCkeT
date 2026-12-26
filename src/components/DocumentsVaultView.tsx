import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Link2,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEPARTMENT_LABELS,
  DepartmentId,
  ProjectDocument,
  RoleLevel,
  SCRIPT_REVISION_META,
  ScriptRevisionColor,
} from '../types/clacket';
import { sanitizeMediaUrl } from '../domain/productionEngines';
import {
  getLocalMediaRecord,
  resolveLocalMediaObjectUrl,
  saveLocalMediaFile,
} from '../services/localMediaVault';
import { formatJalaliDate } from '../utils/jalali';

interface DocumentsVaultProps {
  effectiveRole: RoleLevel;
  effectiveDept: DepartmentId;
  uploaderName: string;
  documents: ProjectDocument[];
  onCreateDocument: (
    payload: Omit<
      ProjectDocument,
      'docId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onUpdateDocument?: (
    docId: string,
    patch: Partial<Pick<ProjectDocument, 'title' | 'version' | 'revisionColor' | 'summary'>>
  ) => Promise<void>;
  onDeleteDocument?: (docId: string) => Promise<void>;
}

const DOC_CATEGORY_LABELS: Record<ProjectDocument['category'], string> = {
  script: 'فیلمنامه',
  shotlist: 'دکوپاژ و شات‌لیست',
  storyboard: 'استوری‌بورد و دکور',
  dailies: 'گزارش راش',
  logistics: 'مجوزها و لجستیک',
  editing: 'مستندات تدوین',
};

export const DocumentsVaultView: React.FC<DocumentsVaultProps> = ({
  effectiveRole,
  effectiveDept,
  uploaderName,
  documents,
  onCreateDocument,
  onUpdateDocument,
  onDeleteDocument,
}) => {
  const [deptFilter, setDeptFilter] = useState<'all' | DepartmentId>('all');
  const [revFilter, setRevFilter] = useState<'all' | ScriptRevisionColor>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ProjectDocument['category']>('script');
  const [department, setDepartment] = useState<DepartmentId>(
    effectiveRole === 'L2' ? effectiveDept : 'management'
  );
  const [version, setVersion] = useState('v2.1');
  const [revisionColor, setRevisionColor] = useState<ScriptRevisionColor>('white');
  const [summary, setSummary] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Preview Modal State
  const [previewDoc, setPreviewDoc] = useState<ProjectDocument | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editVersion, setEditVersion] = useState('');
  const [editRevColor, setEditRevColor] = useState<ScriptRevisionColor>('white');
  const [editSummary, setEditSummary] = useState('');
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);

  const canWrite = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canDelete = effectiveRole === 'L1';
  const isReadOnly = effectiveRole === 'L3';

  const startEditDoc = (doc: ProjectDocument) => {
    setEditingDocId(doc.docId);
    setEditTitle(doc.title);
    setEditVersion(doc.version);
    setEditRevColor(doc.revisionColor ?? 'white');
    setEditSummary(doc.summary);
    setConfirmDeleteDocId(null);
  };

  const commitEditDoc = async (docId: string) => {
    if (!onUpdateDocument || !editTitle.trim()) return;
    setSaving(true);
    try {
      await onUpdateDocument(docId, {
        title: editTitle.trim(),
        version: editVersion.trim() || 'v1.0',
        revisionColor: editRevColor,
        summary: editSummary.trim(),
      });
      setEditingDocId(null);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    setPreviewSrc(null);
    setPreviewText(null);
    setPreviewMime('');

    async function loadPreview() {
      if (!previewDoc) return;
      setPreviewLoading(true);
      try {
        if (previewDoc.localMediaId) {
          const rec = await getLocalMediaRecord(previewDoc.localMediaId);
          if (rec && !cancelled) {
            setPreviewMime(rec.mimeType || previewDoc.mimeType || '');
            if (
              rec.mimeType.startsWith('text/') ||
              rec.name.endsWith('.txt') ||
              rec.name.endsWith('.fountain')
            ) {
              const txt = await rec.blob.text();
              if (!cancelled) setPreviewText(txt);
            }
            const url = await resolveLocalMediaObjectUrl(previewDoc.localMediaId);
            if (url && !cancelled) {
              revoked = url;
              setPreviewSrc(url);
            }
            return;
          }
        }
        const safe = sanitizeMediaUrl(previewDoc.attachmentUrl);
        if (safe && !cancelled) {
          setPreviewSrc(safe);
          setPreviewMime(previewDoc.mimeType || '');
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }

    loadPreview();
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [previewDoc?.docId]);

  const visibleDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((d) => {
      if (effectiveRole === 'L2' && deptFilter === 'all') {
        if (d.department !== effectiveDept && d.department !== 'management') return false;
      } else if (deptFilter !== 'all' && d.department !== deptFilter) {
        return false;
      }
      if (revFilter !== 'all' && (d.revisionColor ?? 'white') !== revFilter) {
        return false;
      }
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        d.version.toLowerCase().includes(q) ||
        (d.fileName ?? '').toLowerCase().includes(q) ||
        DOC_CATEGORY_LABELS[d.category].toLowerCase().includes(q)
      );
    });
  }, [documents, effectiveRole, effectiveDept, deptFilter, revFilter, searchQuery]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      let localMediaId: string | undefined;
      let fileName: string | undefined;
      let mimeType: string | undefined;

      if (selectedFile) {
        const saved = await saveLocalMediaFile(selectedFile);
        localMediaId = saved.id;
        fileName = saved.name;
        mimeType = saved.mimeType;
      }

      const safeUrl = sanitizeMediaUrl(attachmentUrl) ?? undefined;

      await onCreateDocument({
        title: title.trim(),
        category,
        department,
        version: version.trim() || 'v1.0',
        revisionColor,
        summary: summary.trim(),
        attachmentUrl: safeUrl,
        localMediaId,
        fileName,
        mimeType,
        uploadedByName: uploaderName,
      });
      setTitle('');
      setSummary('');
      setAttachmentUrl('');
      setSelectedFile(null);
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="studio-stack">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">
            مخزن اسناد، فیلمنامه و رنگ‌بندی بازبینی (Revision Vault)
          </h1>
          <p className="text-xs text-ink-secondary mt-1">
            {isReadOnly
              ? 'سطح L3: دسترسی شما به اسناد فیلمنامه، دکوپاژ و تدوین به‌صورت فقط‌خواندنی (Read-Only) است.'
              : 'بارگذاری واقعی PDF/تصویر/فیلمنامه، پیش‌نمایش درون‌برنامه‌ای و کدگذاری رنگ نسخه استاندارد سینما'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی سند، فایل یا نسخه..."
              className="h-9 pr-8 pl-3 rounded-xl studio-input text-xs w-48"
            />
          </div>

          <select
            aria-label="فیلتر رنگ نسخه"
            value={revFilter}
            onChange={(e) => setRevFilter(e.target.value as 'all' | ScriptRevisionColor)}
            className="h-9 px-2.5 rounded-xl studio-input text-xs"
          >
            <option value="all">همه رنگ‌های بازبینی</option>
            {(Object.keys(SCRIPT_REVISION_META) as ScriptRevisionColor[]).map((c) => (
              <option key={c} value={c}>
                {SCRIPT_REVISION_META[c].label}
              </option>
            ))}
          </select>

          {isReadOnly && (
            <span className="text-xs text-accent-text inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent-soft border border-accent-border">
              <Lock className="w-3.5 h-3.5" /> فقط‌خواندنی (L3)
            </span>
          )}

          {effectiveRole === 'L1' && (
            <select
              aria-label="فیلتر دپارتمان"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value as 'all' | DepartmentId)}
              className="h-9 px-3 rounded-xl studio-input text-xs"
            >
              <option value="all">همه دپارتمان‌ها</option>
              {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}

          {canWrite && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setShowAdd((v) => !v)}
              className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              آپلود سند / نسخه جدید
            </motion.button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showAdd && canWrite && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onSubmit={handleCreate}
            className="studio-surface border-accent-border studio-card-pad rounded-2xl space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="عنوان سند (مثلاً فیلمنامه نهایی — بازنویسی آبی)"
                className="md:col-span-2 h-9 px-3 rounded-xl studio-input text-xs"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProjectDocument['category'])}
                className="h-9 px-2.5 rounded-xl studio-input text-xs"
              >
                {Object.entries(DOC_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="نسخه (مثلاً v2.2)"
                className="h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={department}
                disabled={effectiveRole === 'L2'}
                onChange={(e) => setDepartment(e.target.value as DepartmentId)}
                className="h-9 px-2.5 rounded-xl studio-input text-xs disabled:opacity-60"
              >
                {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                value={revisionColor}
                onChange={(e) => setRevisionColor(e.target.value as ScriptRevisionColor)}
                className="h-9 px-2.5 rounded-xl studio-input text-xs"
              >
                {(Object.keys(SCRIPT_REVISION_META) as ScriptRevisionColor[]).map((c) => (
                  <option key={c} value={c}>
                    رنگ بازبینی: {SCRIPT_REVISION_META[c].label}
                  </option>
                ))}
              </select>

              <input
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="خلاصه تغییرات این نسخه..."
                className="md:col-span-2 h-9 px-3 rounded-xl studio-input text-xs"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-line bg-surface-elevated/40 p-3">
              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
                  <Upload className="w-3.5 h-3.5 text-accent-text" />
                  آپلود فایل واقعی (PDF، تصویر، TXT یا Fountain)
                </label>
                <input
                  type="file"
                  accept=".pdf,image/*,.txt,.fountain"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="w-full text-[11px] text-ink-secondary file:ml-2 file:rounded-lg file:border-0 file:bg-accent-soft file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-accent-text"
                />
              </div>
              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
                  <Link2 className="w-3.5 h-3.5 text-accent-text" />
                  یا لینک مستقیم ابری (https://)
                </label>
                <input
                  dir="ltr"
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  placeholder="https://drive.example.com/script-v2.pdf"
                  className="w-full h-8 px-2.5 rounded-lg studio-input text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3 py-1.5 text-xs text-ink-secondary hover:text-ink cursor-pointer"
              >
                لغو
              </button>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                disabled={saving}
                className="px-4 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'در حال ذخیره...' : 'ثبت سند در مخزن'}
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {visibleDocs.length === 0 ? (
        <div className="studio-surface rounded-2xl p-10 text-center space-y-2">
          <FileText className="w-8 h-8 text-ink-muted mx-auto" />
          <p className="text-sm text-ink-secondary">سندی مطابق فیلتر یا جستجوی فعلی یافت نشد.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleDocs.map((d) => {
            const rev = SCRIPT_REVISION_META[d.revisionColor ?? 'white'];
            const hasAttachment = Boolean(d.localMediaId || sanitizeMediaUrl(d.attachmentUrl));
            return (
              <div
                key={d.docId}
                className="studio-surface studio-card-pad rounded-2xl flex flex-col justify-between gap-4 hover:border-line-strong transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-ink-secondary">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-line-strong shrink-0"
                        style={{ backgroundColor: rev.dotHex }}
                        title={rev.label}
                      />
                      {DOC_CATEGORY_LABELS[d.category]} · {DEPARTMENT_LABELS[d.department]}
                    </span>
                    <span className="tabular-nums-mono text-accent-text font-semibold">
                      {d.version}
                    </span>
                  </div>
                  {editingDocId === d.docId ? (
                    <div className="space-y-2 rounded-xl border border-accent-border bg-surface-elevated/40 p-3 text-xs">
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg studio-input"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={editVersion}
                          onChange={(e) => setEditVersion(e.target.value)}
                          className="h-8 px-2.5 rounded-lg studio-input tabular-nums-mono"
                        />
                        <select
                          value={editRevColor}
                          onChange={(e) => setEditRevColor(e.target.value as ScriptRevisionColor)}
                          className="h-8 px-2 rounded-lg studio-input"
                        >
                          {(Object.keys(SCRIPT_REVISION_META) as ScriptRevisionColor[]).map((c) => (
                            <option key={c} value={c}>
                              {SCRIPT_REVISION_META[c].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={editSummary}
                        onChange={(e) => setEditSummary(e.target.value)}
                        className="w-full p-2 rounded-lg studio-input"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingDocId(null)}
                          className="px-2 py-1 text-ink-secondary hover:text-ink cursor-pointer"
                        >
                          لغو
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => commitEditDoc(d.docId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1 font-bold text-accent-ink cursor-pointer"
                        >
                          <Save className="w-3 h-3" /> ذخیره
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start gap-2.5">
                        <FileText className="w-4 h-4 text-ink-muted mt-0.5 shrink-0" />
                        <h2 className="font-display text-sm font-bold text-ink leading-snug">{d.title}</h2>
                      </div>
                      <p className="text-xs text-ink-secondary leading-relaxed">{d.summary}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                        <span>نسخه: {rev.label}</span>
                        {d.fileName && (
                          <span className="inline-flex items-center gap-1 text-accent-text font-medium">
                            <Paperclip className="w-3 h-3" />
                            {d.fileName}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>

                <div className="pt-3 border-t border-line flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <span>
                    بارگذاری: {d.uploadedByName} ·{' '}
                    {d.updatedAt ? formatJalaliDate(d.updatedAt.toDate(), 'short') : 'به‌روز'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {hasAttachment && (
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(d)}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-text hover:bg-accent hover:text-accent-ink cursor-pointer transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        پیش‌نمایش
                      </button>
                    )}
                    {canWrite && onUpdateDocument && editingDocId !== d.docId && (
                      <button
                        type="button"
                        onClick={() => startEditDoc(d)}
                        title="ویرایش سند"
                        className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDelete && onDeleteDocument && (
                      confirmDeleteDocId === d.docId ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteDocument(d.docId);
                            setConfirmDeleteDocId(null);
                          }}
                          className="rounded-lg bg-rose-500/20 px-2 py-1 text-[11px] font-bold text-rose-400 hover:bg-rose-500/30 cursor-pointer"
                        >
                          حذف؟
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDocId(d.docId)}
                          title="حذف سند"
                          className="p-1.5 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inline File Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-line studio-surface shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div>
                <h3 className="text-sm font-black text-ink">{previewDoc.title}</h3>
                <p className="text-[11px] text-ink-muted">
                  {previewDoc.fileName || previewDoc.version} ·{' '}
                  {SCRIPT_REVISION_META[previewDoc.revisionColor ?? 'white'].label}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewSrc && (
                  <a
                    href={previewSrc}
                    download={previewDoc.fileName || `${previewDoc.title}.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-1.5 text-xs font-semibold text-ink hover:border-accent-border"
                  >
                    {previewDoc.localMediaId ? (
                      <>
                        <Download className="w-3.5 h-3.5 text-accent-text" />
                        دانلود فایل
                      </>
                    ) : (
                      <>
                        <ExternalLink className="w-3.5 h-3.5 text-accent-text" />
                        بازکردن لینک
                      </>
                    )}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="rounded-lg p-1.5 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-surface-elevated/40 p-4 min-h-[380px]">
              {previewLoading ? (
                <div className="flex h-64 items-center justify-center text-xs text-ink-secondary">
                  در حال بارگذاری پیش‌نمایش سند...
                </div>
              ) : previewText !== null ? (
                <pre className="whitespace-pre-wrap rounded-xl border border-line bg-surface p-4 text-xs leading-7 text-ink font-sans">
                  {previewText}
                </pre>
              ) : previewSrc && previewMime.startsWith('image/') ? (
                <img
                  src={previewSrc}
                  alt={previewDoc.title}
                  className="mx-auto max-h-[70vh] rounded-xl object-contain"
                />
              ) : previewSrc ? (
                <iframe
                  title={previewDoc.title}
                  src={previewSrc}
                  className="h-[70vh] w-full rounded-xl border border-line bg-white"
                />
              ) : (
                <div className="flex h-64 items-center justify-center text-xs text-ink-muted">
                  فایل محلی روی این مرورگر یافت نشد یا لینک پیوست معتبر نیست.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
