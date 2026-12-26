import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="نصب اپلیکیشن آفلاین سرصحنه (PWA)"
        className="h-9 px-3 rounded-xl bg-accent-soft border border-accent-border text-accent-text hover:bg-accent hover:text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">نصب اپلیکیشن</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="راهنمای نصب روی آیفون و آیپد"
          className="h-9 px-3 rounded-xl bg-surface-elevated border border-line hover:border-accent-border text-xs font-medium text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 text-accent-text" />
          <span className="hidden xl:inline">نصب iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-ink">
                  نصب «کلاکت» روی آیفون / آیپد
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-ink-secondary leading-6">
                ۱. در نوار پایین مرورگر Safari روی دکمه{' '}
                <strong className="text-ink inline-flex items-center gap-1">
                  Share <Share className="w-3 h-3 inline" />
                </strong>{' '}
                بزنید.
                <br />
                ۲. به پایین اسکرول کنید و گزینه{' '}
                <strong className="text-ink">Add to Home Screen</strong> را انتخاب نمایید.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-accent py-2 text-xs font-bold text-accent-ink cursor-pointer"
              >
                متوجه شدم
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
