import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  Bell,
  Camera,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  MapPin,
  Megaphone,
  MessageSquare,
  Palette,
  Paperclip,
  Pin,
  Plus,
  Radio,
  Reply,
  Search,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ChannelMessage,
  CrewMember,
  DEPARTMENT_LABELS,
  DepartmentId,
  ProductionLocation,
  ProductionTask,
  RoleLevel,
} from '../types/clacket';
import { sanitizeMediaUrl } from '../domain/productionEngines';
import {
  resolveLocalMediaObjectUrl,
  saveLocalMediaFile,
} from '../services/localMediaVault';
import { formatJalaliDate, formatJalaliTime, toPersianDigits } from '../utils/jalali';

interface MessagingProps {
  effectiveRole: RoleLevel;
  currentActorName?: string;
  messages: ChannelMessage[];
  tasks: ProductionTask[];
  crew?: CrewMember[];
  locations?: ProductionLocation[];
  onSendMessage: (payload: {
    channel: ChannelMessage['channel'];
    body: string;
    linkedTaskTitle?: string;
    attachmentLabel?: string;
    attachmentUrl?: string;
    attachmentLocalMediaId?: string;
    attachmentKind?: 'image' | 'pdf' | 'location' | 'link';
  }) => Promise<void>;
  onTogglePin?: (messageId: string, nextPinned: boolean) => Promise<void>;
  onDeleteMessage?: (messageId: string) => Promise<void>;
  onSendBroadcastAlert: (payload: {
    targetScope: 'all' | RoleLevel;
    targetDepartment: 'all' | DepartmentId;
    title: string;
    body: string;
    severity: 'info' | 'warning' | 'critical';
  }) => Promise<void>;
}

interface ChannelMeta {
  id: ChannelMessage['channel'];
  label: string;
  desc: string;
  minRoles: RoleLevel[];
  icon: React.ComponentType<{ className?: string }>;
  avatarTone: string;
}

const CHANNELS: ChannelMeta[] = [
  {
    id: 'general',
    label: 'اعلان‌های عمومی پروژه',
    desc: 'هماهنگی سراسری تیم تولید و صحنه',
    minRoles: ['L1', 'L2', 'L3', 'L4'],
    icon: Radio,
    avatarTone: 'from-amber-500/25 to-orange-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  },
  {
    id: 'management',
    label: 'اتاق فرمان L1',
    desc: 'تصمیمات راهبردی کارگردانی و تهیه‌کنندگی',
    minRoles: ['L1'],
    icon: Shield,
    avatarTone: 'from-indigo-500/25 to-violet-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  },
  {
    id: 'production',
    label: 'دپارتمان تولید',
    desc: 'لجستیک، مجوزها، تدارکات و هماهنگی لوکیشن',
    minRoles: ['L1', 'L2', 'L3'],
    icon: Clapperboard,
    avatarTone: 'from-emerald-500/25 to-teal-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  },
  {
    id: 'cinematography',
    label: 'دپارتمان فیلم‌برداری',
    desc: 'لنز، نورپردازی، حرکت دوربین و گزارش DIT',
    minRoles: ['L1', 'L2', 'L3'],
    icon: Camera,
    avatarTone: 'from-sky-500/25 to-cyan-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  },
  {
    id: 'editing',
    label: 'تدوین و پس‌تولید',
    desc: 'تحویل راش، پروکسی، راف‌کات و صداگذاری',
    minRoles: ['L1', 'L2', 'L3'],
    icon: Film,
    avatarTone: 'from-cyan-500/25 to-blue-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  },
  {
    id: 'art_support',
    label: 'هنری و پشتیبانی',
    desc: 'صحنه، لباس فیکس‌شده، گریم و اکسسوار',
    minRoles: ['L1', 'L2', 'L3'],
    icon: Palette,
    avatarTone: 'from-rose-500/25 to-pink-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  },
];

const QUICK_SET_REPLIES = [
  'در لوکیشن حاضرم و آماده اجرا هستم.',
  'نور و کادر سکانس آماده ضبط است.',
  'راش و بک‌آپ DIT تحویل تدوین شد.',
  'نیاز به هماهنگی فوری سرصحنه داریم.',
];

const ROLE_NAME_COLOR: Record<RoleLevel, string> = {
  L1: 'text-amber-600 dark:text-amber-300',
  L2: 'text-sky-600 dark:text-sky-300',
  L3: 'text-emerald-600 dark:text-emerald-300',
  L4: 'text-violet-600 dark:text-violet-300',
};

const ROLE_AVATAR_BG: Record<RoleLevel, string> = {
  L1: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  L2: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  L3: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  L4: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
};

function parseReplyBody(rawBody: string): {
  quoteAuthor?: string;
  quoteText?: string;
  mainText: string;
} {
  if (!rawBody.startsWith('↩ ')) {
    return { mainText: rawBody };
  }
  const newlineIdx = rawBody.indexOf('\n');
  if (newlineIdx === -1) {
    return { mainText: rawBody };
  }
  const firstLine = rawBody.slice(2, newlineIdx).trim();
  const mainText = rawBody.slice(newlineIdx + 1).trim();
  const colonIdx = firstLine.indexOf(':');
  if (colonIdx > 0) {
    return {
      quoteAuthor: firstLine.slice(0, colonIdx).trim(),
      quoteText: firstLine.slice(colonIdx + 1).trim(),
      mainText: mainText || rawBody,
    };
  }
  return { quoteText: firstLine, mainText: mainText || rawBody };
}

function getDayKey(msg: ChannelMessage): string {
  const date = msg.createdAt ? msg.createdAt.toDate() : new Date();
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function MessageAttachmentCard({
  msg,
  mine,
}: {
  msg: ChannelMessage;
  mine: boolean;
}) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);

  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    async function resolve() {
      if (msg.attachmentLocalMediaId) {
        const obj = await resolveLocalMediaObjectUrl(msg.attachmentLocalMediaId);
        if (!cancelled && obj) {
          revoked = obj;
          setResolvedSrc(obj);
          return;
        }
      }
      const safe = sanitizeMediaUrl(msg.attachmentUrl);
      if (!cancelled) setResolvedSrc(safe);
    }
    resolve();
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [msg.attachmentLocalMediaId, msg.attachmentUrl]);

  if (!msg.attachmentLabel && !resolvedSrc) return null;

  if (msg.attachmentKind === 'image' && resolvedSrc) {
    return (
      <div className="mt-2 space-y-1">
        <img
          src={resolvedSrc}
          alt={msg.attachmentLabel || 'تصویر پیوست'}
          className="max-h-48 rounded-xl border border-line object-cover"
        />
        {msg.attachmentLabel && (
          <div className={`text-[10px] ${mine ? 'text-accent-ink/80' : 'text-ink-muted'}`}>
            {msg.attachmentLabel}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`mt-2 rounded-xl px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 ${
        mine
          ? 'bg-black/15 text-accent-ink'
          : 'bg-surface-inset border border-line text-ink'
      }`}
    >
      <span className="inline-flex items-center gap-1.5 truncate">
        {msg.attachmentKind === 'location' ? (
          <MapPin className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <FileText className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="truncate font-medium">{msg.attachmentLabel || 'فایل پیوست'}</span>
      </span>
      {resolvedSrc && (
        <a
          href={resolvedSrc}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 text-[10px] underline shrink-0"
        >
          بازکردن
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
}

export const MessagingNotificationsView: React.FC<MessagingProps> = ({
  effectiveRole,
  currentActorName,
  messages,
  tasks,
  crew = [],
  locations = [],
  onSendMessage,
  onTogglePin,
  onDeleteMessage,
  onSendBroadcastAlert,
}) => {
  const allowedChannels = useMemo(
    () => CHANNELS.filter((ch) => ch.minRoles.includes(effectiveRole)),
    [effectiveRole]
  );

  const [activeChannel, setActiveChannel] = useState<ChannelMessage['channel']>('general');
  const [channelFilter, setChannelFilter] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [readCounts, setReadCounts] = useState<Record<string, number>>({});

  const [body, setBody] = useState('');
  const [linkedTaskTitle, setLinkedTaskTitle] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedLocationId, setAttachedLocationId] = useState('');
  const [replyTarget, setReplyTarget] = useState<ChannelMessage | null>(null);
  const [trayOpen, setTrayOpen] = useState(false);
  const [sending, setSending] = useState(false);

  // Collapsible Broadcast Panel (L1 / L2)
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertBody, setAlertBody] = useState('');
  const [alertScope, setAlertScope] = useState<'all' | RoleLevel>('all');
  const [alertDept, setAlertDept] = useState<'all' | DepartmentId>('all');
  const [alertSeverity, setAlertSeverity] = useState<'info' | 'warning' | 'critical'>('warning');
  const [sendingAlert, setSendingAlert] = useState(false);

  const streamEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const resolvedChannel = allowedChannels.some((c) => c.id === activeChannel)
    ? activeChannel
    : allowedChannels[0]?.id ?? 'general';

  const activeChannelMeta =
    allowedChannels.find((c) => c.id === resolvedChannel) ?? allowedChannels[0];

  // Dynamic real member counts per channel derived from crew
  const channelMemberCount = useMemo(() => {
    const total = crew.length;
    const byId: Record<ChannelMessage['channel'], number> = {
      general: total,
      management: crew.filter((c) => c.roleLevel === 'L1').length,
      production: crew.filter((c) => c.department === 'production' || c.department === 'management').length,
      cinematography: crew.filter((c) => c.department === 'cinematography').length,
      editing: crew.filter((c) => c.department === 'editing').length,
      art_support: crew.filter((c) => c.department === 'art_support').length,
    };
    return byId;
  }, [crew]);

  const filteredChannels = useMemo(() => {
    if (!channelFilter.trim()) return allowedChannels;
    const q = channelFilter.trim().toLowerCase();
    return allowedChannels.filter(
      (ch) => ch.label.toLowerCase().includes(q) || ch.desc.toLowerCase().includes(q)
    );
  }, [allowedChannels, channelFilter]);

  const channelStats = useMemo(() => {
    const map = new Map<ChannelMessage['channel'], { count: number; last?: ChannelMessage }>();
    for (const msg of messages) {
      const existing = map.get(msg.channel);
      if (!existing) {
        map.set(msg.channel, { count: 1, last: msg });
      } else {
        existing.count += 1;
        existing.last = msg;
      }
    }
    return map;
  }, [messages]);

  // Mark active channel messages as read
  useEffect(() => {
    const currentCount = channelStats.get(resolvedChannel)?.count ?? 0;
    setReadCounts((prev) =>
      prev[resolvedChannel] === currentCount ? prev : { ...prev, [resolvedChannel]: currentCount }
    );
  }, [resolvedChannel, channelStats]);

  const channelMessages = useMemo(() => {
    const inChannel = messages.filter((m) => m.channel === resolvedChannel);
    if (!searchQuery.trim()) return inChannel;
    const q = searchQuery.trim().toLowerCase();
    return inChannel.filter(
      (m) =>
        m.body.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        (m.linkedTaskTitle && m.linkedTaskTitle.toLowerCase().includes(q)) ||
        (m.attachmentLabel && m.attachmentLabel.toLowerCase().includes(q))
    );
  }, [messages, resolvedChannel, searchQuery]);

  const pinnedMessage = useMemo(
    () =>
      messages
        .filter((m) => m.channel === resolvedChannel && m.pinned)
        .slice(-1)[0] ?? null,
    [messages, resolvedChannel]
  );

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [resolvedChannel, channelMessages.length]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [body]);

  const isMyMessage = (msg: ChannelMessage) => {
    if (!currentActorName) return false;
    return (
      msg.senderName === currentActorName ||
      msg.senderName.startsWith(`${currentActorName} (`)
    );
  };

  const canBroadcast = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canPin = effectiveRole === 'L1' || effectiveRole === 'L2';

  const submitMessage = async () => {
    if ((!body.trim() && !attachedFile && !attachedLocationId) || sending) return;
    setSending(true);
    try {
      let attachmentLabel: string | undefined;
      let attachmentUrl: string | undefined;
      let attachmentLocalMediaId: string | undefined;
      let attachmentKind: 'image' | 'pdf' | 'location' | 'link' | undefined;

      if (attachedFile) {
        const saved = await saveLocalMediaFile(attachedFile);
        attachmentLocalMediaId = saved.id;
        attachmentLabel = saved.name;
        attachmentKind = saved.mimeType.startsWith('image/') ? 'image' : 'pdf';
      } else if (attachedLocationId) {
        const loc = locations.find((l) => l.locationId === attachedLocationId);
        if (loc) {
          attachmentLabel = `لوکیشن: ${loc.name} — ${loc.address}`;
          attachmentUrl = sanitizeMediaUrl(loc.mapUrl) ?? undefined;
          attachmentKind = 'location';
        }
      }

      const rawText = body.trim() || (attachmentLabel ? `پیوست: ${attachmentLabel}` : '');
      const finalBody = replyTarget
        ? `↩ ${replyTarget.senderName.replace(/\s*\(L\d\)$/, '')}: ${parseReplyBody(replyTarget.body).mainText.slice(0, 72)}\n${rawText}`
        : rawText;

      await onSendMessage({
        channel: resolvedChannel,
        body: finalBody,
        linkedTaskTitle: linkedTaskTitle || undefined,
        attachmentLabel,
        attachmentUrl,
        attachmentLocalMediaId,
        attachmentKind,
      });
      setBody('');
      setLinkedTaskTitle('');
      setAttachedFile(null);
      setAttachedLocationId('');
      setReplyTarget(null);
      setTrayOpen(false);
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessage();
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTitle.trim() || !alertBody.trim()) return;
    setSendingAlert(true);
    try {
      await onSendBroadcastAlert({
        targetScope: alertScope,
        targetDepartment: alertDept,
        title: alertTitle.trim(),
        body: alertBody.trim(),
        severity: alertSeverity,
      });
      setAlertTitle('');
      setAlertBody('');
      setBroadcastOpen(false);
    } finally {
      setSendingAlert(false);
    }
  };

  const ActiveChannelIcon = activeChannelMeta?.icon ?? Radio;

  return (
    <div className="studio-stack">
      {/* Compact Top Context Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink font-display">
            پیام‌رسان زنده دپارتمان‌ها
          </h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            ارتباط لحظه‌ای {toPersianDigits(crew.length)} عضو پروژه با پین پیام، پیوست عکس/سند/لوکیشن و اعلان فوری صحنه
          </p>
        </div>

        {canBroadcast && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => setBroadcastOpen((v) => !v)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap w-fit ${
              broadcastOpen
                ? 'bg-accent text-accent-ink shadow-sm'
                : 'bg-surface border border-line hover:border-accent-border text-ink'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>اعلان فوری (Broadcast)</span>
            {broadcastOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </motion.button>
        )}
      </div>

      {/* Collapsible Broadcast Dispatcher (L1 / L2) */}
      <AnimatePresence>
        {canBroadcast && broadcastOpen && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onSubmit={handleBroadcast}
            className="studio-surface border-accent-border rounded-2xl studio-card-pad space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-ink font-display">
                <Megaphone className="w-4 h-4 text-accent-text" />
                انتشار اعلان آنی روی دستگاه عوامل (Instant Broadcast)
              </div>
              <button
                type="button"
                onClick={() => setBroadcastOpen(false)}
                className="p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                required
                value={alertTitle}
                onChange={(e) => setAlertTitle(e.target.value)}
                placeholder="تیتر اعلان آنی (مثلاً تغییر ساعت آفیش کرین)"
                className="md:col-span-2 h-10 px-3.5 rounded-xl studio-input text-xs"
              />
              <select
                value={alertScope}
                onChange={(e) => setAlertScope(e.target.value as 'all' | RoleLevel)}
                className="h-10 px-3 rounded-xl studio-input text-xs"
              >
                <option value="all">همه {toPersianDigits(crew.length)} عضو (L1 تا L4)</option>
                <option value="L1">فقط L1 (فرماندهی)</option>
                <option value="L2">فقط L2 (مدیران دپارتمان)</option>
                <option value="L3">فقط L3 (متخصصین)</option>
                <option value="L4">فقط L4 (عوامل صحنه)</option>
              </select>
              <select
                value={alertSeverity}
                onChange={(e) => setAlertSeverity(e.target.value as 'info' | 'warning' | 'critical')}
                className="h-10 px-3 rounded-xl studio-input text-xs"
              >
                <option value="info">اطلاع‌رسانی عادی</option>
                <option value="warning">هشدار مهم</option>
                <option value="critical">اعلان بحرانی / فوری</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={alertDept}
                onChange={(e) => setAlertDept(e.target.value as 'all' | DepartmentId)}
                className="sm:w-56 h-10 px-3 rounded-xl studio-input text-xs"
              >
                <option value="all">همه دپارتمان‌ها</option>
                {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                required
                value={alertBody}
                onChange={(e) => setAlertBody(e.target.value)}
                placeholder="متن کامل اعلان..."
                className="flex-1 h-10 px-3.5 rounded-xl studio-input text-xs"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                disabled={sendingAlert}
                className="px-5 h-10 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                {sendingAlert ? 'در حال انتشار...' : 'انتشار آنی اعلان'}
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Telegram + iMessage Hybrid Split Shell */}
      <div className="studio-surface rounded-[24px] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[620px] lg:h-[calc(100vh-13.5rem)]">
        {/* Channel List Sidebar */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-l border-line bg-surface flex flex-col min-h-0">
          <div className="p-3.5 border-b border-line space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-ink font-display">گفت‌وگوها و کانال‌ها</span>
              <span className="text-[11px] tabular-nums-mono text-accent-text font-semibold">
                {effectiveRole} · {toPersianDigits(allowedChannels.length)} کانال
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute right-3.5 top-2.5 pointer-events-none" />
              <input
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                placeholder="جست‌وجو در کانال‌ها..."
                className="w-full h-9 pr-9 pl-3.5 rounded-full studio-input text-xs"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredChannels.map((ch) => {
              const stat = channelStats.get(ch.id);
              const count = stat?.count ?? 0;
              const unread = Math.max(0, count - (readCounts[ch.id] ?? count));
              const lastMsg = stat?.last;
              const active = resolvedChannel === ch.id;
              const Icon = ch.icon;
              const lastPreview = lastMsg
                ? parseReplyBody(lastMsg.body).mainText
                : ch.desc;

              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setActiveChannel(ch.id);
                    setReplyTarget(null);
                  }}
                  className={`relative w-full p-2.5 rounded-2xl text-right flex items-center gap-3 transition-colors cursor-pointer ${
                    active ? 'text-ink' : 'hover:bg-surface-hover text-ink-secondary'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeChannelBg"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-2xl bg-accent-soft border border-accent-border"
                    />
                  )}

                  <div
                    className={`relative z-10 w-11 h-11 rounded-2xl bg-gradient-to-br border flex items-center justify-center shrink-0 ${ch.avatarTone}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="relative z-10 flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink truncate">{ch.label}</span>
                      <span className="text-[10px] text-ink-muted tabular-nums-mono shrink-0">
                        {lastMsg?.createdAt ? formatJalaliTime(lastMsg.createdAt.toDate()) : '—'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-ink-muted truncate">
                        {lastMsg ? (
                          <>
                            <span className="text-ink-secondary font-medium">
                              {lastMsg.senderName.replace(/\s*\(L\d\)$/, '')}:{' '}
                            </span>
                            {lastPreview}
                          </>
                        ) : (
                          lastPreview
                        )}
                      </p>
                      {unread > 0 ? (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums-mono inline-flex items-center justify-center shrink-0">
                          {toPersianDigits(unread)}
                        </span>
                      ) : count > 0 ? (
                        <span
                          className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] font-bold tabular-nums-mono inline-flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-accent text-accent-ink'
                              : 'bg-surface-inset border border-line text-ink-secondary'
                          }`}
                        >
                          {toPersianDigits(count)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Conversation Stage */}
        <section className="lg:col-span-8 flex flex-col min-h-[540px] lg:min-h-0 relative chat-canvas-pattern">
          {/* Translucent Glass Channel Header */}
          <header className="sticky top-0 z-20 studio-glass border-b border-line px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl bg-gradient-to-br border flex items-center justify-center shrink-0 ${
                  activeChannelMeta?.avatarTone ?? ''
                }`}
              >
                <ActiveChannelIcon className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-ink font-display truncate">
                  {activeChannelMeta?.label}
                </h2>
                <p className="text-[11px] text-ink-muted truncate">
                  {toPersianDigits(channelMemberCount[resolvedChannel] || crew.length)} عضو ·{' '}
                  {activeChannelMeta?.desc}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <AnimatePresence initial={false}>
                {searchOpen && (
                  <motion.div
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: 190 }}
                    exit={{ opacity: 0, width: 0 }}
                    className="overflow-hidden"
                  >
                    <input
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="جست‌وجو در پیام‌ها..."
                      className="w-full h-8.5 px-3 rounded-full studio-input text-xs"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => {
                    if (v) setSearchQuery('');
                    return !v;
                  });
                }}
                title="جست‌وجو در این کانال"
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  searchOpen
                    ? 'bg-accent-soft text-accent-text border border-accent-border'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-hover'
                }`}
              >
                {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* Pinned Message Banner (Telegram-style) */}
          {pinnedMessage && (
            <div className="border-b border-accent-border bg-accent-soft/50 px-4 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Pin className="w-3.5 h-3.5 text-accent-text shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold text-accent-text block">
                    پیام سنجاق‌شده · {pinnedMessage.senderName.replace(/\s*\(L\d\)$/, '')}
                  </span>
                  <span className="text-xs text-ink truncate block">
                    {parseReplyBody(pinnedMessage.body).mainText}
                  </span>
                </div>
              </div>
              {canPin && onTogglePin && (
                <button
                  type="button"
                  onClick={() => onTogglePin(pinnedMessage.messageId, false)}
                  className="text-[11px] text-ink-muted hover:text-ink cursor-pointer shrink-0"
                  title="برداشتن سنجاق"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Bubble Message Stream */}
          <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 space-y-1">
            {channelMessages.length === 0 ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center gap-3 py-12">
                <div className="w-14 h-14 rounded-3xl studio-glass border border-line flex items-center justify-center text-accent-text">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink font-display">
                    {searchQuery ? 'نتیجه‌ای یافت نشد' : 'گفت‌وگوی این کانال آماده است'}
                  </p>
                  <p className="text-xs text-ink-muted max-w-xs leading-relaxed">
                    {searchQuery
                      ? 'عبارت دیگری را برای جست‌وجو امتحان کنید.'
                      : 'اولین پیام هماهنگی را بنویسید یا از دکمه + فایل/لوکیشن ارسال کنید.'}
                  </p>
                </div>
              </div>
            ) : (
              channelMessages.map((msg, index) => {
                const prev = index > 0 ? channelMessages[index - 1] : null;
                const next = index < channelMessages.length - 1 ? channelMessages[index + 1] : null;

                const dayKey = getDayKey(msg);
                const prevDayKey = prev ? getDayKey(prev) : null;
                const nextDayKey = next ? getDayKey(next) : null;
                const showDateDivider = dayKey !== prevDayKey;

                const mine = isMyMessage(msg);
                const sameAsPrev =
                  !showDateDivider &&
                  prev !== null &&
                  prev.senderName === msg.senderName &&
                  prev.senderRole === msg.senderRole;
                const sameAsNext =
                  next !== null &&
                  dayKey === nextDayKey &&
                  next.senderName === msg.senderName &&
                  next.senderRole === msg.senderRole;

                const parsed = parseReplyBody(msg.body);
                const cleanSender = msg.senderName.replace(/\s*\(L\d\)$/, '');
                const timeStr = msg.createdAt
                  ? formatJalaliTime(msg.createdAt.toDate())
                  : 'اکنون';

                const bubbleRadiusClass = mine
                  ? [
                      'rounded-[20px]',
                      sameAsPrev ? 'rounded-tl-[7px]' : '',
                      sameAsNext ? 'rounded-bl-[7px]' : 'rounded-bl-[5px]',
                    ].join(' ')
                  : [
                      'rounded-[20px]',
                      sameAsPrev ? 'rounded-tr-[7px]' : '',
                      sameAsNext ? 'rounded-br-[7px]' : 'rounded-br-[5px]',
                    ].join(' ');

                return (
                  <React.Fragment key={msg.messageId}>
                    {showDateDivider && (
                      <div className="flex justify-center py-3">
                        <span className="studio-glass border border-line rounded-full px-3.5 py-1 text-[11px] font-medium text-ink-secondary">
                          {formatJalaliDate(
                            msg.createdAt ? msg.createdAt.toDate() : new Date(),
                            'long'
                          )}
                        </span>
                      </div>
                    )}

                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={`group flex items-end gap-2 ${
                        mine ? 'justify-end' : 'justify-start'
                      } ${sameAsPrev ? 'mt-0.5' : 'mt-3'}`}
                    >
                      {!mine && (
                        <div className="w-8 shrink-0">
                          {!sameAsNext ? (
                            <div
                              className={`w-8 h-8 rounded-full border text-xs font-bold flex items-center justify-center ${
                                ROLE_AVATAR_BG[msg.senderRole]
                              }`}
                            >
                              {cleanSender.slice(0, 1)}
                            </div>
                          ) : null}
                        </div>
                      )}

                      {mine && (
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-1 transition-all shrink-0 mb-1">
                          {onDeleteMessage && (
                            <button
                              type="button"
                              onClick={() => onDeleteMessage(msg.messageId)}
                              title="حذف پیام"
                              className="w-7 h-7 rounded-full studio-glass border border-line text-ink-muted hover:text-rose-500 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canPin && onTogglePin && (
                            <button
                              type="button"
                              onClick={() => onTogglePin(msg.messageId, !msg.pinned)}
                              title={msg.pinned ? 'برداشتن سنجاق' : 'سنجاق کردن پیام'}
                              className="w-7 h-7 rounded-full studio-glass border border-line text-ink-muted hover:text-accent-text flex items-center justify-center cursor-pointer"
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(msg);
                              textareaRef.current?.focus();
                            }}
                            title="پاسخ"
                            className="w-7 h-7 rounded-full studio-glass border border-line text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Message Bubble Body */}
                      <div
                        className={`max-w-[84%] sm:max-w-[72%] px-3.5 py-2.5 ${bubbleRadiusClass} ${
                          mine ? 'chat-bubble-outgoing' : 'chat-bubble-incoming'
                        }`}
                      >
                        {!mine && !sameAsPrev && (
                          <div className="flex items-center gap-1.5 mb-1 text-[11px]">
                            <span className={`font-bold ${ROLE_NAME_COLOR[msg.senderRole]}`}>
                              {cleanSender}
                            </span>
                            <span className="text-[10px] tabular-nums-mono text-ink-muted">
                              {msg.senderRole}
                            </span>
                          </div>
                        )}

                        {parsed.quoteText && (
                          <div
                            className={`rounded-xl px-2.5 py-1.5 mb-2 text-[11px] leading-snug ${
                              mine
                                ? 'bg-black/15 text-accent-ink/90'
                                : 'bg-surface-inset border border-line text-ink-secondary'
                            }`}
                          >
                            {parsed.quoteAuthor && (
                              <div className="font-bold text-[10px] opacity-90 mb-0.5">
                                {parsed.quoteAuthor}
                              </div>
                            )}
                            <p className="line-clamp-1 opacity-85">{parsed.quoteText}</p>
                          </div>
                        )}

                        <p
                          className={`text-[13px] sm:text-[13.5px] leading-relaxed whitespace-pre-wrap break-words ${
                            mine ? 'text-accent-ink' : 'text-ink'
                          }`}
                        >
                          {parsed.mainText}
                        </p>

                        <MessageAttachmentCard msg={msg} mine={mine} />

                        {msg.linkedTaskTitle && (
                          <div
                            className={`mt-2 rounded-xl px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 ${
                              mine
                                ? 'bg-black/15 text-accent-ink'
                                : 'bg-accent-soft border border-accent-border text-accent-text'
                            }`}
                          >
                            <Link2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="font-medium truncate">تسک: {msg.linkedTaskTitle}</span>
                          </div>
                        )}

                        <div
                          className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums-mono ${
                            mine ? 'text-accent-ink/75' : 'text-ink-muted'
                          }`}
                        >
                          {msg.pinned && <Pin className="w-2.5 h-2.5" />}
                          <span>{timeStr}</span>
                          {mine && <CheckCheck className="w-3.5 h-3.5" />}
                        </div>
                      </div>

                      {!mine && (
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-1 transition-all shrink-0 mb-1">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(msg);
                              textareaRef.current?.focus();
                            }}
                            title="پاسخ"
                            className="w-7 h-7 rounded-full studio-glass border border-line text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                          {canPin && onTogglePin && (
                            <button
                              type="button"
                              onClick={() => onTogglePin(msg.messageId, !msg.pinned)}
                              title={msg.pinned ? 'برداشتن سنجاق' : 'سنجاق کردن پیام'}
                              className="w-7 h-7 rounded-full studio-glass border border-line text-ink-muted hover:text-accent-text flex items-center justify-center cursor-pointer"
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {effectiveRole === 'L1' && onDeleteMessage && (
                            <button
                              type="button"
                              onClick={() => onDeleteMessage(msg.messageId)}
                              title="حذف پیام (L1)"
                              className="w-7 h-7 rounded-full studio-glass border border-line text-ink-muted hover:text-rose-500 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </motion.div>
                  </React.Fragment>
                );
              })
            )}
            <div ref={streamEndRef} />
          </div>

          {/* Glass Composer Dock */}
          <form
            onSubmit={handleSend}
            className="studio-glass border-t border-line px-3.5 sm:px-5 py-3 space-y-2.5"
          >
            {/* Active Reply Preview Bar */}
            <AnimatePresence>
              {replyTarget && (
                <motion.div
                  initial={{ opacity: 0, y: 6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: 6, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="rounded-2xl bg-surface border border-accent-border px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Reply className="w-3.5 h-3.5 text-accent-text shrink-0" />
                      <div className="min-w-0">
                        <span className="font-bold text-accent-text text-[11px] block">
                          پاسخ به {replyTarget.senderName.replace(/\s*\(L\d\)$/, '')}
                        </span>
                        <span className="text-[11px] text-ink-secondary truncate block">
                          {parseReplyBody(replyTarget.body).mainText}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      className="p-1 rounded-full text-ink-muted hover:text-ink cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Active Attachment / Task Previews */}
            {(linkedTaskTitle || attachedFile || attachedLocationId) && (
              <div className="flex flex-wrap items-center gap-2">
                {linkedTaskTitle && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft border border-accent-border px-3 py-1 text-[11px] text-accent-text">
                    <Link2 className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-xs font-medium">تسک: {linkedTaskTitle}</span>
                    <button type="button" onClick={() => setLinkedTaskTitle('')} className="cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {attachedFile && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-500/35 px-3 py-1 text-[11px] text-sky-400">
                    <Paperclip className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-xs font-medium">{attachedFile.name}</span>
                    <button type="button" onClick={() => setAttachedFile(null)} className="cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {attachedLocationId && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-[11px] text-emerald-400">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-xs font-medium">
                      {locations.find((l) => l.locationId === attachedLocationId)?.name}
                    </span>
                    <button type="button" onClick={() => setAttachedLocationId('')} className="cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Expandable "+" Attachment, Location, Task & Quick-Reply Tray */}
            <AnimatePresence>
              {trayOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="rounded-2xl bg-surface border border-line p-3 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 font-semibold text-ink hover:border-accent-border cursor-pointer">
                        <ImageIcon className="w-3.5 h-3.5 text-accent-text" />
                        <span>پیوست عکس یا فایل PDF</span>
                        <input
                          type="file"
                          accept="image/*,.pdf,.txt"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              setAttachedFile(f);
                              setAttachedLocationId('');
                            }
                          }}
                        />
                      </label>

                      {locations.length > 0 && (
                        <select
                          value={attachedLocationId}
                          onChange={(e) => {
                            setAttachedLocationId(e.target.value);
                            if (e.target.value) setAttachedFile(null);
                          }}
                          className="h-9 px-3 rounded-xl studio-input text-xs"
                        >
                          <option value="">ارسال پین لوکیشن صحنه...</option>
                          {locations.map((l) => (
                            <option key={l.locationId} value={l.locationId}>
                              📍 {l.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {effectiveRole !== 'L4' && tasks.length > 0 && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <span className="text-[11px] font-semibold text-ink-secondary inline-flex items-center gap-1.5 shrink-0">
                          <Link2 className="w-3.5 h-3.5 text-accent-text" />
                          پیوند به تسک:
                        </span>
                        <select
                          value={linkedTaskTitle}
                          onChange={(e) => setLinkedTaskTitle(e.target.value)}
                          className="flex-1 h-8.5 px-3 rounded-xl studio-input text-xs"
                        >
                          <option value="">انتخاب تسک مرتبط (اختیاری)...</option>
                          {tasks.map((t) => (
                            <option key={t.taskId} value={t.title}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-ink-secondary inline-flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-accent-text" />
                        پیام‌های سریع سرصحنه:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_SET_REPLIES.map((snippet) => (
                          <button
                            key={snippet}
                            type="button"
                            onClick={() => {
                              setBody(snippet);
                              setTrayOpen(false);
                              textareaRef.current?.focus();
                            }}
                            className="px-2.5 py-1.5 rounded-full bg-surface-inset border border-line hover:border-accent-border text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                          >
                            {snippet}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Capsule Input Row */}
            <div className="flex items-end gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => setTrayOpen((v) => !v)}
                title="پیوست فایل، لوکیشن، تسک و پیام سریع"
                className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  trayOpen || linkedTaskTitle || attachedFile || attachedLocationId
                    ? 'bg-accent-soft border-accent-border text-accent-text'
                    : 'bg-surface border-line text-ink-secondary hover:text-ink hover:border-line-strong'
                }`}
              >
                <motion.span
                  animate={{ rotate: trayOpen ? 45 : 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className="flex items-center justify-center"
                >
                  <Plus className="w-4.5 h-4.5" />
                </motion.span>
              </motion.button>

              <div className="flex-1 rounded-[24px] bg-surface border border-line-strong focus-within:border-accent transition-colors px-4 py-2 flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={`پیام به «${activeChannelMeta?.label ?? 'عمومی'}»...`}
                  className="flex-1 bg-transparent text-xs sm:text-[13px] text-ink placeholder:text-ink-muted focus:outline-none resize-none leading-relaxed max-h-[120px] py-0.5"
                />

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.9 }}
                  disabled={sending || (!body.trim() && !attachedFile && !attachedLocationId)}
                  aria-label="ارسال پیام"
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    body.trim() || attachedFile || attachedLocationId
                      ? 'bg-accent hover:bg-accent-hover text-accent-ink shadow-sm'
                      : 'bg-surface-inset text-ink-muted opacity-60'
                  }`}
                >
                  <ArrowUp className="w-4 h-4 stroke-[2.4]" />
                </motion.button>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};
