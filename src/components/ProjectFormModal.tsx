import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Clapperboard, Pencil, X } from 'lucide-react';
import { parseProjectMutationError } from '../domain/projectPayload';
import {
  ClacketProject,
  PRODUCTION_TYPE_LABELS,
  ProductionType,
  ProjectLifecycleStatus,
} from '../types/clacket';

export const PROJECT_STATUS_LABELS: Record<ProjectLifecycleStatus, string> = {
  pre_production: 'پیش‌تولید',
  shooting: 'در حال فیلم‌برداری',
  post_production: 'پس‌تولید',
  wrapped: 'پایان پروژه',
};

export type ProjectPayloadInput = Omit<
  ClacketProject,
  'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'
>;

export type ProjectPatchInput = Partial<
  Pick<
    ClacketProject,
    'title' | 'productionType' | 'status' | 'directorName' | 'startDateIso' | 'summary'
  >
>;

interface ProjectFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialProject?: ClacketProject | null;
  onClose: () => void;
  onCreate?: (payload: ProjectPayloadInput, withStarterTemplate: boolean) => Promise<void>;
  onUpdate?: (projectId: string, patch: ProjectPatchInput) => Promise<void>;
}

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  open,
  mode,
  initialProject = null,
  onClose,
  onCreate,
  onUpdate,
}) => {
  const isEdit = mode === 'edit';

  const [title, setTitle] = useState('');
  const [productionType, setProductionType] = useState<ProductionType>('feature');
  const [status, setStatus] = useState<ProjectLifecycleStatus>('pre_production');
  const [directorName, setDirectorName] = useState('');
  const [startDateIso, setStartDateIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState('');
  const [withStarterTemplate, setWithStarterTemplate] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ title: string; detail: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; directorName?: string }>({});

  const titleRef = useRef<HTMLInputElement>(null);
  const directorRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    setFieldErrors({});
    if (isEdit && initialProject) {
      setTitle(initialProject.title);
      setProductionType(initialProject.productionType);
      setStatus(initialProject.status);
      setDirectorName(initialProject.directorName ?? '');
      setStartDateIso(initialProject.startDateIso ?? new Date().toISOString().slice(0, 10));
      setSummary(initialProject.summary ?? '');
    } else {
      setTitle('');
      setProductionType('feature');
      setStatus('pre_production');
      setDirectorName('');
      setStartDateIso(new Date().toISOString().slice(0, 10));
      setSummary('');
      setWithStarterTemplate(true);
    }
    const timer = window.setTimeout(() => {
      titleRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, isEdit, initialProject]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open || typeof document === 'undefined') return null;
  if (isEdit && !initialProject) return null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const resolvedTitle = title.trim() || String(fd.get('projectTitle') ?? '').trim();
    const resolvedDirector = directorName.trim() || String(fd.get('directorName') ?? '').trim();
    const resolvedSummary = summary.trim() || String(fd.get('projectSummary') ?? '').trim();

    const nextErrors: { title?: string; directorName?: string } = {};
    if (!resolvedTitle) nextErrors.title = 'لطفاً نام پروژه را وارد کنید.';
    if (!resolvedDirector) nextErrors.directorName = 'لطفاً نام کارگردان را وارد کنید.';
    if (nextErrors.title || nextErrors.directorName) {
      setFieldErrors(nextErrors);
      setSubmitError(null);
      if (nextErrors.title) titleRef.current?.focus();
      else directorRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      const safeDate = startDateIso || new Date().toISOString().slice(0, 10);
      if (isEdit && initialProject && onUpdate) {
        await onUpdate(initialProject.projectId, {
          title: resolvedTitle,
          productionType,
          status,
          directorName: resolvedDirector,
          startDateIso: safeDate,
          summary: resolvedSummary,
        });
      } else if (!isEdit && onCreate) {
        await onCreate(
          {
            title: resolvedTitle,
            productionType,
            status,
            directorName: resolvedDirector,
            startDateIso: safeDate,
            summary:
              resolvedSummary ||
              `پروژه ${PRODUCTION_TYPE_LABELS[productionType]} به کارگردانی ${resolvedDirector}`,
          },
          withStarterTemplate
        );
      }
      onClose();
    } catch (err) {
      setSubmitError(parseProjectMutationError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-form-modal-title"
        className="my-auto w-full max-w-lg rounded-2xl border border-line bg-surface shadow-[var(--cl-shadow-overlay)]"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              {isEdit ? <Pencil className="h-4 w-4" /> : <Clapperboard className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <h3
                id="project-form-modal-title"
                className="text-sm font-bold text-ink font-display truncate"
              >
                {isEdit ? 'ویرایش مشخصات پروژه' : 'ایجاد پروژه جدید'}
              </h3>
              <p className="text-[11px] text-ink-muted truncate">
                {isEdit
                  ? initialProject?.title
                  : 'فضای کاری مستقل برای فیلم‌نامه، زمان‌بندی، آفیش و عوامل'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="بستن"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-5 text-xs">
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-500"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-bold">{submitError.title}</div>
                <div className="mt-1 break-words text-[11px] leading-relaxed opacity-95">
                  {submitError.detail}
                </div>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="clacket-project-title-input"
              className="mb-1.5 block font-semibold text-ink-secondary"
            >
              نام پروژه *
            </label>
            <input
              id="clacket-project-title-input"
              ref={titleRef}
              name="projectTitle"
              type="text"
              autoComplete="off"
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.title)}
              maxLength={160}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title) {
                  setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }
                if (submitError) setSubmitError(null);
              }}
              placeholder="مثلاً: شب‌های تهران"
              className={`w-full rounded-xl border bg-surface-inset px-3 py-2.5 text-ink placeholder:text-ink-muted focus:outline-none transition-colors ${
                fieldErrors.title
                  ? 'border-rose-500 focus:border-rose-500'
                  : 'border-line focus:border-accent-border'
              }`}
            />
            {fieldErrors.title && (
              <p role="alert" className="mt-1 text-[11px] font-medium text-rose-500">
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="clacket-project-type-select"
                className="mb-1.5 block font-semibold text-ink-secondary"
              >
                نوع تولید
              </label>
              <select
                id="clacket-project-type-select"
                value={productionType}
                onChange={(e) => setProductionType(e.target.value as ProductionType)}
                className="w-full rounded-xl border border-line bg-surface-inset px-3 py-2.5 text-ink focus:border-accent-border focus:outline-none"
              >
                {(Object.keys(PRODUCTION_TYPE_LABELS) as ProductionType[]).map((k) => (
                  <option key={k} value={k}>
                    {PRODUCTION_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="clacket-project-status-select"
                className="mb-1.5 block font-semibold text-ink-secondary"
              >
                فاز فعلی
              </label>
              <select
                id="clacket-project-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectLifecycleStatus)}
                className="w-full rounded-xl border border-line bg-surface-inset px-3 py-2.5 text-ink focus:border-accent-border focus:outline-none"
              >
                {(Object.keys(PROJECT_STATUS_LABELS) as ProjectLifecycleStatus[]).map((k) => (
                  <option key={k} value={k}>
                    {PROJECT_STATUS_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="clacket-project-director-input"
                className="mb-1.5 block font-semibold text-ink-secondary"
              >
                کارگردان *
              </label>
              <input
                id="clacket-project-director-input"
                ref={directorRef}
                name="directorName"
                type="text"
                autoComplete="off"
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.directorName)}
                maxLength={120}
                value={directorName}
                onChange={(e) => {
                  setDirectorName(e.target.value);
                  if (fieldErrors.directorName) {
                    setFieldErrors((prev) => ({ ...prev, directorName: undefined }));
                  }
                  if (submitError) setSubmitError(null);
                }}
                placeholder="نام کارگردان"
                className={`w-full rounded-xl border bg-surface-inset px-3 py-2.5 text-ink placeholder:text-ink-muted focus:outline-none transition-colors ${
                  fieldErrors.directorName
                    ? 'border-rose-500 focus:border-rose-500'
                    : 'border-line focus:border-accent-border'
                }`}
              />
              {fieldErrors.directorName && (
                <p role="alert" className="mt-1 text-[11px] font-medium text-rose-500">
                  {fieldErrors.directorName}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="clacket-project-date-input"
                className="mb-1.5 block font-semibold text-ink-secondary"
              >
                تاریخ شروع (میلادی)
              </label>
              <input
                id="clacket-project-date-input"
                name="startDateIso"
                type="date"
                value={startDateIso}
                onChange={(e) => setStartDateIso(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-inset px-3 py-2.5 font-mono text-ink tabular-nums focus:border-accent-border focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="clacket-project-summary-input"
              className="mb-1.5 block font-semibold text-ink-secondary"
            >
              خلاصه کوتاه (Logline)
            </label>
            <textarea
              id="clacket-project-summary-input"
              name="projectSummary"
              rows={2}
              maxLength={600}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="یک خط درباره داستان یا هدف پروژه..."
              className="w-full rounded-xl border border-line bg-surface-inset px-3 py-2.5 text-ink placeholder:text-ink-muted focus:border-accent-border focus:outline-none resize-none"
            />
          </div>

          {!isEdit && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface-inset px-3.5 py-2.5">
              <input
                type="checkbox"
                checked={withStarterTemplate}
                onChange={(e) => setWithStarterTemplate(e.target.checked)}
                className="h-4 w-4 accent-[var(--cl-accent)]"
              />
              <span className="text-ink-secondary">
                ساخت قالب شروع آماده (سکانس اول، آفیش روز ۱ و ردیف پایه بودجه)
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-10 rounded-xl border border-line px-4 font-medium text-ink-secondary hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-xl bg-accent hover:bg-accent-hover px-5 font-semibold text-accent-ink transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {submitting
                ? isEdit
                  ? 'در حال ذخیره...'
                  : 'در حال ساخت پروژه...'
                : isEdit
                ? 'ذخیره تغییرات'
                : 'ایجاد و ورود به پروژه'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
