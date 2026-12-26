import React, { useMemo, useState } from 'react';
import {
  Bot,
  Camera,
  CheckCircle2,
  Clapperboard,
  Film,
  Lock,
  Mic,
  Palette,
  Sparkles,
} from 'lucide-react';
import {
  ContinuityTake,
  LookbookAsset,
  ScheduleScene,
  StoryboardShot,
} from '../types/clacket';
import {
  CAMERA_BODIES,
  CINEMA_LENSES,
  computeOptics,
  resolveSetForScene,
} from '../data/storyboardCatalog';
import { StoryboardFloorPlan } from './StoryboardFloorPlan';
import { StoryboardMannequinSvg } from './StoryboardMannequinSvg';
import { toPersianDigits } from '../utils/jalali';

interface DirectorMonitorViewProps {
  scenes: ScheduleScene[];
  shots: StoryboardShot[];
  takes: ContinuityTake[];
  lookbookAssets: LookbookAsset[];
  onOpenVoiceWaste: () => void;
  onOpenCopilot: () => void;
  onNavigate: (tab: string) => void;
}

export const DirectorMonitorView: React.FC<DirectorMonitorViewProps> = ({
  scenes,
  shots,
  takes,
  lookbookAssets,
  onOpenVoiceWaste,
  onOpenCopilot,
  onNavigate,
}) => {
  const orderedShots = useMemo(
    () => [...shots].sort((a, b) => a.orderIndex - b.orderIndex),
    [shots]
  );
  const [selectedShotId, setSelectedShotId] = useState<string>(
    orderedShots[0]?.shotId ?? ''
  );

  const activeShot = useMemo(
    () => orderedShots.find((s) => s.shotId === selectedShotId) ?? orderedShots[0] ?? null,
    [orderedShots, selectedShotId]
  );

  const activeIndex = orderedShots.findIndex((s) => s.shotId === activeShot?.shotId);
  const nextShot =
    activeIndex >= 0 && activeIndex + 1 < orderedShots.length
      ? orderedShots[activeIndex + 1]
      : null;

  const activeScene = useMemo(
    () =>
      scenes.find(
        (sc) =>
          sc.sceneId === activeShot?.sceneId || sc.sceneNumber === activeShot?.sceneNumber
      ) ?? null,
    [scenes, activeShot]
  );

  const activeShotTakes = useMemo(() => {
    if (!activeShot) return [];
    return takes.filter(
      (t) =>
        (t.sceneId === activeShot.sceneId || t.sceneNumber === activeShot.sceneNumber) &&
        t.shotNumber === activeShot.shotNumber
    );
  }, [takes, activeShot]);

  const circleTake = activeShotTakes.find((t) => t.isCircleTake) ?? null;

  const sceneLookbooks = useMemo(() => {
    if (!activeShot) return [];
    return lookbookAssets.filter((a) => a.sceneNumbers.includes(activeShot.sceneNumber));
  }, [lookbookAssets, activeShot]);

  const lockedSet = useMemo(
    () => resolveSetForScene(activeShot?.sceneId ?? 'scene_02', activeShot?.setId),
    [activeShot]
  );

  const cameraBody = useMemo(
    () => CAMERA_BODIES.find((c) => c.id === activeShot?.cameraBodyId) ?? CAMERA_BODIES[0],
    [activeShot]
  );

  const lensSpec = useMemo(
    () => CINEMA_LENSES.find((l) => l.id === activeShot?.lensBrandId) ?? CINEMA_LENSES[0],
    [activeShot]
  );

  const optics = useMemo(() => {
    if (!activeShot) return null;
    return computeOptics(
      cameraBody,
      lensSpec,
      activeShot.focalLengthMm,
      activeShot.tStop,
      activeShot.focusDistanceM
    );
  }, [activeShot, cameraBody, lensSpec]);

  return (
    <div className="space-y-5" dir="rtl">
      {/* Compact Video-Village Shot Selector Header */}
      <div className="studio-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-ink font-display">
              نمای مانیتور کارگردان (Video Village)
            </h1>
            <p className="text-xs text-ink-muted">
              پایش زنده پلان، میزانسن اپتیکال، وضعیت Circle Take و اتصال سریع به کوپایلت
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="انتخاب پلان فعال روی مانیتور"
            value={activeShot?.shotId ?? ''}
            onChange={(e) => setSelectedShotId(e.target.value)}
            className="h-9 px-3 rounded-xl studio-input text-xs min-w-[210px]"
          >
            {orderedShots.map((sh) => (
              <option key={sh.shotId} value={sh.shotId}>
                سکانس {toPersianDigits(sh.sceneNumber)} · پلان {sh.shotNumber} — {sh.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenVoiceWaste}
            className="h-9 px-3.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>ثبت صوتی صحنه</span>
          </button>

          <button
            type="button"
            onClick={onOpenCopilot}
            className="h-9 px-3.5 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5 text-accent-text" />
            <span>کوپایلت</span>
          </button>
        </div>
      </div>

      {!activeShot || !optics ? (
        <div className="studio-surface rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-ink-secondary">هنوز پلانی در استوری‌برد پروژه ثبت نشده است.</p>
          <button
            type="button"
            onClick={() => onNavigate('storyboard')}
            className="h-9 px-4 rounded-xl bg-accent text-accent-ink text-xs font-bold cursor-pointer"
          >
            ساخت اولین پلان در استوری‌برد
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* 70% Monitor Stage (8/12) */}
          <div className="xl:col-span-8 space-y-4">
            <div className="studio-surface rounded-2xl overflow-hidden">
              {/* Monitor Top Telemetry Bar */}
              <div className="px-4 py-3 border-b border-line bg-surface-inset flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded-md bg-accent text-accent-ink font-bold tabular-nums-mono">
                    SC {toPersianDigits(activeShot.sceneNumber)} / {activeShot.shotNumber}
                  </span>
                  <span className="font-bold text-ink">{activeShot.title}</span>
                  {activeScene && (
                    <span className="text-ink-muted hidden sm:inline">
                      · {activeScene.intExt} / {activeScene.dayNight}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {circleTake ? (
                    <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Circle Take #{toPersianDigits(circleTake.takeNumber)}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-md bg-surface-elevated border border-line text-ink-muted text-[11px]">
                      {toPersianDigits(activeShotTakes.length)} برداشت ثبت‌شده
                    </span>
                  )}
                </div>
              </div>

              {/* Cinema Frame Preview Stage */}
              <div className="relative aspect-[16/9] bg-[#07090E] overflow-hidden">
                <img
                  src={lockedSet.backdropUrl}
                  alt={lockedSet.name}
                  className="absolute inset-0 w-full h-full object-cover opacity-75"
                  style={{ filter: lensSpec.cssFilter }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/45" />

                {/* Letterbox aspect indicator */}
                <div className="relative z-10 h-full flex items-end justify-around px-8 pb-6">
                  {activeShot.actors.map((act) => (
                    <div
                      key={act.instanceId}
                      className="w-24 sm:w-28 h-48 sm:h-56 transition-transform"
                      style={{ transform: `scale(${act.heightScale})` }}
                    >
                      <StoryboardMannequinSvg
                        actor={act}
                        keyLightColor={lockedSet.keyLightColor}
                        keyLightSide={lockedSet.keyLightSide}
                        selected={false}
                      />
                    </div>
                  ))}
                </div>

                {/* Safe Camera HUD Corner Readout (always dark-backed overlay inside monitor) */}
                <div className="absolute top-3 right-3 left-3 z-20 flex items-center justify-between text-[11px] font-mono text-white/90">
                  <span className="px-2.5 py-1 rounded-lg bg-black/70 border border-white/15">
                    {cameraBody.brand} {cameraBody.model} · {lensSpec.brand}{' '}
                    {toPersianDigits(activeShot.focalLengthMm)}mm T{activeShot.tStop}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-black/70 border border-white/15">
                    {activeShot.shotSize} · {activeShot.aspectRatio} · DoF {optics.dofSpanLabel}
                  </span>
                </div>

                <div className="absolute bottom-3 right-3 left-3 z-20 px-3 py-2 rounded-xl bg-black/75 border border-white/10 text-xs text-white/90 flex flex-wrap items-center justify-between gap-2">
                  <span>{activeShot.dialogue || activeShot.actionNotes}</span>
                  <span className="text-amber-300 font-mono text-[11px]">
                    {activeShot.cameraMovement}
                  </span>
                </div>
              </div>
            </div>

            {/* Synchronized Top-Down Optical Floorplan */}
            <StoryboardFloorPlan
              lockedSet={lockedSet}
              actors={activeShot.actors}
              selectedActorId={null}
              onSelectActor={() => undefined}
              onMoveActor={() => undefined}
              optics={optics}
              focusDistanceM={activeShot.focusDistanceM}
              focalLengthMm={activeShot.focalLengthMm}
              lensLabel={`${lensSpec.brand} ${activeShot.focalLengthMm}mm`}
              canEdit={false}
            />
          </div>

          {/* 30% Tactical Director Rail (4/12) */}
          <div className="xl:col-span-4 space-y-4">
            {/* Director Note & Optics Card */}
            <div className="studio-surface rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink font-display flex items-center gap-2">
                  <Camera className="w-4 h-4 text-accent-text" />
                  مشخصات لنز و یادداشت کارگردان
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('storyboard')}
                  className="text-[11px] text-accent-text hover:underline cursor-pointer"
                >
                  ویرایش در استوری‌برد
                </button>
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">
                {activeShot.directorNotes || activeShot.actionNotes}
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-surface-inset border border-line">
                  <div className="text-[11px] text-ink-muted">زاویه دید افقی</div>
                  <div className="font-bold text-ink tabular-nums-mono">
                    {toPersianDigits(optics.hfovDeg)}°
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-surface-inset border border-line">
                  <div className="text-[11px] text-ink-muted">مدت برآوردی پلان</div>
                  <div className="font-bold text-ink tabular-nums-mono">
                    {toPersianDigits(activeShot.durationSec)} ثانیه
                  </div>
                </div>
              </div>
            </div>

            {/* Next Shot Preview Card */}
            <div className="studio-surface rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-ink font-display flex items-center gap-2">
                <Clapperboard className="w-4 h-4 text-accent-text" />
                پلان بعدی در صف اجرا
              </div>
              {nextShot ? (
                <button
                  type="button"
                  onClick={() => setSelectedShotId(nextShot.shotId)}
                  className="w-full p-3 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-right space-y-1 cursor-pointer transition"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-ink">
                    <span>
                      سکانس {toPersianDigits(nextShot.sceneNumber)} · پلان {nextShot.shotNumber}
                    </span>
                    <span className="text-accent-text tabular-nums-mono">
                      {nextShot.shotSize} · {toPersianDigits(nextShot.focalLengthMm)}mm
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary truncate">{nextShot.title}</p>
                </button>
              ) : (
                <p className="text-xs text-ink-muted">آخرین پلان لیست انتخاب شده است.</p>
              )}
            </div>

            {/* Scene Lookbook & Props/Wardrobe Lock */}
            <div className="studio-surface rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink font-display flex items-center gap-2">
                  <Palette className="w-4 h-4 text-accent-text" />
                  لوک‌بوک و لباس سکانس {toPersianDigits(activeShot.sceneNumber)}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('lookbook')}
                  className="text-[11px] text-accent-text hover:underline cursor-pointer"
                >
                  باز کردن Lookbook
                </button>
              </div>

              {sceneLookbooks.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  مرجع پالت یا قفل لباسی برای این سکانس ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2">
                  {sceneLookbooks.map((asset) => (
                    <div
                      key={asset.assetId}
                      className="p-2.5 rounded-xl bg-surface-inset border border-line space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink">
                        <span className="truncate">{asset.title}</span>
                        {asset.locked && (
                          <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {asset.swatches.map((hex) => (
                          <span
                            key={hex}
                            title={hex}
                            className="w-5 h-5 rounded-md border border-line-strong"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                        <span className="text-[11px] text-ink-muted mr-auto tabular-nums-mono">
                          {toPersianDigits(asset.lightingTempK)}K
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-line flex items-center justify-between text-xs">
                <span className="text-ink-muted">عوامل داخل کادر:</span>
                <span className="text-ink font-medium inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-accent-text" />
                  {activeShot.actors.map((a) => a.name).join('، ') || 'بدون بازیگر'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
