import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Edit3,
  Eye,
  FileUp,
  Layers,
  Plus,
  Printer,
  Save,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  AiScriptImportScene,
  BREAKDOWN_CATEGORY_META,
  BreakdownCategory,
  BreakdownElement,
  DEPARTMENT_LABELS,
  RoleLevel,
  ScheduleScene,
  ScriptBreakdown,
} from '../types/clacket';
import {
  groupBreakdownElementsByDepartment,
  sanitizeBreakdownElements,
} from '../domain/productionEngines';
import { parseScreenplayBlocks } from '../domain/scriptFileParser';
import { ScriptImportAiOptions, ScriptImportStudio } from './ScriptImportStudio';
import { toPersianDigits } from '../utils/jalali';

interface ScriptBreakdownViewProps {
  roleLevel: RoleLevel;
  userName: string;
  scenes: ScheduleScene[];
  breakdowns: ScriptBreakdown[];
  onSaveBreakdown: (payload: {
    breakdownId?: string;
    sceneId: string;
    sceneNumber: string;
    sceneTitle: string;
    scriptText: string;
    elements: BreakdownElement[];
    version: string;
    updatedByName: string;
  }) => Promise<void>;
  onRunAiBreakdown: (
    sceneTitle: string,
    scriptText: string
  ) => Promise<{ elements: BreakdownElement[]; notes?: string }>;
  onAiImportFullScript?: (opts: ScriptImportAiOptions) => Promise<AiScriptImportScene[]>;
  onConfirmBatchImport?: (importedScenes: AiScriptImportScene[]) => Promise<void>;
  onDispatchElementAlert: (sceneNumber: string, summaryText: string) => Promise<void>;
  onPrintBreakdown?: () => void;
}

const ALL_CATEGORIES = Object.keys(BREAKDOWN_CATEGORY_META) as BreakdownCategory[];

const INT_EXT_SHORT: Record<ScheduleScene['intExt'], string> = {
  INT: 'داخلی',
  EXT: 'خارجی',
  INT_EXT: 'داخلی/خارجی',
};

const DAY_NIGHT_SHORT: Record<ScheduleScene['dayNight'], string> = {
  DAY: 'روز',
  NIGHT: 'شب',
  DAWN: 'سحر',
  DUSK: 'غروب',
};

export function ScriptBreakdownView({
  roleLevel,
  userName,
  scenes,
  breakdowns,
  onSaveBreakdown,
  onRunAiBreakdown,
  onAiImportFullScript,
  onConfirmBatchImport,
  onDispatchElementAlert,
  onPrintBreakdown,
}: ScriptBreakdownViewProps) {
  const canEdit = roleLevel === 'L1' || roleLevel === 'L2';
  const [selectedSceneId, setSelectedSceneId] = useState<string>(scenes[0]?.sceneId ?? '');
  const [sceneSearch, setSceneSearch] = useState('');
  const [editScriptMode, setEditScriptMode] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'elements' | 'departments'>('elements');

  const [sceneTitle, setSceneTitle] = useState('');
  const [scriptText, setScriptText] = useState('');
  const [version, setVersion] = useState('نسخه ۱.۰');
  const [elements, setElements] = useState<BreakdownElement[]>([]);

  const [newElemName, setNewElemName] = useState('');
  const [newElemCategory, setNewElemCategory] = useState<BreakdownCategory>('cast');
  const [newElemQty, setNewElemQty] = useState(1);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<BreakdownCategory | 'all'>('all');

  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [importStudioOpen, setImportStudioOpen] = useState(false);

  const breakdownByScene = useMemo(() => {
    const map = new Map<string, ScriptBreakdown>();
    breakdowns.forEach((b) => map.set(b.sceneId, b));
    return map;
  }, [breakdowns]);

  useEffect(() => {
    if (!selectedSceneId && scenes.length > 0) {
      setSelectedSceneId(scenes[0].sceneId);
    }
  }, [scenes, selectedSceneId]);

  const filteredScenes = useMemo(() => {
    const q = sceneSearch.trim().toLowerCase();
    if (!q) return scenes;
    return scenes.filter(
      (s) =>
        s.sceneNumber.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q)
    );
  }, [scenes, sceneSearch]);

  const activeScene = useMemo(
    () => scenes.find((s) => s.sceneId === selectedSceneId) ?? scenes[0] ?? null,
    [scenes, selectedSceneId]
  );

  const activeBreakdown = activeScene ? breakdownByScene.get(activeScene.sceneId) ?? null : null;

  useEffect(() => {
    if (!activeScene) return;
    if (activeBreakdown) {
      setSceneTitle(activeBreakdown.sceneTitle);
      setScriptText(activeBreakdown.scriptText);
      setVersion(activeBreakdown.version || 'نسخه ۱.۰');
      setElements(activeBreakdown.elements ?? []);
    } else {
      setSceneTitle(
        `${INT_EXT_SHORT[activeScene.intExt]}. ${activeScene.location} — ${DAY_NIGHT_SHORT[activeScene.dayNight]}`
      );
      setScriptText('');
      setVersion('نسخه ۱.۰');
      setElements([]);
    }
    setStatusMessage(null);
    setErrorMessage(null);
  }, [activeScene?.sceneId, activeBreakdown?.breakdownId, activeBreakdown?.updatedAt]);

  const deptRollup = useMemo(() => {
    const draftBreakdown: ScriptBreakdown = {
      breakdownId: activeBreakdown?.breakdownId ?? 'draft',
      ownerId: activeBreakdown?.ownerId ?? '',
      projectId: activeBreakdown?.projectId ?? '',
      visibility: 'l1_l3',
      sceneId: activeScene?.sceneId ?? '',
      sceneNumber: activeScene?.sceneNumber ?? '',
      sceneTitle,
      scriptText,
      elements,
      version,
      updatedByName: userName,
    };
    return groupBreakdownElementsByDepartment([draftBreakdown]);
  }, [activeBreakdown, activeScene, sceneTitle, scriptText, elements, version, userName]);

  const filteredElements = useMemo(() => {
    if (activeCategoryFilter === 'all') return elements;
    return elements.filter((e) => e.category === activeCategoryFilter);
  }, [elements, activeCategoryFilter]);

  const formattedBlocks = useMemo(() => parseScreenplayBlocks(scriptText), [scriptText]);

  const highlightTerms = useMemo(
    () =>
      elements
        .map((el) => ({
          short: el.name.split('(')[0].trim(),
          category: el.category,
        }))
        .filter((t) => t.short.length >= 2)
        .sort((a, b) => b.short.length - a.short.length),
    [elements]
  );

  const renderHighlightedText = (text: string) => {
    if (!text || highlightTerms.length === 0) return text;
    const escaped = highlightTerms.map((t) =>
      t.short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    );
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((chunk, idx) => {
      const matched = highlightTerms.find(
        (t) => t.short.toLowerCase() === chunk.toLowerCase()
      );
      if (!matched) return <React.Fragment key={idx}>{chunk}</React.Fragment>;
      const color = BREAKDOWN_CATEGORY_META[matched.category].dotColor;
      return (
        <span
          key={idx}
          style={{
            backgroundColor: `${color}1f`,
            borderBottomColor: color,
          }}
          className="px-0.5 rounded-sm border-b-2 font-semibold text-ink"
          title={BREAKDOWN_CATEGORY_META[matched.category].label}
        >
          {chunk}
        </span>
      );
    });
  };

  const handleAddElement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !newElemName.trim()) return;
    const candidate: BreakdownElement = {
      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: newElemName.trim(),
      category: newElemCategory,
      quantity: Math.max(1, Math.min(500, newElemQty)),
      department: BREAKDOWN_CATEGORY_META[newElemCategory].department,
    };
    setElements((prev) => sanitizeBreakdownElements([...prev, candidate]));
    setNewElemName('');
    setNewElemQty(1);
  };

  const handleRemoveElement = (id: string) => {
    if (!canEdit) return;
    setElements((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSave = async () => {
    if (!canEdit || !activeScene) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      await onSaveBreakdown({
        breakdownId: activeBreakdown?.breakdownId,
        sceneId: activeScene.sceneId,
        sceneNumber: activeScene.sceneNumber,
        sceneTitle: sceneTitle.trim() || activeScene.title,
        scriptText,
        elements: sanitizeBreakdownElements(elements),
        version: version.trim() || 'نسخه ۱.۰',
        updatedByName: userName,
      });
      setStatusMessage('تجزیه سکانس ذخیره شد و برنامه حضور بازیگران به‌روزرسانی گردید.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'خطا در ذخیره تجزیه فیلم‌نامه');
    } finally {
      setSaving(false);
    }
  };

  const handleAiExtract = async () => {
    if (!canEdit || !activeScene) return;
    if (scriptText.trim().length < 15) {
      setErrorMessage('ابتدا متن فیلم‌نامه سکانس را وارد کنید (حداقل ۱۵ کاراکتر).');
      return;
    }
    setAiLoading(true);
    setErrorMessage(null);
    try {
      const result = await onRunAiBreakdown(sceneTitle || activeScene.title, scriptText);
      setElements((prev) => sanitizeBreakdownElements([...prev, ...result.elements]));
      setStatusMessage(
        `${toPersianDigits(result.elements.length)} عنصر توسط هوش مصنوعی استخراج شد. پس از بررسی ذخیره کنید.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'خطا در تحلیل هوشمند سکانس');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDispatchChecklist = async () => {
    if (!canEdit || !activeScene || elements.length === 0) return;
    const summary = ALL_CATEGORIES.map((cat) => {
      const items = elements.filter((e) => e.category === cat);
      if (items.length === 0) return null;
      return `${BREAKDOWN_CATEGORY_META[cat].label}: ${items.map((i) => i.name).join('، ')}`;
    })
      .filter(Boolean)
      .join(' | ');
    await onDispatchElementAlert(activeScene.sceneNumber, summary.slice(0, 450));
    setStatusMessage('چک‌لیست عناصر برای دپارتمان‌ها ارسال شد.');
  };

  return (
    <div className="space-y-5 pb-8" dir="rtl">
      {/* Minimal International Masthead */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-line">
        <div className="space-y-1">
          <div className="text-xs text-ink-muted">
            فیلم‌نامه و تفکیک · {toPersianDigits(scenes.length)} سکانس · {toPersianDigits(breakdowns.length)} سکانس تجزیه‌شده
          </div>
          <h1 className="text-2xl font-bold text-ink font-display tracking-tight">
            استودیو فیلم‌نامه و تجزیه سکانس
          </h1>
          <p className="text-sm text-ink-secondary">
            بارگذاری، مشاهده و تحلیل فایل‌های PDF، Word و Excel و تبدیل خودکار به برنامه فیلم‌برداری
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canEdit && onAiImportFullScript && onConfirmBatchImport && (
            <button
              type="button"
              onClick={() => setImportStudioOpen(true)}
              className="h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <FileUp className="w-4 h-4" />
              <span>افزودن فیلم‌نامه (PDF / Word / Excel)</span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !activeScene}
              className="h-10 px-3.5 rounded-xl border border-line bg-surface hover:bg-surface-hover text-xs font-semibold text-ink inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5 text-accent-text" />
              <span>{saving ? 'ذخیره...' : 'ذخیره'}</span>
            </button>
          )}
          {onPrintBreakdown && breakdowns.length > 0 && (
            <button
              type="button"
              onClick={onPrintBreakdown}
              title="چاپ برگه تجزیه"
              className="h-10 w-10 rounded-xl border border-line bg-surface hover:bg-surface-hover text-ink-secondary hover:text-ink flex items-center justify-center cursor-pointer"
            >
              <Printer className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="px-4 py-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="px-4 py-2.5 rounded-xl border border-red-500/35 bg-red-500/10 text-xs font-medium text-red-600 dark:text-red-300">
          {errorMessage}
        </div>
      )}

      {/* Clean StudioBinder-style 3-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Right Rail: Scene Index */}
        <aside className="xl:col-span-3 studio-surface rounded-2xl overflow-hidden flex flex-col max-h-[76vh]">
          <div className="p-3 border-b border-line space-y-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sceneSearch}
                onChange={(e) => setSceneSearch(e.target.value)}
                placeholder="جست‌وجوی سکانس یا لوکیشن..."
                className="w-full h-9 pr-8 pl-3 rounded-lg studio-input text-xs"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-line">
            {filteredScenes.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-ink-muted">
                سکانسی یافت نشد.
              </div>
            ) : (
              filteredScenes.map((sc) => {
                const bd = breakdownByScene.get(sc.sceneId);
                const count = bd?.elements?.length ?? 0;
                const isSelected = activeScene?.sceneId === sc.sceneId;
                return (
                  <button
                    key={sc.sceneId}
                    type="button"
                    onClick={() => setSelectedSceneId(sc.sceneId)}
                    className={`w-full px-4 py-3 text-right transition-colors cursor-pointer space-y-0.5 ${
                      isSelected
                        ? 'bg-accent-soft/60 text-ink'
                        : 'hover:bg-surface-hover/60 text-ink-secondary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-bold tabular-nums-mono ${
                          isSelected ? 'text-accent-text' : 'text-ink'
                        }`}
                      >
                        سکانس {toPersianDigits(sc.sceneNumber)}
                      </span>
                      <span className="text-[11px] text-ink-muted tabular-nums-mono">
                        {count > 0 ? `${toPersianDigits(count)} عنصر` : 'بدون تگ'}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-ink truncate">{sc.title}</div>
                    <div className="text-[11px] text-ink-muted truncate">
                      {INT_EXT_SHORT[sc.intExt]} · {DAY_NIGHT_SHORT[sc.dayNight]} · {sc.location}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Center Canvas: International Screenplay Sheet */}
        <section className="xl:col-span-6 studio-surface rounded-2xl overflow-hidden flex flex-col min-h-[620px]">
          <div className="px-5 py-3 border-b border-line bg-surface-inset flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {canEdit ? (
                <input
                  value={sceneTitle}
                  onChange={(e) => setSceneTitle(e.target.value)}
                  aria-label="سرتیتر سکانس"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg studio-input text-xs font-bold"
                />
              ) : (
                <span className="text-xs font-bold text-ink truncate">{sceneTitle}</span>
              )}
              <input
                readOnly={!canEdit}
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                aria-label="نسخه فیلم‌نامه"
                className="w-24 h-8 px-2 rounded-lg studio-input text-[11px] shrink-0"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleAiExtract()}
                    disabled={aiLoading || !activeScene}
                    className="h-8 px-2.5 rounded-lg border border-accent-border bg-accent-soft text-accent-text text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className={`w-3 h-3 ${aiLoading ? 'animate-spin' : ''}`} />
                    <span>{aiLoading ? 'تحلیل...' : 'استخراج AI'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditScriptMode((v) => !v)}
                    className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-hover text-[11px] font-medium text-ink inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    {editScriptMode ? (
                      <>
                        <Eye className="w-3 h-3" />
                        <span>صفحه فیلم‌نامه</span>
                      </>
                    ) : (
                      <>
                        <Edit3 className="w-3 h-3" />
                        <span>ویرایش متن</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 p-5 sm:p-8 bg-surface-inset/35 overflow-y-auto">
            {editScriptMode && canEdit ? (
              <textarea
                rows={22}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                placeholder={
                  'سکانس ۱ - داخلی. کافه نادری - شب\nآرش کنار پنجره می‌نشیند.\n\nآرش:\n(آرام)\nباید تا فردا آماده باشیم.'
                }
                className="w-full h-full min-h-[480px] rounded-xl studio-input p-5 text-sm leading-8 resize-y"
              />
            ) : (
              <div className="max-w-[66ch] mx-auto bg-surface border border-line rounded-xl p-6 sm:p-10 min-h-[480px] space-y-3.5">
                {formattedBlocks.length === 0 ? (
                  <div className="py-20 text-center space-y-3">
                    <div className="text-sm font-bold text-ink">
                      متن این سکانس هنوز ثبت نشده است
                    </div>
                    <p className="text-xs text-ink-muted max-w-sm mx-auto">
                      می‌توانید متن سکانس را مستقیم بنویسید یا کل فیلم‌نامه را از فایل PDF، Word یا Excel وارد کنید.
                    </p>
                    {canEdit && (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setEditScriptMode(true)}
                          className="h-9 px-3.5 rounded-lg border border-line bg-surface-elevated hover:bg-surface-hover text-xs font-medium text-ink cursor-pointer"
                        >
                          نوشتن متن سکانس
                        </button>
                        {onAiImportFullScript && onConfirmBatchImport && (
                          <button
                            type="button"
                            onClick={() => setImportStudioOpen(true)}
                            className="h-9 px-3.5 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold cursor-pointer"
                          >
                            آپلود PDF / Word / Excel
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  formattedBlocks.map((block) => {
                    if (block.type === 'slugline') {
                      return (
                        <div
                          key={block.id}
                          className="pt-4 first:pt-0 pb-1.5 border-b border-line-strong text-sm font-bold text-ink tracking-tight"
                        >
                          {renderHighlightedText(block.text)}
                        </div>
                      );
                    }
                    if (block.type === 'character') {
                      return (
                        <div
                          key={block.id}
                          className="pt-3 text-center text-xs font-bold text-accent-text"
                        >
                          {renderHighlightedText(block.text)}
                        </div>
                      );
                    }
                    if (block.type === 'parenthetical') {
                      return (
                        <div
                          key={block.id}
                          className="text-center text-xs text-ink-muted italic"
                        >
                          {renderHighlightedText(block.text)}
                        </div>
                      );
                    }
                    if (block.type === 'dialogue') {
                      return (
                        <p
                          key={block.id}
                          className="max-w-[44ch] mx-auto text-center text-sm leading-8 text-ink"
                        >
                          {renderHighlightedText(block.text)}
                        </p>
                      );
                    }
                    if (block.type === 'transition') {
                      return (
                        <div
                          key={block.id}
                          className="pt-3 text-left text-xs font-semibold text-ink-muted"
                        >
                          {block.text}
                        </div>
                      );
                    }
                    return (
                      <p key={block.id} className="text-sm leading-8 text-ink-secondary">
                        {renderHighlightedText(block.text)}
                      </p>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>

        {/* Left Rail: Breakdown Elements & Department Summary */}
        <aside className="xl:col-span-3 studio-surface rounded-2xl overflow-hidden flex flex-col max-h-[76vh]">
          <div className="px-3 pt-3 border-b border-line flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setInspectorTab('elements')}
                className={`px-3 py-2 border-b-2 font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                  inspectorTab === 'elements'
                    ? 'border-accent text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                عناصر ({toPersianDigits(elements.length)})
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('departments')}
                className={`px-3 py-2 border-b-2 font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                  inspectorTab === 'departments'
                    ? 'border-accent text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                بخش‌ها
              </button>
            </div>
            {canEdit && elements.length > 0 && (
              <button
                type="button"
                onClick={() => void handleDispatchChecklist()}
                title="ارسال چک‌لیست برای دپارتمان‌ها"
                className="p-1.5 mb-1 rounded-lg text-ink-muted hover:text-accent-text hover:bg-surface-hover cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {inspectorTab === 'elements' ? (
            <>
              {canEdit && (
                <form
                  onSubmit={handleAddElement}
                  className="p-3 border-b border-line space-y-2 shrink-0"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      value={newElemName}
                      onChange={(e) => setNewElemName(e.target.value)}
                      placeholder="نام عنصر..."
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg studio-input text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={newElemQty}
                      onChange={(e) => setNewElemQty(Number(e.target.value) || 1)}
                      className="w-12 h-8 px-1.5 rounded-lg studio-input text-xs text-center tabular-nums-mono"
                      title="تعداد"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={newElemCategory}
                      onChange={(e) => setNewElemCategory(e.target.value as BreakdownCategory)}
                      className="flex-1 h-8 px-2 rounded-lg studio-input text-xs"
                    >
                      {ALL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {BREAKDOWN_CATEGORY_META[cat].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      aria-label="افزودن عنصر"
                      className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن
                    </button>
                  </div>
                </form>
              )}

              <div className="px-3 py-2 border-b border-line flex items-center gap-1 overflow-x-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveCategoryFilter('all')}
                  className={`px-2 py-1 rounded-md text-[11px] whitespace-nowrap cursor-pointer ${
                    activeCategoryFilter === 'all'
                      ? 'bg-accent text-accent-ink font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  همه
                </button>
                {ALL_CATEGORIES.map((cat) => {
                  const count = elements.filter((e) => e.category === cat).length;
                  if (count === 0) return null;
                  const meta = BREAKDOWN_CATEGORY_META[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategoryFilter(cat)}
                      className={`px-2 py-1 rounded-md text-[11px] whitespace-nowrap cursor-pointer ${
                        activeCategoryFilter === cat
                          ? 'bg-surface-elevated text-ink font-semibold border border-line-strong'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {meta.label} ({toPersianDigits(count)})
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-line">
                {filteredElements.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-ink-muted">
                    عنصری ثبت نشده است.
                  </div>
                ) : (
                  filteredElements.map((el) => {
                    const meta = BREAKDOWN_CATEGORY_META[el.category];
                    return (
                      <div
                        key={el.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-surface-hover/40"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: meta.dotColor }}
                            />
                            <span className="font-semibold text-ink truncate">{el.name}</span>
                            {el.quantity > 1 && (
                              <span className="text-[11px] text-ink-muted tabular-nums-mono">
                                ×{toPersianDigits(el.quantity)}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-ink-muted mt-0.5 pr-4">
                            {meta.label}
                          </div>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleRemoveElement(el.id)}
                            aria-label={`حذف ${el.name}`}
                            className="p-1 rounded-md text-ink-muted hover:text-red-500 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto divide-y divide-line">
              {(Object.keys(deptRollup) as Array<keyof typeof deptRollup>)
                .filter((d) => deptRollup[d].length > 0)
                .map((dept) => (
                  <div key={dept} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">{DEPARTMENT_LABELS[dept]}</span>
                      <span className="text-ink-muted tabular-nums-mono">
                        {toPersianDigits(deptRollup[dept].length)}
                      </span>
                    </div>
                    <div className="text-[11px] text-ink-muted leading-relaxed">
                      {deptRollup[dept].map((i) => i.name).join('، ')}
                    </div>
                  </div>
                ))}
              {elements.length === 0 && (
                <div className="py-10 px-4 text-center text-xs text-ink-muted">
                  با افزودن عناصر، تفکیک دپارتمان‌ها اینجا نمایش داده می‌شود.
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Redesigned Full Script Import & Multi-Format Analysis Studio */}
      {canEdit && onAiImportFullScript && onConfirmBatchImport && (
        <ScriptImportStudio
          open={importStudioOpen}
          onClose={() => setImportStudioOpen(false)}
          onRunAiImport={onAiImportFullScript}
          onConfirmImport={async (importedScenes) => {
            await onConfirmBatchImport(importedScenes);
            setStatusMessage(
              `${toPersianDigits(importedScenes.length)} سکانس به زمان‌بندی، تفکیک متن و جدول حضور بازیگران اضافه شد.`
            );
          }}
        />
      )}
    </div>
  );
}
