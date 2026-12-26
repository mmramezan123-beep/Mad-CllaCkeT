import React, { useState } from 'react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import {
  ContinuityTake,
  ExtraPerson,
  RoleLevel,
  ScheduleScene,
  VoiceWasteTask,
} from '../types/clacket';
import { getAuthHeaders } from '../firebase';
import { toPersianDigits } from '../utils/jalali';

interface DirectorCopilotDrawerProps {
  open: boolean;
  onClose: () => void;
  effectiveRole: RoleLevel;
  projectTitle: string;
  scenes: ScheduleScene[];
  takes: ContinuityTake[];
  extras: ExtraPerson[];
  voiceWasteTasks: VoiceWasteTask[];
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'کدام سکانس امروز بیشترین ریسک تأخیر یا اضافه کار دارد؟',
  'وضعیت برداشت‌های برگزیده (Circle Takes) و کسری هنروران چطور است؟',
  'بر اساس تداخل‌های فعلی استریپ‌بورد، بهترین Plan B برای امروز چیست؟',
  'چک‌لیست ریسک راکورد و نور برای سکانس‌های بعدی بده.',
];

export const DirectorCopilotDrawer: React.FC<DirectorCopilotDrawerProps> = ({
  open,
  onClose,
  effectiveRole,
  projectTitle,
  scenes,
  takes,
  extras,
  voiceWasteTasks,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'init',
      role: 'assistant',
      text: `سلام! من کوپایلت کارگردان و دستیار اول «${projectTitle}» هستم. درباره وضعیت سکانس‌ها، برداشت‌های برگزیده، کسری هنرور و پلن B امروز بپرسید.`,
    },
  ]);

  if (!open) return null;

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text: clean };
    setMessages((prev) => [...prev, userTurn]);
    setInput('');
    setLoading(true);

    try {
      const headers = await getAuthHeaders();
      const contextSnapshot = {
        projectTitle,
        roleLevel: effectiveRole,
        scenesCount: scenes.length,
        wrappedCount: scenes.filter((s) => s.status === 'wrapped').length,
        circleTakesCount: takes.filter((t) => t.isCircleTake).length,
        openVoiceTasks: voiceWasteTasks.filter(
          (v) => v.status === 'raw' || v.status === 'suggested' || v.status === 'open'
        ).length,
        extrasOnSet: extras.filter((e) => e.status === 'on_set').length,
        activeScenes: scenes.slice(0, 8).map((s) => ({
          sceneNumber: s.sceneNumber,
          title: s.title,
          shootDay: s.shootDay,
          status: s.status,
          dayNight: s.dayNight,
          eighths: s.eighths,
        })),
      };

      const res = await fetch('/api/ai/copilot-chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: clean,
          contextSnapshot,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در دریافت پاسخ کوپایلت');
      }
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: String(json.reply || '') },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'اتصال به کوپایلت برقرار نشد.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex justify-end" dir="rtl">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="relative z-10 mr-auto w-full max-w-md h-full bg-surface border-r border-line flex flex-col shadow-[var(--cl-shadow-overlay)]">
        <div className="px-5 py-4 border-b border-line bg-surface-inset flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink font-display">کوپایلت کارگردان</h2>
              <p className="text-[11px] text-ink-muted">
                {toPersianDigits(scenes.length)} سکانس · {toPersianDigits(takes.filter((t) => t.isCircleTake).length)} Circle Take
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن کوپایلت"
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-line bg-surface flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={loading}
              onClick={() => void sendPrompt(qp)}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-line text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer transition text-right"
            >
              <Sparkles className="w-3 h-3 text-accent-text shrink-0" />
              <span className="truncate max-w-[260px]">{qp}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`p-3 rounded-2xl text-xs leading-relaxed whitespace-pre-line ${
                m.role === 'user'
                  ? 'bg-accent text-accent-ink font-medium mr-8'
                  : 'bg-surface-elevated border border-line text-ink ml-4'
              }`}
            >
              {m.text}
            </div>
          ))}
          {loading && (
            <div className="p-3 rounded-2xl bg-surface-elevated border border-line text-xs text-ink-muted ml-8">
              در حال تحلیل وضعیت زنده صحنه...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="p-3.5 border-t border-line bg-surface-inset flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="سؤال کارگردانی یا برنامه‌ریزی سر صحنه..."
            className="flex-1 h-10 px-3 rounded-xl studio-input text-xs"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>ارسال</span>
          </button>
        </form>
      </aside>
    </div>
  );
};
