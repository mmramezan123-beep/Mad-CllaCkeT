import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      dir="rtl"
      className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/95 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-xl"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>حالت آفلاین سرصحنه — تغییرات ذخیره و پس از اتصال همگام‌سازی می‌شوند</span>
    </div>
  );
};
