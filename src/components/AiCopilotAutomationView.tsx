import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  AiAnalysisResponse,
  AiBottleneckItem,
  AutomationRule,
  DEPARTMENT_LABELS,
  RoleLevel,
} from '../types/clacket';
import { formatToman, toPersianDigits } from '../utils/jalali';

interface AiCopilotProps {
  effectiveRole: RoleLevel;
  automationRules: AutomationRule[];
  onRunAnalysis: (
    mode: 'bottleneck' | 'what_if',
    scenarioPrompt?: string
  ) => Promise<AiAnalysisResponse>;
  onApplyBottleneckAction: (item: AiBottleneckItem) => Promise<void>;
  onCreateAutomation: (
    payload: Omit<
      AutomationRule,
      'ruleId' | 'ownerId' | 'projectId' | 'visibility' | 'runsCount' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onToggleRule: (rule: AutomationRule) => Promise<void>;
  onDeleteRule?: (ruleId: string) => Promise<void>;
}

const TRIGGER_LABELS: Record<AutomationRule['triggerEvent'], string> = {
  scene_wrapped: 'پایان فیلم‌برداری سکانس (Wrap)',
  task_completed: 'تکمیل مراحل یک تسک',
  budget_overrun: 'عبور هزینه داغ از آستانه +۱۰٪',
  callsheet_published: 'انتشار کال‌شیت روزانه',
};

const QUICK_SCENARIOS = [
  'بارش شدید باران باعث لغو فیلم‌برداری خارجی سکانس 12A و جابه‌جایی ۲ روزه لوکیشن عمارت می‌شود.',
  'تاخیر ۳ ساعته در تکمیل دکور زیرزمین و اجبار به اضافه‌کاری شبانه کل ۵۰ نفر تیم.',
  'خرابی دوربین اصلی ARRI و نیاز به اجاره جایگزین اضطراری به همراه فشرده‌سازی پلان‌های روز ۱۳.',
];

export const AiCopilotAutomationView: React.FC<AiCopilotProps> = ({
  effectiveRole,
  automationRules,
  onRunAnalysis,
  onApplyBottleneckAction,
  onCreateAutomation,
  onToggleRule,
  onDeleteRule,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiAnalysisResponse | null>(null);
  const [scenarioInput, setScenarioInput] = useState('');
  const [appliedIds, setAppliedIds] = useState<Record<string, boolean>>({});
  const [appliedRuleNames, setAppliedRuleNames] = useState<Record<string, boolean>>({});
  const [confirmDeleteRuleId, setConfirmDeleteRuleId] = useState<string | null>(null);

  const isL1 = effectiveRole === 'L1';

  const triggerScan = async (mode: 'bottleneck' | 'what_if', customScenario?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await onRunAnalysis(mode, customScenario ?? scenarioInput);
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در تحلیل هوشمند پروژه.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyItem = async (item: AiBottleneckItem) => {
    await onApplyBottleneckAction(item);
    setAppliedIds((prev) => ({ ...prev, [item.id]: true }));
  };

  const handleAcceptRule = async (
    s: AiAnalysisResponse['automationSuggestions'][number]
  ) => {
    await onCreateAutomation({
      name: s.name,
      triggerEvent: s.triggerEvent,
      sourceDepartment: s.sourceDepartment,
      targetDepartment: s.targetDepartment,
      actionSummary: s.actionSummary,
      enabled: true,
    });
    setAppliedRuleNames((prev) => ({ ...prev, [s.name]: true }));
  };

  return (
    <div className="studio-stack">
      {/* Header & Deep Scan Trigger */}
      <div className="studio-surface studio-card-pad rounded-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-accent-text font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>دستیار استدلال عمیق تولید · تحلیل زنده پروژه</span>
            </div>
            <h1 className="font-display text-xl font-bold text-ink">
              کشف خودکار گلوگاه‌ها، شبیه‌ساز What-If و موتور اتومیشن وظایف
            </h1>
            <p className="text-xs text-ink-secondary max-w-2xl leading-relaxed">
              تحلیل همزمان Stripboard، تاییدیه آفیش ۵۰ نفر، گزارش روزانه DPR، مراحل تسک‌ها و هزینه داغ (Hot Cost) برای ارائه راهکارهای اصلاحی یک‌کلیکی.
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            disabled={loading}
            onClick={() => triggerScan('bottleneck')}
            className="px-5 py-3 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-60 text-accent-ink font-semibold text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
            {loading ? 'در حال استدلال عمیق روی داده‌های زنده...' : 'اجرای تحلیل عمیق گلوگاه‌ها'}
          </motion.button>
        </div>

        {/* What-If Crisis Simulator */}
        <div className="pt-4 border-t border-line space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <FlaskConical className="w-4 h-4 text-accent-text" />
            شبیه‌ساز بحران و سناریوی فرضی (What-If Scenario Modeling)
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              value={scenarioInput}
              onChange={(e) => setScenarioInput(e.target.value)}
              placeholder="یک بحران فرضی بنویسید (مثلاً: اگر باران فردا سکانس خارجی را لغو کند چه تاثیری روی بودجه و برنامه دارد؟)"
              className="flex-1 h-10 px-3.5 rounded-xl studio-input text-xs"
            />
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={loading || !scenarioInput.trim()}
              onClick={() => triggerScan('what_if')}
              className="px-4 h-10 rounded-xl bg-accent-soft border border-accent-border hover:bg-accent hover:text-accent-ink disabled:opacity-50 text-xs font-semibold text-accent-text transition-colors cursor-pointer whitespace-nowrap"
            >
              شبیه‌سازی سناریو
            </motion.button>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_SCENARIOS.map((sc, idx) => (
              <motion.button
                key={idx}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => {
                  setScenarioInput(sc);
                  triggerScan('what_if', sc);
                }}
                className="text-[11px] text-ink-secondary hover:text-accent-text studio-inset hover:border-accent-border rounded-lg px-3 py-1.5 text-right transition-colors cursor-pointer"
              >
                {sc}
              </motion.button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
      </div>

      {/* AI Analysis Output */}
      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="space-y-5"
          >
            {/* Executive Summary */}
            <div className="studio-surface border-accent-border studio-card-pad rounded-2xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-ink">
                  جمع‌بندی استراتژیک دستیار تولید
                </h2>
                <span
                  className={`text-xs font-semibold ${
                    result.healthStatus === 'critical'
                      ? 'text-rose-600 dark:text-rose-400'
                      : result.healthStatus === 'caution'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  وضعیت سلامت:{' '}
                  {result.healthStatus === 'critical'
                    ? 'بحرانی'
                    : result.healthStatus === 'caution'
                    ? 'نیازمند اصلاح'
                    : 'پایدار'}
                </span>
              </div>
              <p className="text-sm text-ink-secondary leading-relaxed">{result.executiveSummary}</p>
            </div>

            {/* Bottlenecks List with 1-Click Apply */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {result.bottlenecks.map((item) => {
                const applied = Boolean(appliedIds[item.id]);
                return (
                  <div
                    key={item.id}
                    className="studio-surface studio-card-pad rounded-2xl flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            item.severity === 'critical'
                              ? 'text-rose-600 dark:text-rose-400'
                              : item.severity === 'high'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-sky-600 dark:text-sky-400'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          شدت{' '}
                          {item.severity === 'critical'
                            ? 'بحرانی'
                            : item.severity === 'high'
                            ? 'بالا'
                            : 'متوسط'}
                        </span>
                        <span className="text-ink-muted">{DEPARTMENT_LABELS[item.department]}</span>
                      </div>

                      <h3 className="font-display text-sm font-bold text-ink">{item.title}</h3>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        <strong className="text-ink font-medium">ریشه گلوگاه: </strong>
                        {item.rootCause}
                      </p>
                      <div className="text-xs text-ink-muted space-y-1">
                        <div>
                          اثر زمانی: <span className="text-ink">{item.scheduleImpact}</span>
                        </div>
                        {isL1 && (
                          <div>
                            برآورد ریسک مالی:{' '}
                            <span className="tabular-nums-mono text-accent-text font-semibold">
                              {formatToman(item.budgetImpactToman, true)}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="p-3 rounded-xl studio-inset text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                        <strong>پیشنهاد اصلاحی: </strong>
                        {item.recommendedAction}
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      disabled={applied}
                      onClick={() => handleApplyItem(item)}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        applied
                          ? 'bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                          : 'bg-accent hover:bg-accent-hover text-accent-ink'
                      }`}
                    >
                      {applied ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" /> اقدام اصلاحی در پروژه اعمال شد
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-4 h-4" /> اعمال خودکار: «{item.autoTaskTitle}»
                        </>
                      )}
                    </motion.button>
                  </div>
                );
              })}
            </div>

            {/* Budget Forecast & Suggested Automations */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 studio-surface studio-card-pad rounded-2xl space-y-3">
                <h3 className="font-display text-sm font-bold text-ink">
                  پیش‌بینی بودجه و راهکارهای بهینه‌سازی
                </h3>
                {isL1 && (
                  <div className="text-lg font-bold text-accent-text tabular-nums-mono">
                    انحراف پیش‌بینی‌شده:{' '}
                    {formatToman(result.budgetForecast.projectedVarianceToman, true)}
                  </div>
                )}
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {result.budgetForecast.riskSummary}
                </p>
                <ul className="space-y-1.5 pt-2 text-xs text-ink-secondary list-disc pr-4">
                  {result.budgetForecast.savingTips.map((tip, i) => (
                    <li key={i} className="leading-relaxed">
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-6 studio-surface studio-card-pad rounded-2xl space-y-3">
                <h3 className="font-display text-sm font-bold text-ink">
                  قوانین اتومیشن پیشنهادی هوش مصنوعی
                </h3>
                <div className="space-y-3">
                  {result.automationSuggestions.map((s, i) => {
                    const added = Boolean(appliedRuleNames[s.name]);
                    return (
                      <div
                        key={i}
                        className="p-3.5 rounded-xl studio-inset flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-ink">{s.name}</div>
                          <div className="text-[11px] text-ink-secondary leading-relaxed">
                            {s.actionSummary}
                          </div>
                        </div>
                        {isL1 && (
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            disabled={added}
                            onClick={() => handleAcceptRule(s)}
                            className="px-3 py-1.5 rounded-lg bg-accent-soft border border-accent-border hover:bg-accent hover:text-accent-ink disabled:opacity-60 text-[11px] font-semibold text-accent-text shrink-0 cursor-pointer transition-colors"
                          >
                            {added ? 'فعال شد' : 'افزودن قانون'}
                          </motion.button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Automation Engine Rules */}
      <div className="studio-surface studio-card-pad rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              موتور اتومیشن ارتباط خودکار دپارتمان‌ها
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              اتصال خودکار رویدادهای صحنه، تدوین، بودجه و آفیش بدون دخالت دستی
            </p>
          </div>
          <span className="text-xs text-accent-text font-semibold tabular-nums-mono">
            {toPersianDigits(automationRules.filter((r) => r.enabled).length)} قانون فعال
          </span>
        </div>

        <div className="divide-y divide-line">
          {automationRules.map((rule) => (
            <div
              key={rule.ruleId}
              className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Zap
                    className={`w-4 h-4 ${
                      rule.enabled ? 'text-accent-text' : 'text-ink-muted'
                    }`}
                  />
                  {rule.name}
                </div>
                <div className="text-xs text-ink-muted">
                  محرک:{' '}
                  <span className="text-ink-secondary">{TRIGGER_LABELS[rule.triggerEvent]}</span> ·
                  از {DEPARTMENT_LABELS[rule.sourceDepartment]} به{' '}
                  {DEPARTMENT_LABELS[rule.targetDepartment]} ·{' '}
                  <span className="tabular-nums-mono">
                    {toPersianDigits(rule.runsCount)} بار اجرا شده
                  </span>
                </div>
                <p className="text-xs text-ink-secondary pt-0.5">{rule.actionSummary}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onToggleRule(rule)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 border ${
                    rule.enabled
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                      : 'bg-surface-elevated border-line text-ink-secondary hover:text-ink'
                  }`}
                >
                  {rule.enabled ? 'فعال (کلیک برای توقف)' : 'غیرفعال (کلیک برای فعال‌سازی)'}
                </motion.button>
                {isL1 && onDeleteRule && (
                  confirmDeleteRuleId === rule.ruleId ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteRule(rule.ruleId);
                        setConfirmDeleteRuleId(null);
                      }}
                      className="rounded-xl bg-rose-500/20 px-2.5 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/30 cursor-pointer"
                    >
                      حذف؟
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRuleId(rule.ruleId)}
                      title="حذف قانون اتومیشن"
                      className="p-2 rounded-xl border border-line text-ink-muted hover:text-rose-500 hover:border-rose-500/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
