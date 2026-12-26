import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Drama,
  Lock,
  Pencil,
  Plus,
  Save,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActorScriptNote,
  LookbookAsset,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import { ACTOR_EMOTIONAL_BEATS } from '../data/v4SeedData';
import { toPersianDigits } from '../utils/jalali';

interface ActorEmotionalScriptViewProps {
  scenes: ScheduleScene[];
  lookbookAssets?: LookbookAsset[];
  notes?: ActorScriptNote[];
  effectiveRole?: RoleLevel;
  userName?: string;
  onSaveNote?: (
    noteId: string | null,
    payload: Omit<ActorScriptNote, 'noteId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteNote?: (noteId: string) => Promise<void>;
}

interface MergedBeat {
  key: string;
  noteId?: string;
  sceneId: string;
  sceneNumber: string;
  shootDay: number;
  location: string;
  characterName: string;
  actorName: string;
  beforeEmotion: string;
  peakBeat: string;
  afterEmotion: string;
  keyLine: string;
  personalNote: string;
  wardrobeNote: string;
  continuityProp: string;
  lockedWardrobeTitle?: string;
  isPersisted: boolean;
}

export const ActorEmotionalScriptView: React.FC<ActorEmotionalScriptViewProps> = ({
  scenes,
  lookbookAssets = [],
  notes = [],
  effectiveRole = 'L4',
  userName = 'کاربر',
  onSaveNote,
  onDeleteNote,
}) => {
  const [selectedCharacter, setSelectedCharacter] = useState<string>('all');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftBefore, setDraftBefore] = useState('');
  const [draftPeak, setDraftPeak] = useState('');
  const [draftAfter, setDraftAfter] = useState('');
  const [draftKeyLine, setDraftKeyLine] = useState('');
  const [draftPersonalNote, setDraftPersonalNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Add new custom emotional beat state
  const [showAdd, setShowAdd] = useState(false);
  const [newSceneId, setNewSceneId] = useState(scenes[0]?.sceneId ?? '');
  const [newCharName, setNewCharName] = useState('');
  const [newActorName, setNewActorName] = useState(userName);
  const [newBefore, setNewBefore] = useState('');
  const [newPeak, setNewPeak] = useState('');
  const [newAfter, setNewAfter] = useState('');
  const [newKeyLine, setNewKeyLine] = useState('');
  const [newPersonalNote, setNewPersonalNote] = useState('');

  const mergedBeats = useMemo<MergedBeat[]>(() => {
    const bySceneChar = new Map<string, MergedBeat>();

    for (const beat of ACTOR_EMOTIONAL_BEATS) {
      const liveScene = scenes.find(
        (s) => s.sceneId === beat.sceneId || s.sceneNumber === beat.sceneNumber
      );
      const lockedWardrobe = lookbookAssets.find(
        (a) => a.kind === 'wardrobe_lock' && a.sceneNumbers.includes(beat.sceneNumber)
      );
      const k = `${beat.sceneNumber}__${beat.characterName}`;
      bySceneChar.set(k, {
        key: k,
        sceneId: liveScene?.sceneId ?? beat.sceneId,
        sceneNumber: beat.sceneNumber,
        shootDay: liveScene?.shootDay ?? beat.shootDay,
        location: liveScene?.location ?? beat.location,
        characterName: beat.characterName,
        actorName: beat.actorName,
        beforeEmotion: beat.beforeEmotion,
        peakBeat: beat.peakBeat,
        afterEmotion: beat.afterEmotion,
        keyLine: beat.keyLine,
        personalNote: '',
        wardrobeNote: beat.wardrobeNote,
        continuityProp: beat.continuityProp,
        lockedWardrobeTitle: lockedWardrobe?.title,
        isPersisted: false,
      });
    }

    for (const n of notes) {
      const liveScene = scenes.find(
        (s) => s.sceneId === n.sceneId || s.sceneNumber === n.sceneNumber
      );
      const lockedWardrobe = lookbookAssets.find(
        (a) => a.kind === 'wardrobe_lock' && a.sceneNumbers.includes(n.sceneNumber)
      );
      const k = `${n.sceneNumber}__${n.characterName}`;
      const existing = bySceneChar.get(k);
      bySceneChar.set(k, {
        key: k,
        noteId: n.noteId,
        sceneId: n.sceneId || liveScene?.sceneId || existing?.sceneId || 'scene_custom',
        sceneNumber: n.sceneNumber,
        shootDay: liveScene?.shootDay ?? existing?.shootDay ?? 1,
        location: liveScene?.location ?? existing?.location ?? 'لوکیشن ثبت‌شده',
        characterName: n.characterName,
        actorName: n.actorName || existing?.actorName || userName,
        beforeEmotion: n.beforeEmotion || existing?.beforeEmotion || '',
        peakBeat: n.peakBeat || existing?.peakBeat || '',
        afterEmotion: n.afterEmotion || existing?.afterEmotion || '',
        keyLine: n.keyLine || existing?.keyLine || '',
        personalNote: n.personalNote || '',
        wardrobeNote: existing?.wardrobeNote || 'طبق راکورد لباس سکانس',
        continuityProp: existing?.continuityProp || 'آکسسوار صحنه',
        lockedWardrobeTitle: lockedWardrobe?.title ?? existing?.lockedWardrobeTitle,
        isPersisted: true,
      });
    }

    return Array.from(bySceneChar.values()).sort((a, b) => a.shootDay - b.shootDay);
  }, [scenes, lookbookAssets, notes, userName]);

  const characters = useMemo(
    () => Array.from(new Set(mergedBeats.map((b) => b.characterName))),
    [mergedBeats]
  );

  const visibleBeats = useMemo(
    () =>
      selectedCharacter === 'all'
        ? mergedBeats
        : mergedBeats.filter((b) => b.characterName === selectedCharacter),
    [mergedBeats, selectedCharacter]
  );

  const startEdit = (beat: MergedBeat) => {
    setEditingKey(beat.key);
    setDraftBefore(beat.beforeEmotion);
    setDraftPeak(beat.peakBeat);
    setDraftAfter(beat.afterEmotion);
    setDraftKeyLine(beat.keyLine);
    setDraftPersonalNote(beat.personalNote);
  };

  const handleSaveBeat = async (beat: MergedBeat) => {
    if (!onSaveNote) return;
    setSaving(true);
    try {
      await onSaveNote(beat.noteId ?? null, {
        sceneId: beat.sceneId,
        sceneNumber: beat.sceneNumber,
        characterName: beat.characterName,
        actorName: beat.actorName,
        shootDay: beat.shootDay,
        location: beat.location,
        beforeEmotion: draftBefore.trim(),
        peakBeat: draftPeak.trim(),
        afterEmotion: draftAfter.trim(),
        continuityProp: beat.continuityProp,
        wardrobeNote: beat.wardrobeNote,
        keyLine: draftKeyLine.trim(),
        personalNote: draftPersonalNote.trim(),
      });
      setEditingKey(null);
      setToast(`یادداشت حسی سکانس ${beat.sceneNumber} (${beat.characterName}) در فضای ابری ذخیره شد.`);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveNote || !newCharName.trim() || !newPeak.trim()) return;
    const sc = scenes.find((s) => s.sceneId === newSceneId) ?? scenes[0];
    setSaving(true);
    try {
      await onSaveNote(null, {
        sceneId: sc?.sceneId ?? 'scene_01',
        sceneNumber: sc?.sceneNumber ?? '1',
        characterName: newCharName.trim(),
        actorName: newActorName.trim() || userName,
        shootDay: sc?.shootDay ?? 1,
        location: sc?.location ?? 'لوکیشن اصلی',
        beforeEmotion: newBefore.trim() || 'ورود متمرکز به صحنه',
        peakBeat: newPeak.trim(),
        afterEmotion: newAfter.trim() || 'گذار احساسی پس از کات',
        continuityProp: '',
        wardrobeNote: '',
        keyLine: newKeyLine.trim(),
        personalNote: newPersonalNote.trim(),
      });
      setNewCharName('');
      setNewBefore('');
      setNewPeak('');
      setNewAfter('');
      setNewKeyLine('');
      setNewPersonalNote('');
      setShowAdd(false);
      setToast('بیت احساسی جدید در Firestore ذخیره شد.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      <div className="studio-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center">
            <Drama className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-ink font-display">
              فیلم‌نامه احساسی و قوس بازیگری به ترتیب روز فیلم‌برداری
            </h2>
            <p className="text-xs text-ink-muted">
              تضمین تداوم حسی بازیگر در فیلم‌برداری غیرخطی، همراه با یادداشت‌های شخصی ابری و راکورد لباس
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCharacter('all')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
              selectedCharacter === 'all'
                ? 'bg-accent text-accent-ink'
                : 'bg-surface-inset border border-line text-ink-secondary hover:text-ink'
            }`}
          >
            همه شخصیت‌ها
          </button>
          {characters.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setSelectedCharacter(ch)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                selectedCharacter === ch
                  ? 'bg-accent text-accent-ink'
                  : 'bg-surface-inset border border-line text-ink-secondary hover:text-ink'
              }`}
            >
              {ch}
            </button>
          ))}
          {onSaveNote && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              ثبت یادداشت حسی
            </button>
          )}
        </div>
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

      {showAdd && onSaveNote && (
        <form
          onSubmit={handleCreateBeat}
          className="studio-surface border-accent-border rounded-2xl p-4 space-y-3 text-xs"
        >
          <div className="font-display font-bold text-ink">افزودن یادداشت حسی جدید روی سکانس</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-ink-secondary mb-1">سکانس مرتبط</label>
              <select
                value={newSceneId}
                onChange={(e) => setNewSceneId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl studio-input"
              >
                {scenes.map((sc) => (
                  <option key={sc.sceneId} value={sc.sceneId}>
                    روز {toPersianDigits(sc.shootDay)} · سکانس {sc.sceneNumber} — {sc.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-ink-secondary mb-1">نام شخصیت *</label>
              <input
                required
                value={newCharName}
                onChange={(e) => setNewCharName(e.target.value)}
                placeholder="مثلاً: کیان"
                className="w-full h-9 px-3 rounded-xl studio-input"
              />
            </div>
            <div>
              <label className="block text-ink-secondary mb-1">نام بازیگر</label>
              <input
                value={newActorName}
                onChange={(e) => setNewActorName(e.target.value)}
                className="w-full h-9 px-3 rounded-xl studio-input"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              value={newBefore}
              onChange={(e) => setNewBefore(e.target.value)}
              placeholder="حال پیش از ورود (Before)..."
              className="h-9 px-3 rounded-xl studio-input"
            />
            <input
              required
              value={newPeak}
              onChange={(e) => setNewPeak(e.target.value)}
              placeholder="اوج احساسی صحنه (Peak Beat) *"
              className="h-9 px-3 rounded-xl studio-input"
            />
            <input
              value={newAfter}
              onChange={(e) => setNewAfter(e.target.value)}
              placeholder="گذار پس از صحنه (After)..."
              className="h-9 px-3 rounded-xl studio-input"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              value={newKeyLine}
              onChange={(e) => setNewKeyLine(e.target.value)}
              placeholder="دیالوگ کلیدی سکانس..."
              className="h-9 px-3 rounded-xl studio-input"
            />
            <input
              value={newPersonalNote}
              onChange={(e) => setNewPersonalNote(e.target.value)}
              placeholder="یادداشت شخصی بازیگر / کارگردان..."
              className="h-9 px-3 rounded-xl studio-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-1.5 text-ink-secondary hover:text-ink cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-xl bg-accent text-accent-ink font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'در حال ذخیره...' : 'ذخیره در فضای ابری'}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3.5">
        {visibleBeats.map((beat) => {
          const isEditing = editingKey === beat.key;
          return (
            <div key={beat.key} className="studio-surface rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-lg bg-accent text-accent-ink text-xs font-bold tabular-nums-mono inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    روز {toPersianDigits(beat.shootDay)}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-surface-inset border border-line text-xs font-bold text-ink tabular-nums-mono">
                    سکانس {toPersianDigits(beat.sceneNumber)}
                  </span>
                  <span className="text-sm font-bold text-ink">
                    {beat.characterName} ({beat.actorName})
                  </span>
                  {beat.isPersisted && (
                    <span className="text-[10px] font-semibold text-emerald-500">ذخیره‌شده ابری</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-muted">{beat.location}</span>
                  {onSaveNote && !isEditing && (
                    <button
                      type="button"
                      onClick={() => startEdit(beat)}
                      className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-elevated px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-accent-border cursor-pointer"
                    >
                      <Pencil className="w-3 h-3 text-accent-text" />
                      ویرایش یادداشت
                    </button>
                  )}
                  {beat.noteId && onDeleteNote && (effectiveRole === 'L1' || effectiveRole === 'L2' || beat.isPersisted) && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteNote(beat.noteId!);
                        setToast('یادداشت ابری حذف شد.');
                      }}
                      title="حذف یادداشت ذخیره‌شده"
                      className="p-1.5 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {isEditing ? (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-ink-muted mb-1">حال پیش از ورود (Before)</label>
                      <textarea
                        rows={2}
                        value={draftBefore}
                        onChange={(e) => setDraftBefore(e.target.value)}
                        className="w-full p-2.5 rounded-xl studio-input"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-accent-text mb-1">اوج احساسی صحنه (Peak Beat)</label>
                      <textarea
                        rows={2}
                        value={draftPeak}
                        onChange={(e) => setDraftPeak(e.target.value)}
                        className="w-full p-2.5 rounded-xl studio-input"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-ink-muted mb-1">گذار پس از صحنه (After)</label>
                      <textarea
                        rows={2}
                        value={draftAfter}
                        onChange={(e) => setDraftAfter(e.target.value)}
                        className="w-full p-2.5 rounded-xl studio-input"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      value={draftKeyLine}
                      onChange={(e) => setDraftKeyLine(e.target.value)}
                      placeholder="دیالوگ کلیدی..."
                      className="h-9 px-3 rounded-xl studio-input"
                    />
                    <input
                      value={draftPersonalNote}
                      onChange={(e) => setDraftPersonalNote(e.target.value)}
                      placeholder="یادداشت شخصی بازیگر / هدایت کارگردان..."
                      className="h-9 px-3 rounded-xl studio-input"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingKey(null)}
                      className="px-3 py-1.5 text-ink-secondary hover:text-ink cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveBeat(beat)}
                      className="inline-flex items-center gap-1 rounded-xl bg-accent px-4 py-1.5 font-bold text-accent-ink cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? 'در حال ذخیره...' : 'ذخیره در فضای ابری'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-surface-inset border border-line space-y-1">
                      <div className="text-[11px] font-bold text-ink-muted">حال پیش از ورود (Before)</div>
                      <p className="text-ink-secondary leading-relaxed">{beat.beforeEmotion}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-accent-soft border border-accent-border space-y-1">
                      <div className="text-[11px] font-bold text-accent-text flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        اوج احساسی صحنه (Peak Beat)
                      </div>
                      <p className="text-ink font-medium leading-relaxed">{beat.peakBeat}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-surface-inset border border-line space-y-1">
                      <div className="text-[11px] font-bold text-ink-muted">گذار پس از صحنه (After)</div>
                      <p className="text-ink-secondary leading-relaxed">{beat.afterEmotion}</p>
                    </div>
                  </div>

                  {beat.keyLine && (
                    <div className="p-3 rounded-xl bg-surface-elevated border border-line text-xs italic text-ink">
                      {beat.keyLine}
                    </div>
                  )}

                  {beat.personalNote && (
                    <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/8 text-xs text-ink">
                      <span className="font-bold text-emerald-500 ml-1">یادداشت ثبت‌شده:</span>
                      {beat.personalNote}
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
                <div className="flex flex-wrap items-center gap-4 text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <Shirt className="w-3.5 h-3.5 text-accent-text" />
                    لباس: <strong className="text-ink">{beat.wardrobeNote}</strong>
                  </span>
                  <span>
                    آکسسوار کلیدی: <strong className="text-ink">{beat.continuityProp}</strong>
                  </span>
                </div>

                {beat.lockedWardrobeTitle && (
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-[11px] inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    {beat.lockedWardrobeTitle}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
