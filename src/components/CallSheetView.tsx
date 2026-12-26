import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BellRing,
  Building2,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudSun,
  Copy,
  Drama,
  ExternalLink,
  MapPin,
  Plus,
  Printer,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sunrise,
  Sunset,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ActorScriptNote,
  CallSheet,
  CallSheetRsvp,
  DEPARTMENT_LABELS,
  DepartmentId,
  LookbookAsset,
  ProductionLocation,
  RoleLevel,
  ScheduleScene,
  StoryboardShot,
  VoiceWasteStatus,
  VoiceWasteTask,
} from '../types/clacket';
import { sanitizeMediaUrl } from '../domain/productionEngines';
import { copyToClipboard } from '../utils/exportFiles';
import { formatJalaliDate, formatScriptEighths, toPersianDigits } from '../utils/jalali';
import { ActorEmotionalScriptView } from './ActorEmotionalScriptView';
import { CrewLiteView } from './CrewLiteView';

export interface AiCallSheetDraftResult {
  generalCallTime: string;
  weatherSummary: string;
  safetyNotes: string;
  deptCallTimes: Partial<Record<DepartmentId, string>>;
  nearestHospital?: string;
  parkingNotes?: string;
}

interface CallSheetViewProps {
  effectiveRole: RoleLevel;
  currentMemberId: string;
  callSheet: CallSheet | null;
  callSheets?: CallSheet[];
  selectedCallSheetId?: string;
  onSelectCallSheet?: (callSheetId: string) => void;
  rsvps: CallSheetRsvp[];
  scenes: ScheduleScene[];
  locations?: ProductionLocation[];
  lookbookAssets?: LookbookAsset[];
  shots?: StoryboardShot[];
  voiceWasteTasks?: VoiceWasteTask[];
  onToggleRsvp: (memberId: string, nextConfirmed: boolean) => Promise<void>;
  onNudgePending: (pendingNames: string[]) => Promise<void>;
  onPublishUpdate: (patch: {
    generalCallTime: string;
    weatherSummary: string;
    safetyNotes: string;
    deptCallTimes?: Partial<Record<DepartmentId, string>>;
    nearestHospital?: string;
    parkingNotes?: string;
    locationMapUrl?: string;
  }) => Promise<void>;
  onCreateCallSheet?: (
    payload: Omit<
      CallSheet,
      'callSheetId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<string | void>;
  onAiGenerateDraft?: (
    shootDay: number,
    dayScenes: ScheduleScene[],
    location?: ProductionLocation
  ) => Promise<AiCallSheetDraftResult | null>;
  onPrintCallSheet?: () => void;
  onUpdateVoiceStatus?: (wasteId: string, status: VoiceWasteStatus) => Promise<void>;
  onSendQuickPing?: (dept: DepartmentId, message: string) => Promise<void>;
  onOpenVoiceWaste?: () => void;
  userName?: string;
  actorScriptNotes?: ActorScriptNote[];
  onSaveActorNote?: (
    noteId: string | null,
    payload: Omit<ActorScriptNote, 'noteId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteActorNote?: (noteId: string) => Promise<void>;
}

const DEFAULT_DEPT_TIMES: Partial<Record<DepartmentId, string>> = {
  management: '۰۷:۰۰',
  production: '۰۶:۳۰',
  cinematography: '۰۶:۴۵',
  art_support: '۰۶:۳۰',
  editing: '۰۸:۰۰',
  crew: '۰۷:۰۰',
};

export const CallSheetView: React.FC<CallSheetViewProps> = ({
  effectiveRole,
  currentMemberId,
  callSheet,
  callSheets = [],
  selectedCallSheetId,
  onSelectCallSheet,
  rsvps,
  scenes,
  locations = [],
  lookbookAssets = [],
  shots = [],
  voiceWasteTasks = [],
  onToggleRsvp,
  onNudgePending,
  onPublishUpdate,
  onCreateCallSheet,
  onAiGenerateDraft,
  onPrintCallSheet,
  onUpdateVoiceStatus,
  onSendQuickPing,
  onOpenVoiceWaste,
  userName = 'کاربر کلاکت',
  actorScriptNotes = [],
  onSaveActorNote,
  onDeleteActorNote,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'callsheet' | 'actor_script' | 'crew_lite'>(
    'callsheet'
  );
  const [rsvpFilter, setRsvpFilter] = useState<'all' | 'pending' | 'confirmed'>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | RoleLevel>('all');
  const [editing, setEditing] = useState(false);
  const [callTimeDraft, setCallTimeDraft] = useState(callSheet?.generalCallTime ?? '۰۷:۰۰');
  const [weatherDraft, setWeatherDraft] = useState(callSheet?.weatherSummary ?? '');
  const [safetyDraft, setSafetyDraft] = useState(callSheet?.safetyNotes ?? '');
  const [hospitalDraft, setHospitalDraft] = useState(callSheet?.nearestHospital ?? '');
  const [parkingDraft, setParkingDraft] = useState(callSheet?.parkingNotes ?? '');
  const [mapUrlDraft, setMapUrlDraft] = useState(callSheet?.locationMapUrl ?? '');
  const [deptTimesDraft, setDeptTimesDraft] = useState<Partial<Record<DepartmentId, string>>>(
    callSheet?.deptCallTimes ?? DEFAULT_DEPT_TIMES
  );
  const [nudging, setNudging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Create New Call Sheet Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [newShootDay, setNewShootDay] = useState<number>(1);
  const [newDateIso, setNewDateIso] = useState<string>(new Date().toISOString().slice(0, 10));
  const [newTitle, setNewTitle] = useState<string>('');
  const [newLocationId, setNewLocationId] = useState<string>('');
  const [newLocationName, setNewLocationName] = useState<string>('');
  const [newLocationAddress, setNewLocationAddress] = useState<string>('');
  const [newGeneralCall, setNewGeneralCall] = useState<string>('۰۷:۰۰');
  const [newWeather, setNewWeather] = useState<string>('صاف و ملایم · ۱۶ تا ۲۴ درجه');
  const [newSafety, setNewSafety] = useState<string>('حضور ۱۵ دقیقه پیش از ساعت آفیش الزامی است.');
  const [newHospital, setNewHospital] = useState<string>('بیمارستان مهر تهران — خیابان ولیعصر');
  const [newParking, setNewParking] = useState<string>('پارکینگ اختصاصی تیم تولید و ون تجهیزات');
  const [newMapUrl, setNewMapUrl] = useState<string>('');
  const [newDeptTimes, setNewDeptTimes] = useState<Partial<Record<DepartmentId, string>>>({
    ...DEFAULT_DEPT_TIMES,
  });
  const [aiDrafting, setAiDrafting] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!callSheet) return;
    setCallTimeDraft(callSheet.generalCallTime);
    setWeatherDraft(callSheet.weatherSummary);
    setSafetyDraft(callSheet.safetyNotes);
    setHospitalDraft(callSheet.nearestHospital ?? '');
    setParkingDraft(callSheet.parkingNotes ?? '');
    setMapUrlDraft(callSheet.locationMapUrl ?? '');
    setDeptTimesDraft(callSheet.deptCallTimes ?? DEFAULT_DEPT_TIMES);
  }, [
    callSheet?.callSheetId,
    callSheet?.generalCallTime,
    callSheet?.weatherSummary,
    callSheet?.safetyNotes,
    callSheet?.nearestHospital,
    callSheet?.parkingNotes,
    callSheet?.locationMapUrl,
  ]);

  const canManage = effectiveRole === 'L1' || effectiveRole === 'L2';

  const availableShootDays = useMemo(() => {
    const days = Array.from(new Set(scenes.map((s) => s.shootDay))).sort((a, b) => a - b);
    return days.length > 0 ? days : [1];
  }, [scenes]);

  const dayScenesForNew = useMemo(
    () => scenes.filter((s) => s.shootDay === newShootDay),
    [scenes, newShootDay]
  );

  // Auto-sync location when selecting a shoot day in New Call Sheet modal
  useEffect(() => {
    if (!createOpen) return;
    const firstScene = dayScenesForNew[0];
    if (firstScene) {
      setNewTitle(`آفیش روز ${toPersianDigits(newShootDay)} — ${firstScene.location}`);
      const matchedLoc =
        locations.find((l) => l.locationId === firstScene.locationId) ??
        locations.find((l) => l.name.includes(firstScene.location) || firstScene.location.includes(l.name));
      if (matchedLoc) {
        setNewLocationId(matchedLoc.locationId);
        setNewLocationName(matchedLoc.name);
        setNewLocationAddress(matchedLoc.address);
        setNewParking(matchedLoc.parkingNotes || 'پارکینگ تیم تولید');
        setNewMapUrl(matchedLoc.mapUrl || '');
      } else {
        setNewLocationId('');
        setNewLocationName(firstScene.location);
        setNewLocationAddress(firstScene.location);
      }
    }
  }, [createOpen, newShootDay]);

  const syncedScenes = useMemo(() => {
    if (!callSheet) return [];
    const byId = scenes.filter((s) => callSheet.sceneIds.includes(s.sceneId));
    if (byId.length > 0) return byId;
    return scenes.filter((s) => s.shootDay === callSheet.shootDay);
  }, [callSheet, scenes]);

  const myRsvp = useMemo(() => {
    return rsvps.find((r) => r.memberId === currentMemberId) ?? rsvps[0] ?? null;
  }, [rsvps, currentMemberId]);

  const confirmedCount = rsvps.filter((r) => r.confirmed).length;
  const pendingList = rsvps.filter((r) => !r.confirmed);

  const visibleRsvps = useMemo(() => {
    return rsvps.filter((r) => {
      if (rsvpFilter === 'confirmed' && !r.confirmed) return false;
      if (rsvpFilter === 'pending' && r.confirmed) return false;
      if (levelFilter !== 'all' && r.roleLevel !== levelFilter) return false;
      return true;
    });
  }, [rsvps, rsvpFilter, levelFilter]);

  const safeMapHref = sanitizeMediaUrl(callSheet?.locationMapUrl);

  const handleCopyShareText = async () => {
    if (!callSheet) return;
    const deptLines = Object.entries(callSheet.deptCallTimes)
      .map(([k, v]) => `• ${DEPARTMENT_LABELS[k as DepartmentId] ?? k}: ${v}`)
      .join('\n');
    const sceneLines = syncedScenes
      .map((s) => `• سکانس ${s.sceneNumber} — ${s.title} (${s.intExt}/${s.dayNight})`)
      .join('\n');

    const text = [
      `🎬 کال‌شیت رسمی — ${callSheet.title}`,
      `📅 روز ${toPersianDigits(callSheet.shootDay)} | ${formatJalaliDate(callSheet.dateIso, 'long')}`,
      `⏰ آفیش عمومی: ${callSheet.generalCallTime}`,
      `📍 لوکیشن: ${callSheet.locationAddress || callSheet.location}`,
      safeMapHref ? `🗺️ نقشه: ${safeMapHref}` : '',
      callSheet.parkingNotes ? `🚐 پارکینگ: ${callSheet.parkingNotes}` : '',
      callSheet.nearestHospital ? `🏥 نزدیک‌ترین بیمارستان: ${callSheet.nearestHospital}` : '',
      `🌤️ هوا: ${callSheet.weatherSummary} (طلوع ${callSheet.sunrise} / غروب ${callSheet.sunset})`,
      '',
      '📋 ساعت حضور دپارتمان‌ها:',
      deptLines,
      '',
      '🎞️ سکانس‌های امروز:',
      sceneLines || '• مطابق استریپ‌بورد روز',
      '',
      `⚠️ ایمنی و تذکرات: ${callSheet.safetyNotes}`,
    ]
      .filter(Boolean)
      .join('\n');

    const ok = await copyToClipboard(text);
    setToast(
      ok
        ? 'متن فرمت‌شده کال‌شیت برای تلگرام و واتساپ کپی شد.'
        : 'امکان کپی خودکار نبود؛ لطفاً از دکمه چاپ استفاده کنید.'
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onPublishUpdate({
      generalCallTime: callTimeDraft,
      weatherSummary: weatherDraft,
      safetyNotes: safetyDraft,
      deptCallTimes: deptTimesDraft,
      nearestHospital: hospitalDraft.trim() || undefined,
      parkingNotes: parkingDraft.trim() || undefined,
      locationMapUrl: sanitizeMediaUrl(mapUrlDraft) ?? undefined,
    });
    setEditing(false);
    setToast('تغییرات کال‌شیت منتشر شد و اعلان به تیم ارسال گردید.');
  };

  const handleNudge = async () => {
    if (pendingList.length === 0) return;
    setNudging(true);
    try {
      await onNudgePending(pendingList.map((p) => p.crewName));
      setToast(`یادآور آنی برای ${toPersianDigits(pendingList.length)} نفر ارسال شد.`);
    } finally {
      setNudging(false);
    }
  };

  const handleAiFillNew = async () => {
    if (!onAiGenerateDraft) return;
    setAiDrafting(true);
    try {
      const loc = locations.find((l) => l.locationId === newLocationId);
      const draft = await onAiGenerateDraft(newShootDay, dayScenesForNew, loc);
      if (draft) {
        setNewGeneralCall(draft.generalCallTime || newGeneralCall);
        setNewWeather(draft.weatherSummary || newWeather);
        setNewSafety(draft.safetyNotes || newSafety);
        if (draft.deptCallTimes) {
          setNewDeptTimes((prev) => ({ ...prev, ...draft.deptCallTimes }));
        }
        if (draft.nearestHospital) setNewHospital(draft.nearestHospital);
        if (draft.parkingNotes) setNewParking(draft.parkingNotes);
        setToast('پیش‌نویس هوشمند کال‌شیت توسط AI تکمیل شد. پیش از انتشار بررسی کنید.');
      }
    } finally {
      setAiDrafting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateCallSheet || !newTitle.trim()) return;
    setCreating(true);
    try {
      const createdId = await onCreateCallSheet({
        shootDay: newShootDay,
        dateIso: newDateIso,
        title: newTitle.trim(),
        location: newLocationName.trim() || 'لوکیشن اصلی',
        locationAddress: newLocationAddress.trim() || newLocationName.trim() || 'تهران',
        locationId: newLocationId || undefined,
        locationMapUrl: sanitizeMediaUrl(newMapUrl) ?? undefined,
        nearestHospital: newHospital.trim() || undefined,
        parkingNotes: newParking.trim() || undefined,
        generalCallTime: newGeneralCall.trim() || '۰۷:۰۰',
        weatherSummary: newWeather.trim() || 'ملایم',
        sunrise: '۰۶:۱۵',
        sunset: '۱۸:۳۰',
        safetyNotes: newSafety.trim(),
        deptCallTimes: newDeptTimes,
        sceneIds: dayScenesForNew.map((s) => s.sceneId),
        published: false,
      });
      if (createdId && onSelectCallSheet) {
        onSelectCallSheet(createdId);
      }
      setCreateOpen(false);
      setToast(`کال‌شیت روز ${toPersianDigits(newShootDay)} با ماتریس RSVP زنده ساخته شد.`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="studio-stack">
      {/* Sub-Tabs Bar */}
      <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl studio-surface w-fit">
        <button
          type="button"
          onClick={() => setActiveSubTab('callsheet')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'callsheet'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          آفیش روزانه (Call Sheet)
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('actor_script')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'actor_script'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Drama className="w-3.5 h-3.5" />
          فیلم‌نامه احساسی بازیگر
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('crew_lite')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'crew_lite'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          نمای موبایل صحنه (Crew Lite)
        </button>
      </div>

      {activeSubTab === 'actor_script' ? (
        <ActorEmotionalScriptView
          scenes={scenes}
          lookbookAssets={lookbookAssets}
          notes={actorScriptNotes}
          effectiveRole={effectiveRole}
          userName={userName}
          onSaveNote={onSaveActorNote}
          onDeleteNote={onDeleteActorNote}
        />
      ) : activeSubTab === 'crew_lite' ? (
        <CrewLiteView
          currentMemberId={currentMemberId}
          callSheet={callSheet}
          rsvps={rsvps}
          shots={shots}
          voiceWasteTasks={voiceWasteTasks}
          onToggleRsvp={onToggleRsvp}
          onUpdateVoiceStatus={onUpdateVoiceStatus ?? (async () => {})}
          onSendQuickPing={onSendQuickPing ?? (async () => {})}
          onOpenVoiceWaste={onOpenVoiceWaste ?? (() => {})}
        />
      ) : (
      <>
      {/* Multi-Day Call Sheet Selector Strip */}
      <div className="studio-surface rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-ink-secondary">روزهای کال‌شیت:</span>
          {callSheets.map((cs) => {
            const active = (selectedCallSheetId || callSheet?.callSheetId) === cs.callSheetId;
            return (
              <button
                key={cs.callSheetId}
                type="button"
                onClick={() => onSelectCallSheet?.(cs.callSheetId)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-accent text-accent-ink'
                    : 'bg-surface-elevated border border-line text-ink-secondary hover:text-ink hover:border-accent-border'
                }`}
              >
                روز {toPersianDigits(cs.shootDay)} · {formatJalaliDate(cs.dateIso, 'short')}
              </button>
            );
          })}
        </div>

        {canManage && onCreateCallSheet && (
          <button
            type="button"
            onClick={() => {
              const nextDay =
                availableShootDays.find((d) => !callSheets.some((c) => c.shootDay === d)) ??
                (callSheets.length > 0
                  ? Math.max(...callSheets.map((c) => c.shootDay)) + 1
                  : 1);
              setNewShootDay(nextDay);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            ساخت کال‌شیت روز جدید
          </button>
        )}
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {!callSheet ? (
        <div className="studio-surface rounded-2xl p-10 text-center text-sm text-ink-secondary">
          هنوز کال‌شیتی برای این پروژه منتشر نشده است. از دکمه «ساخت کال‌شیت روز جدید» استفاده کنید.
        </div>
      ) : (
        <>
          {/* Call Sheet Masthead */}
          <div className="studio-surface studio-card-pad rounded-2xl space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-accent-text font-medium">
                  <span>کال‌شیت رسمی · روز {toPersianDigits(callSheet.shootDay)} فیلم‌برداری</span>
                  <span aria-hidden="true" className="text-ink-muted">·</span>
                  <span className="text-ink-secondary">{formatJalaliDate(callSheet.dateIso, 'long')}</span>
                </div>
                <h1 className="font-display text-xl font-bold text-ink">{callSheet.title}</h1>
                <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-accent-text" />
                    {callSheet.locationAddress || callSheet.location}
                  </span>
                  {safeMapHref && (
                    <a
                      href={safeMapHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-accent-text hover:underline font-semibold"
                    >
                      <ExternalLink className="w-3 h-3" />
                      مسیریابی نقشه
                    </a>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {myRsvp && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onToggleRsvp(myRsvp.memberId, !myRsvp.confirmed)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      myRsvp.confirmed
                        ? 'bg-emerald-500/12 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                        : 'bg-accent hover:bg-accent-hover text-accent-ink'
                    }`}
                  >
                    <UserCheck className="w-4 h-4" />
                    {myRsvp.confirmed ? 'دریافت آفیش شما تایید شد' : 'تایید یک‌ضرب آفیش'}
                  </motion.button>
                )}

                <button
                  type="button"
                  onClick={handleCopyShareText}
                  className="px-3 py-2 rounded-xl bg-surface-elevated border border-line hover:border-accent-border text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5 text-accent-text" />
                  کپی برای تلگرام/واتساپ
                </button>

                {onPrintCallSheet && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={onPrintCallSheet}
                    className="px-3 py-2 rounded-xl bg-surface-elevated border border-line hover:border-accent-border text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5 text-accent-text" />
                    چاپ / PDF
                  </motion.button>
                )}

                {canManage && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setEditing((v) => !v)}
                    className="px-3 py-2 rounded-xl bg-surface-elevated border border-line hover:border-accent-border text-xs font-medium text-ink cursor-pointer whitespace-nowrap transition-colors"
                  >
                    ویرایش کامل
                  </motion.button>
                )}
              </div>
            </div>

            {/* Key Logistics Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-line">
              <div className="studio-inset rounded-xl p-3.5">
                <div className="text-[11px] text-ink-secondary flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-accent-text" />
                  ساعت آفیش عمومی (General Call)
                </div>
                <div className="text-lg font-bold text-ink tabular-nums-mono mt-1">
                  {callSheet.generalCallTime}
                </div>
              </div>

              <div className="studio-inset rounded-xl p-3.5">
                <div className="text-[11px] text-ink-secondary flex items-center gap-1.5">
                  <CloudSun className="w-3.5 h-3.5 text-sky-500" />
                  وضعیت هوا
                </div>
                <div className="text-xs font-medium text-ink mt-1.5 leading-snug">
                  {callSheet.weatherSummary}
                </div>
              </div>

              <div className="studio-inset rounded-xl p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-ink-secondary flex items-center gap-1">
                    <Sunrise className="w-3.5 h-3.5 text-amber-500" /> طلوع
                  </div>
                  <div className="text-sm font-semibold text-ink tabular-nums-mono mt-1">
                    {callSheet.sunrise}
                  </div>
                </div>
                <div className="h-8 w-px bg-line" />
                <div>
                  <div className="text-[11px] text-ink-secondary flex items-center gap-1">
                    <Sunset className="w-3.5 h-3.5 text-orange-500" /> غروب
                  </div>
                  <div className="text-sm font-semibold text-ink tabular-nums-mono mt-1">
                    {callSheet.sunset}
                  </div>
                </div>
              </div>

              <div className="studio-inset rounded-xl p-3.5">
                <div className="text-[11px] text-ink-secondary">وضعیت تایید عوامل</div>
                <div className="text-lg font-bold text-emerald-500 tabular-nums-mono mt-1">
                  {toPersianDigits(confirmedCount)} از {toPersianDigits(rsvps.length)} نفر
                </div>
              </div>
            </div>

            {/* Hospital & Parking Logistics Row */}
            {(callSheet.nearestHospital || callSheet.parkingNotes) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {callSheet.nearestHospital && (
                  <div className="rounded-xl border border-line bg-surface-elevated/40 px-3.5 py-2.5 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="text-ink-muted">نزدیک‌ترین بیمارستان:</span>
                    <span className="font-semibold text-ink">{callSheet.nearestHospital}</span>
                  </div>
                )}
                {callSheet.parkingNotes && (
                  <div className="rounded-xl border border-line bg-surface-elevated/40 px-3.5 py-2.5 flex items-center gap-2">
                    <Car className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="text-ink-muted">پارکینگ و لجستیک:</span>
                    <span className="font-semibold text-ink">{callSheet.parkingNotes}</span>
                  </div>
                )}
              </div>
            )}

            {/* Full Inline Edit Form for L1/L2 */}
            <AnimatePresence>
              {editing && canManage && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleSaveEdit}
                  className="overflow-hidden pt-4 border-t border-line space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-ink-secondary mb-1">ساعت آفیش عمومی</label>
                      <input
                        value={callTimeDraft}
                        onChange={(e) => setCallTimeDraft(e.target.value)}
                        className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs text-ink-secondary mb-1">خلاصه آب‌وهوا</label>
                      <input
                        value={weatherDraft}
                        onChange={(e) => setWeatherDraft(e.target.value)}
                        className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-ink-secondary mb-1">نزدیک‌ترین بیمارستان</label>
                      <input
                        value={hospitalDraft}
                        onChange={(e) => setHospitalDraft(e.target.value)}
                        className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-ink-secondary mb-1">پارکینگ و محل ون‌ها</label>
                      <input
                        value={parkingDraft}
                        onChange={(e) => setParkingDraft(e.target.value)}
                        className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-ink-secondary mb-1">لینک نقشه (https://)</label>
                      <input
                        dir="ltr"
                        value={mapUrlDraft}
                        onChange={(e) => setMapUrlDraft(e.target.value)}
                        placeholder="https://maps.google.com/..."
                        className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                      />
                    </div>
                  </div>

                  {/* Per-Department Call Times Editor */}
                  <div className="rounded-xl border border-line bg-surface-elevated/40 p-3 space-y-2">
                    <div className="text-xs font-bold text-ink">ویرایش ساعت حضور دپارتمان‌ها</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                      {Object.entries(deptTimesDraft).map(([deptKey, val]) => (
                        <div key={deptKey}>
                          <label className="block text-[10px] text-ink-muted mb-0.5">
                            {DEPARTMENT_LABELS[deptKey as DepartmentId] ?? deptKey}
                          </label>
                          <input
                            value={val ?? ''}
                            onChange={(e) =>
                              setDeptTimesDraft((prev) => ({ ...prev, [deptKey]: e.target.value }))
                            }
                            className="w-full h-8 px-2 rounded-lg studio-input text-xs tabular-nums-mono"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">تذکرات ایمنی و لجستیک</label>
                    <textarea
                      rows={2}
                      value={safetyDraft}
                      onChange={(e) => setSafetyDraft(e.target.value)}
                      className="w-full p-3 rounded-xl studio-input text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="px-3 py-1.5 rounded-lg text-xs text-ink-secondary hover:text-ink hover:bg-surface-hover cursor-pointer"
                    >
                      انصراف
                    </button>
                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.97 }}
                      className="px-4 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold cursor-pointer"
                    >
                      ذخیره و ارسال اعلان تغییر به تیم
                    </motion.button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>

          {/* Department Call Times & Synced Scenes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 studio-surface studio-card-pad rounded-2xl space-y-4">
              <h2 className="font-display text-sm font-bold text-ink">ساعت حضور به تفکیک دپارتمان</h2>
              <div className="divide-y divide-line">
                {Object.entries(callSheet.deptCallTimes).map(([deptKey, time]) => (
                  <div key={deptKey} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-ink-secondary">
                      {DEPARTMENT_LABELS[deptKey as DepartmentId] ?? deptKey}
                    </span>
                    <span className="tabular-nums-mono font-semibold text-accent-text">{time}</span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-line space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-500">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  الزامات ایمنی و فنی صحنه
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">{callSheet.safetyNotes}</p>
              </div>
            </div>

            <div className="lg:col-span-7 studio-surface studio-card-pad rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-ink">سکانس‌های برنامه‌ریزی‌شده</h2>
                <span className="text-xs text-ink-muted tabular-nums-mono">
                  همگام با Stripboard · {toPersianDigits(syncedScenes.length)} سکانس
                </span>
              </div>
              <div className="divide-y divide-line">
                {syncedScenes.map((sc) => (
                  <div
                    key={sc.sceneId}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-semibold text-ink">
                        سکانس {sc.sceneNumber} — {sc.title}
                      </div>
                      <div className="text-xs text-ink-muted mt-0.5">
                        {sc.location} · {formatScriptEighths(sc.eighths)} · {DEPARTMENT_LABELS[sc.department]}
                      </div>
                    </div>
                    <span className="text-xs font-medium text-accent-text shrink-0">
                      {sc.intExt === 'EXT' ? 'خارجی' : 'داخلی'} / {sc.dayNight === 'NIGHT' ? 'شب' : 'روز'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Crew RSVP Matrix */}
          <div className="studio-surface studio-card-pad rounded-2xl space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-ink">
                  ماتریس زنده تایید دریافت آفیش ({toPersianDigits(rsvps.length)} نفر)
                </h2>
                <p className="text-xs text-ink-secondary mt-0.5">
                  {toPersianDigits(confirmedCount)} نفر تایید کرده‌اند · {toPersianDigits(pendingList.length)} نفر در انتظار تایید
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center p-1 studio-inset rounded-xl">
                  {(['all', 'pending', 'confirmed'] as const).map((f) => {
                    const active = rsvpFilter === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setRsvpFilter(f)}
                        className={`relative px-2.5 py-1 text-xs rounded-lg cursor-pointer whitespace-nowrap transition-colors ${
                          active ? 'text-accent-text font-semibold' : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="rsvpFilterTab"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-surface border border-line"
                          />
                        )}
                        <span className="relative z-10">
                          {f === 'all'
                            ? 'همه'
                            : f === 'pending'
                            ? `تاییدنشده (${toPersianDigits(pendingList.length)})`
                            : 'تاییدشده'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <select
                  aria-label="فیلتر سطح"
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value as 'all' | RoleLevel)}
                  className="h-9 px-2.5 rounded-xl studio-input text-xs"
                >
                  <option value="all">همه سطوح (L1–L4)</option>
                  <option value="L1">L1</option>
                  <option value="L2">L2</option>
                  <option value="L3">L3</option>
                  <option value="L4">L4</option>
                </select>

                {canManage && pendingList.length > 0 && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={nudging}
                    onClick={handleNudge}
                    className="px-3.5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    {nudging
                      ? 'در حال ارسال...'
                      : `ارسال یادآور آنی (${toPersianDigits(pendingList.length)} نفر)`}
                  </motion.button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-line text-[11px] text-ink-muted">
                    <th className="py-2.5 px-3 font-medium">نام عضو</th>
                    <th className="py-2.5 px-3 font-medium">سطح</th>
                    <th className="py-2.5 px-3 font-medium">دپارتمان</th>
                    <th className="py-2.5 px-3 font-medium">وضعیت تایید</th>
                    <th className="py-2.5 px-3 font-medium text-left">اقدام</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-xs">
                  {visibleRsvps.map((r) => (
                    <tr key={r.memberId} className="hover:bg-surface-hover h-10 transition-colors">
                      <td className="py-2 px-3 font-medium text-ink">{r.crewName}</td>
                      <td className="py-2 px-3 tabular-nums-mono text-accent-text font-semibold">
                        {r.roleLevel}
                      </td>
                      <td className="py-2 px-3 text-ink-secondary">{DEPARTMENT_LABELS[r.department]}</td>
                      <td className="py-2 px-3">
                        {r.confirmed ? (
                          <span className="text-emerald-500 inline-flex items-center gap-1 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> تایید شده
                          </span>
                        ) : (
                          <span className="text-amber-500">در انتظار تایید</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-left">
                        {(canManage || r.memberId === currentMemberId) && (
                          <button
                            type="button"
                            onClick={() => onToggleRsvp(r.memberId, !r.confirmed)}
                            className="text-xs text-ink-secondary hover:text-accent-text underline underline-offset-4 cursor-pointer transition-colors"
                          >
                            {r.confirmed ? 'لغو تایید' : 'ثبت تایید'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Create New Multi-Day Call Sheet Modal */}
      {createOpen && canManage && onCreateCallSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-line studio-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-sm font-black text-ink">ساخت کال‌شیت جدید همگام با استریپ‌بورد</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-ink-secondary mb-1">روز فیلم‌برداری</label>
                  <select
                    value={newShootDay}
                    onChange={(e) => setNewShootDay(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded-xl studio-input"
                  >
                    {Array.from(new Set([...availableShootDays, newShootDay]))
                      .sort((a, b) => a - b)
                      .map((d) => (
                        <option key={d} value={d}>
                          روز {toPersianDigits(d)} ({toPersianDigits(scenes.filter((s) => s.shootDay === d).length)} سکانس)
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">تاریخ (میلادی / معادل شمسی)</label>
                  <input
                    type="date"
                    value={newDateIso}
                    onChange={(e) => setNewDateIso(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">ساعت آفیش عمومی</label>
                  <input
                    value={newGeneralCall}
                    onChange={(e) => setNewGeneralCall(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
              </div>

              {onAiGenerateDraft && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-border bg-accent-soft/40 p-3">
                  <div className="text-ink">
                    <span className="font-bold">تولید خودکار پیش‌نویس با هوش مصنوعی:</span>{' '}
                    <span className="text-ink-secondary">
                      ساعات دپارتمان‌ها و نکات ایمنی را براساس {toPersianDigits(dayScenesForNew.length)} سکانس روز {toPersianDigits(newShootDay)} تنظیم می‌کند.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={aiDrafting}
                    onClick={handleAiFillNew}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-accent-ink hover:bg-accent-hover cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiDrafting ? 'در حال تحلیل...' : 'تکمیل هوشمند AI'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-ink-secondary mb-1">عنوان کال‌شیت *</label>
                  <input
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                {locations.length > 0 && (
                  <div>
                    <label className="block text-ink-secondary mb-1">انتخاب از بانک لوکیشن‌ها</label>
                    <select
                      value={newLocationId}
                      onChange={(e) => {
                        const loc = locations.find((l) => l.locationId === e.target.value);
                        setNewLocationId(e.target.value);
                        if (loc) {
                          setNewLocationName(loc.name);
                          setNewLocationAddress(loc.address);
                          setNewParking(loc.parkingNotes);
                          setNewMapUrl(loc.mapUrl ?? '');
                        }
                      }}
                      className="w-full h-9 px-2.5 rounded-xl studio-input"
                    >
                      <option value="">لوکیشن دستی...</option>
                      {locations.map((l) => (
                        <option key={l.locationId} value={l.locationId}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-ink-secondary mb-1">نام لوکیشن</label>
                  <input
                    required
                    value={newLocationName}
                    onChange={(e) => setNewLocationName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-ink-secondary mb-1">آدرس دقیق</label>
                  <input
                    value={newLocationAddress}
                    onChange={(e) => setNewLocationAddress(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">نزدیک‌ترین بیمارستان</label>
                  <input
                    value={newHospital}
                    onChange={(e) => setNewHospital(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">پارکینگ و محل ون‌ها</label>
                  <input
                    value={newParking}
                    onChange={(e) => setNewParking(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">وضعیت آب‌وهوا</label>
                  <input
                    value={newWeather}
                    onChange={(e) => setNewWeather(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">لینک نقشه (اختیاری)</label>
                  <input
                    dir="ltr"
                    value={newMapUrl}
                    onChange={(e) => setNewMapUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-ink-secondary mb-1">تذکرات ایمنی و صحنه</label>
                <textarea
                  rows={2}
                  value={newSafety}
                  onChange={(e) => setNewSafety(e.target.value)}
                  className="w-full p-2.5 rounded-xl studio-input"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-line text-ink-secondary cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-bold cursor-pointer disabled:opacity-60"
                >
                  {creating ? 'در حال ساخت...' : 'انتشار کال‌شیت و ساخت RSVP عوامل'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
