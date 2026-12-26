import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Clapperboard,
  LogIn,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { ThemeMode, useWorkspace } from '../context/WorkspaceContext';

const THEME_CYCLE: { id: ThemeMode; label: string }[] = [
  { id: 'cinema_dark', label: 'تاریک استودیویی' },
  { id: 'oled_night', label: 'شب‌صحنه OLED' },
  { id: 'daylight', label: 'روشن روزصحنه' },
];

export const LoginScreen: React.FC = () => {
  const { prefs, isDark, setThemeMode } = useWorkspace();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ورود با حساب گوگل ناموفق بود.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const cycleTheme = () => {
    const idx = THEME_CYCLE.findIndex((t) => t.id === prefs.themeMode);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    setThemeMode(next.id);
  };

  const currentThemeLabel = THEME_CYCLE.find((t) => t.id === prefs.themeMode)?.label ?? 'تاریک استودیویی';

  return (
    <div dir="rtl" className="min-h-screen studio-ambient-canvas text-ink grid lg:grid-cols-12">
      {/* Right Panel: Brand & Sign-In */}
      <motion.div
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="lg:col-span-5 flex flex-col justify-between p-8 lg:p-12 border-l border-line bg-surface"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent text-accent-ink flex items-center justify-center shrink-0 shadow-sm">
              <Clapperboard className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-ink font-display">کلاکت</span>
          </div>

          <button
            type="button"
            onClick={cycleTheme}
            className="h-9 px-3 rounded-lg bg-surface-inset border border-line hover:border-line-strong text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isDark ? <Moon className="w-3.5 h-3.5 text-accent-text" /> : <Sun className="w-3.5 h-3.5 text-accent-text" />}
            <span>{currentThemeLabel}</span>
          </button>
        </div>

        <div className="my-12 space-y-7 max-w-md">
          <div className="space-y-3">
            <p className="text-xs font-medium text-accent-text">
              سیستم‌عامل تولید فیلم و پیام‌رسان تیمی · پیش‌تولید تا پست‌پروداکشن
            </p>
            <h1 className="text-3xl lg:text-4xl font-bold text-ink leading-snug font-display [text-wrap:balance]">
              اتاق فرمان یکپارچه تیم فیلم‌سازی ۵۰ نفره
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              هماهنگی آنی کارگردانی، تولید، فیلم‌برداری، هنری و تدوین در یک بستر تاکتایل با تقویم شمسی، آفیش زنده، پیام‌رسانی دپارتمان‌ها، بودجه هوشمند به تومان و استوری‌برد اپتیکال.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full h-12 px-5 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-60 text-accent-ink font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              {loading ? 'در حال اتصال به حساب گوگل...' : 'ورود به فضای کار با حساب Google'}
            </motion.button>

            {error && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 dark:text-red-300 leading-relaxed">
                {error}
              </div>
            )}
          </div>

          <div className="pt-6 border-t border-line grid grid-cols-1 gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-accent-text mt-0.5 shrink-0" />
              <div className="text-xs text-ink-secondary leading-relaxed">
                <span className="text-ink font-semibold">کنترل دسترسی چهارسطحی ویژه هر پروژه:</span> جداسازی دقیق امکانات و سمت هر عضو (L1 تا L4) متناسب با نقش او در همان پروژه.
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MessageSquare className="w-4 h-4 text-accent-text mt-0.5 shrink-0" />
              <div className="text-xs text-ink-secondary leading-relaxed">
                <span className="text-ink font-semibold">مدیریت و گفت‌وگو در یک محیط آرام:</span> کانال‌های جداگانه دپارتمان‌ها متصل به وظایف همراه با حالت روشن برای لوکیشن خارجی.
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Users className="w-4 h-4 text-accent-text mt-0.5 shrink-0" />
              <div className="text-xs text-ink-secondary leading-relaxed">
                <span className="text-ink font-semibold">فضای کار قابل شخصی‌سازی:</span> داشبورد منعطف با چیدمان دلخواه، پالت‌های رنگ سینمایی و پیش‌تنظیم آماده هر نقش.
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-accent-text mt-0.5 shrink-0" />
              <div className="text-xs text-ink-secondary leading-relaxed">
                <span className="text-ink font-semibold">تحلیل هوشمند گلوگاه‌ها:</span> کشف خودکار تعارض‌های تخته زمان‌بندی و پایش انحراف هزینه‌های روز.
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-ink-muted flex items-center gap-2">
          <span>احراز هویت ابری Firebase</span>
          <span aria-hidden="true">·</span>
          <span>تقویم شمسی و واحد تومان</span>
        </div>
      </motion.div>

      {/* Left Panel: Cinematic Soundstage Visual */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45 }}
        className="lg:col-span-7 relative hidden lg:flex items-end overflow-hidden bg-[#080B10]"
      >
        {!imgFailed ? (
          <img
            src="/src/assets/images/cinema_soundstage_hero_1795221178384.jpg"
            alt="صحنه فیلم‌برداری و ایستگاه مانیتورینگ کارگردان در استودیو تاریک"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#131824] via-[#090B10] to-[#1a1408]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080B10] via-[#080B10]/50 to-transparent" />
        <div className="relative z-10 p-12 max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-amber-300 font-medium">
            <span>L1 فرماندهی (۳ نفر)</span>
            <span aria-hidden="true">·</span>
            <span>L2 مدیران اجرایی (۳ نفر)</span>
            <span aria-hidden="true">·</span>
            <span>L3 هنری و پشتیبانی (۱۱ نفر)</span>
            <span aria-hidden="true">·</span>
            <span>L4 عوامل صحنه (۳۳ نفر)</span>
          </div>
          <h2 className="text-2xl font-bold text-white leading-snug font-display [text-wrap:balance]">
            هیچ داده‌ای دو بار تایپ نمی‌شود؛ از سکانس‌بندی و استوری‌برد تا آفیش ۵۰ نفره، پیام‌رسانی و تحویل راش به تدوین.
          </h2>
        </div>
      </motion.div>
    </div>
  );
};
