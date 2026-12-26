import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'خطای غیرمنتظره‌ای در برنامه رخ داد.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Clacket ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.operationType && parsed?.path) {
          friendly = `عدم دسترسی یا خطای همگام‌سازی در مسیر ${parsed.path} (${parsed.operationType}): ${parsed.error}`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#090B10] text-slate-100 flex items-center justify-center p-6"
        >
          <div className="max-w-lg w-full bg-[#11151E] border border-red-500/30 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold">خطای اجرای برنامه</h2>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              بارگذاری مجدد صفحه
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
