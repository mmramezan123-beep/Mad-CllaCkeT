import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Aperture,
  Box,
  Camera,
  Columns2,
  Compass,
  Copy,
  Download,
  Film,
  Grid3X3,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  Printer,
  Save,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CAMERA_ANGLE_LABELS,
  CAMERA_BODIES,
  CAMERA_MOVEMENTS,
  CINEMA_LENSES,
  computeActorDefocusPx,
  computeOptics,
  FACING_LABELS,
  LOCKED_CAST_PRESETS,
  LOCKED_SETS,
  POSE_LABELS,
  resolveSetForScene,
  SHOT_SIZE_LABELS,
  T_STOP_OPTIONS,
} from '../data/storyboardCatalog';
import { getAuthHeaders } from '../firebase';
import {
  ActorFacing,
  ActorPose,
  AspectRatioPreset,
  CameraAngle,
  LookbookAsset,
  RoleLevel,
  ScheduleScene,
  ShotSize,
  StoryboardActorPlacement,
  StoryboardShot,
  WardrobeSpec,
} from '../types/clacket';
import { formatToman, toPersianDigits } from '../utils/jalali';
import { ErrorBoundary } from './ErrorBoundary';
import { StoryboardFloorPlan } from './StoryboardFloorPlan';
import { StoryboardMannequinSvg } from './StoryboardMannequinSvg';

const PreViz3DStudioView = React.lazy(() =>
  import('./PreViz3DStudioView').then((m) => ({ default: m.PreViz3DStudioView }))
);

interface StoryboardStudioViewProps {
  effectiveRole: RoleLevel;
  scenes: ScheduleScene[];
  shots: StoryboardShot[];
  lookbookAssets?: LookbookAsset[];
  onCreateShot: (
    payload: Omit<StoryboardShot, 'shotId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<string>;
  onUpdateShot: (
    shotId: string,
    patch: Partial<Omit<StoryboardShot, 'shotId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteShot: (shotId: string) => Promise<void>;
  onPrintShotlist?: () => void;
}

type StudioViewMode = 'stage' | 'ab_compare' | 'floorplan' | 'previz_3d';
type InspectorTab = 'optics' | 'cast' | 'decoupage';
type GuideMode = 'none' | 'thirds' | 'golden' | 'crosshair';
type AiRenderStyle = 'cinematic' | 'sketch' | 'concept';

const ASPECT_PADDING: Record<AspectRatioPreset, string> = {
  '2.39:1': 'aspect-[239/100]',
  '1.85:1': 'aspect-[185/100]',
  '16:9': 'aspect-video',
  '4:3': 'aspect-[4/3]',
};

export const StoryboardStudioView: React.FC<StoryboardStudioViewProps> = ({
  effectiveRole,
  scenes,
  shots,
  lookbookAssets = [],
  onCreateShot,
  onUpdateShot,
  onDeleteShot,
  onPrintShotlist,
}) => {
  const canEditFull = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canEditBlocking = effectiveRole === 'L1' || effectiveRole === 'L2' || effectiveRole === 'L3';

  // Selected fixed scene from Clacket Stripboard
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    () => scenes.find((s) => s.sceneId === 'scene_02')?.sceneId ?? scenes[0]?.sceneId ?? 'scene_02'
  );

  // Sync selectedSceneId if scenes load asynchronously
  useEffect(() => {
    if (scenes.length > 0 && !scenes.some((s) => s.sceneId === selectedSceneId)) {
      setSelectedSceneId(scenes.find((s) => s.sceneId === 'scene_02')?.sceneId ?? scenes[0].sceneId);
    }
  }, [scenes, selectedSceneId]);

  const activeScene = useMemo(
    () => scenes.find((s) => s.sceneId === selectedSceneId) ?? scenes[0] ?? null,
    [scenes, selectedSceneId]
  );

  const sceneShots = useMemo(
    () =>
      shots
        .filter((sh) => sh.sceneId === selectedSceneId)
        .sort((a, b) => a.orderIndex - b.orderIndex),
    [shots, selectedSceneId]
  );

  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);
  const [draft, setDraft] = useState<StoryboardShot | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selectedActorId, setSelectedActorId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<StudioViewMode>('stage');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('optics');
  const [guideMode, setGuideMode] = useState<GuideMode>('thirds');

  // Split-Screen Lens A/B Comparator
  const [compareLensId, setCompareLensId] = useState<string>('arri_master_prime');
  const [splitPercent, setSplitPercent] = useState<number>(50);

  // Custom uploaded set photo overrides per setId (local preview without bloating Firestore)
  const [customSetImages, setCustomSetImages] = useState<Record<string, string>>({});

  // AI Frame Render states (in-memory cache keyed by shotId)
  const [aiRenderStyle, setAiRenderStyle] = useState<AiRenderStyle>('cinematic');
  const [aiFrames, setAiFrames] = useState<Record<string, string>>({});
  const [showAiFrame, setShowAiFrame] = useState(false);
  const [aiRendering, setAiRendering] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Animatic playback
  const [playingAnimatic, setPlayingAnimatic] = useState(false);

  // Custom character quick-builder toggle
  const [addingCustomChar, setAddingCustomChar] = useState(false);
  const [customCharName, setCustomCharName] = useState('');
  const [customCoatColor, setCustomCoatColor] = useState('#2D3748');
  const [customAccentColor, setCustomAccentColor] = useState('#D97706');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingActorRef = useRef<string | null>(null);

  // Sync active shot when scene changes or shots load
  useEffect(() => {
    if (sceneShots.length === 0) {
      setSelectedShotId(null);
      setDraft(null);
      setDirty(false);
      return;
    }
    const existing = sceneShots.find((s) => s.shotId === selectedShotId) ?? sceneShots[0];
    if (!draft || draft.shotId !== existing.shotId) {
      setSelectedShotId(existing.shotId);
      setDraft({ ...existing, actors: existing.actors.map((a) => ({ ...a, wardrobe: { ...a.wardrobe } })) });
      setSelectedActorId(existing.actors[0]?.instanceId ?? null);
      setDirty(false);
      setShowAiFrame(false);
      setAiError(null);
    }
  }, [sceneShots, selectedShotId, draft]);

  // Animatic timer loop
  useEffect(() => {
    if (!playingAnimatic || sceneShots.length <= 1) return;
    const currentIdx = sceneShots.findIndex((s) => s.shotId === selectedShotId);
    const currentDurationMs = Math.max(2000, (sceneShots[currentIdx]?.durationSec ?? 5) * 650);
    const timer = window.setTimeout(() => {
      const nextIdx = (currentIdx + 1) % sceneShots.length;
      const nextShot = sceneShots[nextIdx];
      setSelectedShotId(nextShot.shotId);
      setDraft({ ...nextShot, actors: nextShot.actors.map((a) => ({ ...a, wardrobe: { ...a.wardrobe } })) });
      setDirty(false);
    }, currentDurationMs);
    return () => window.clearTimeout(timer);
  }, [playingAnimatic, sceneShots, selectedShotId]);

  const activeCamera = useMemo(
    () => CAMERA_BODIES.find((c) => c.id === draft?.cameraBodyId) ?? CAMERA_BODIES[0],
    [draft?.cameraBodyId]
  );

  const activeLens = useMemo(
    () => CINEMA_LENSES.find((l) => l.id === draft?.lensBrandId) ?? CINEMA_LENSES[0],
    [draft?.lensBrandId]
  );

  const compareLens = useMemo(
    () => CINEMA_LENSES.find((l) => l.id === compareLensId) ?? CINEMA_LENSES[1],
    [compareLensId]
  );

  const activeSet = useMemo(
    () => resolveSetForScene(selectedSceneId, draft?.setId),
    [selectedSceneId, draft?.setId]
  );

  const optics = useMemo(() => {
    if (!draft) {
      return computeOptics(activeCamera, activeLens, 50, 2.3, 4);
    }
    return computeOptics(activeCamera, activeLens, draft.focalLengthMm, draft.tStop, draft.focusDistanceM);
  }, [activeCamera, activeLens, draft]);

  const compareOptics = useMemo(() => {
    if (!draft) return optics;
    return computeOptics(activeCamera, compareLens, draft.focalLengthMm, Math.max(draft.tStop, compareLens.minTStop), draft.focusDistanceM);
  }, [activeCamera, compareLens, draft, optics]);

  const patchDraft = (patch: Partial<StoryboardShot>) => {
    if (!draft) return;
    setDraft({ ...draft, ...patch });
    setDirty(true);
  };

  const selectedActor = useMemo(
    () => draft?.actors.find((a) => a.instanceId === selectedActorId) ?? null,
    [draft, selectedActorId]
  );

  const updateActor = (instanceId: string, patch: Partial<StoryboardActorPlacement>) => {
    if (!draft) return;
    const nextActors = draft.actors.map((a) => (a.instanceId === instanceId ? { ...a, ...patch } : a));
    patchDraft({ actors: nextActors });
  };

  const updateActorWardrobe = (instanceId: string, wardrobePatch: Partial<WardrobeSpec>) => {
    if (!draft) return;
    const nextActors = draft.actors.map((a) =>
      a.instanceId === instanceId ? { ...a, wardrobe: { ...a.wardrobe, ...wardrobePatch } } : a
    );
    patchDraft({ actors: nextActors });
  };

  const handleAddPresetActor = (characterId: string) => {
    if (!draft || !canEditBlocking || draft.actors.length >= 10) return;
    const preset = LOCKED_CAST_PRESETS.find((c) => c.characterId === characterId);
    if (!preset) return;
    const newId = `act_${preset.characterId}_${Date.now()}`;
    const offset = (draft.actors.length * 14) % 48;
    const placement: StoryboardActorPlacement = {
      instanceId: newId,
      characterId: preset.characterId,
      name: preset.name,
      roleLabel: preset.roleLabel,
      xPercent: Math.min(82, 26 + offset),
      distanceM: Math.round((draft.focusDistanceM + (draft.actors.length % 2 === 0 ? 0 : 1.2)) * 10) / 10,
      pose: preset.defaultPose,
      facing: 'front',
      heightScale: preset.heightScale,
      wardrobe: { ...preset.wardrobe },
    };
    patchDraft({ actors: [...draft.actors, placement] });
    setSelectedActorId(newId);
  };

  const handleAddCustomActor = () => {
    if (!draft || !canEditBlocking || !customCharName.trim()) return;
    const newId = `act_custom_${Date.now()}`;
    const placement: StoryboardActorPlacement = {
      instanceId: newId,
      characterId: 'custom',
      name: customCharName.trim().slice(0, 40),
      roleLabel: 'کاراکتر سفارشی صحنه',
      xPercent: 50,
      distanceM: draft.focusDistanceM,
      pose: 'standing',
      facing: 'front',
      heightScale: 1.0,
      wardrobe: {
        coatColor: customCoatColor,
        shirtColor: '#E2E8F0',
        trouserColor: '#1E293B',
        accentColor: customAccentColor,
        skinTone: '#DFB695',
        hairColor: '#1E1B18',
        coatStyle: 'overcoat',
        costumeLabel: 'لباس سفارشی طراحی‌شده در استودیو',
        hasProp: 'none',
      },
    };
    patchDraft({ actors: [...draft.actors, placement] });
    setSelectedActorId(newId);
    setCustomCharName('');
    setAddingCustomChar(false);
  };

  const handleRemoveActor = (instanceId: string) => {
    if (!draft || !canEditBlocking) return;
    const next = draft.actors.filter((a) => a.instanceId !== instanceId);
    patchDraft({ actors: next });
    if (selectedActorId === instanceId) {
      setSelectedActorId(next[0]?.instanceId ?? null);
    }
  };

  const handleSaveShot = async () => {
    if (!draft || !canEditBlocking) return;
    setSaving(true);
    try {
      if (effectiveRole === 'L3') {
        await onUpdateShot(draft.shotId, {
          actors: draft.actors,
          actionNotes: draft.actionNotes,
          directorNotes: draft.directorNotes ?? '',
        });
      } else {
        await onUpdateShot(draft.shotId, {
          sceneId: draft.sceneId,
          sceneNumber: draft.sceneNumber,
          shotNumber: draft.shotNumber,
          orderIndex: draft.orderIndex,
          title: draft.title,
          setId: draft.setId,
          lightingMood: draft.lightingMood,
          shotSize: draft.shotSize,
          cameraAngle: draft.cameraAngle,
          cameraMovement: draft.cameraMovement,
          cameraBodyId: draft.cameraBodyId,
          lensBrandId: draft.lensBrandId,
          focalLengthMm: draft.focalLengthMm,
          tStop: draft.tStop,
          focusDistanceM: draft.focusDistanceM,
          aspectRatio: draft.aspectRatio,
          durationSec: draft.durationSec,
          actors: draft.actors,
          actionNotes: draft.actionNotes,
          dialogue: draft.dialogue,
          directorNotes: draft.directorNotes ?? '',
        });
      }
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNewShot = async (duplicateCurrent: boolean) => {
    if (!canEditFull || !activeScene) return;
    const nextIdx = sceneShots.length;
    const defaultSet = resolveSetForScene(activeScene.sceneId);
    const letter = String.fromCharCode(65 + (nextIdx % 26));
    const base: Omit<StoryboardShot, 'shotId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'> =
      duplicateCurrent && draft
        ? {
            sceneId: activeScene.sceneId,
            sceneNumber: activeScene.sceneNumber,
            shotNumber: `${nextIdx + 1}${letter}`,
            orderIndex: nextIdx,
            title: `${draft.title} (کپی)`,
            setId: draft.setId,
            lightingMood: draft.lightingMood,
            shotSize: draft.shotSize,
            cameraAngle: draft.cameraAngle,
            cameraMovement: draft.cameraMovement,
            cameraBodyId: draft.cameraBodyId,
            lensBrandId: draft.lensBrandId,
            focalLengthMm: draft.focalLengthMm,
            tStop: draft.tStop,
            focusDistanceM: draft.focusDistanceM,
            aspectRatio: draft.aspectRatio,
            durationSec: draft.durationSec,
            actors: draft.actors.map((a, i) => ({ ...a, instanceId: `act_dup_${Date.now()}_${i}` })),
            actionNotes: draft.actionNotes,
            dialogue: draft.dialogue,
            directorNotes: draft.directorNotes ?? '',
          }
        : {
            sceneId: activeScene.sceneId,
            sceneNumber: activeScene.sceneNumber,
            shotNumber: `${nextIdx + 1}A`,
            orderIndex: nextIdx,
            title: `پلان ${toPersianDigits(nextIdx + 1)} — ${activeScene.title.slice(0, 48)}`,
            setId: defaultSet.id,
            lightingMood: defaultSet.defaultLightingMood,
            shotSize: 'MS',
            cameraAngle: 'eye_level',
            cameraMovement: CAMERA_MOVEMENTS[0],
            cameraBodyId: 'arri_alexa_35',
            lensBrandId: 'cooke_anamorphic_sf',
            focalLengthMm: 50,
            tStop: 2.3,
            focusDistanceM: 3.8,
            aspectRatio: '2.39:1',
            durationSec: 5,
            actors: [
              {
                instanceId: `act_init_${Date.now()}`,
                characterId: LOCKED_CAST_PRESETS[0].characterId,
                name: LOCKED_CAST_PRESETS[0].name,
                roleLabel: LOCKED_CAST_PRESETS[0].roleLabel,
                xPercent: 48,
                distanceM: 3.8,
                pose: 'standing',
                facing: 'front',
                heightScale: 1.0,
                wardrobe: { ...LOCKED_CAST_PRESETS[0].wardrobe },
              },
            ],
            actionNotes: 'توضیح حرکت دوربین و میزانسن پلان جدید را وارد کنید.',
            dialogue: '',
            directorNotes: '',
          };

    const createdId = await onCreateShot(base);
    setSelectedShotId(createdId);
    setDirty(false);
  };

  const handleRenderAiFrame = async () => {
    if (!draft) return;
    setAiRendering(true);
    setAiError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/storyboard-render', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sceneTitle: activeScene ? `سکانس ${activeScene.sceneNumber}: ${activeScene.title}` : draft.title,
          setDescription: activeSet.setDescriptionEn,
          colorPalette: activeSet.palette.map((p) => `${p.label} (${p.hex})`),
          lightingMood: draft.lightingMood,
          cameraBody: `${activeCamera.brand} ${activeCamera.model} (${activeCamera.sensorLabel})`,
          lensBrand: `${activeLens.brand} ${activeLens.series}`,
          lensOpticalCharacter: `${activeLens.glassMaterial}; ${activeLens.coating}; ${activeLens.bokehLabel}; ${activeLens.characterSummary}`,
          focalLengthMm: draft.focalLengthMm,
          tStop: draft.tStop,
          focusDistanceM: draft.focusDistanceM,
          aspectRatio: draft.aspectRatio,
          shotSize: draft.shotSize,
          cameraAngle: draft.cameraAngle,
          cameraMovement: draft.cameraMovement,
          actors: draft.actors,
          actionNotes: draft.actionNotes,
          dialogue: draft.dialogue,
          renderStyle: aiRenderStyle,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.imageDataUrl) {
        throw new Error(json.error || 'خطا در تولید تصویر استوری‌برد');
      }
      setAiFrames((prev) => ({ ...prev, [draft.shotId]: json.imageDataUrl }));
      setShowAiFrame(true);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'خطا در اتصال به سرویس تولید تصویر');
    } finally {
      setAiRendering(false);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingActorRef.current || !stageRef.current || !canEditBlocking || !draft) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPercent = Math.max(8, Math.min(92, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    // Vertical position maps to depth (lower in frame = closer to camera, higher = deeper into set)
    const yRatio = Math.max(0.24, Math.min(0.96, (e.clientY - rect.top) / rect.height));
    const distanceM = Math.max(1.2, Math.min(14, Math.round((1.2 + (1 - yRatio) * 14.5) * 10) / 10));
    updateActor(draggingActorRef.current, { xPercent, distanceM });
  };

  const handleUploadCustomSet = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomSetImages((prev) => ({ ...prev, [activeSet.id]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const activeBackdropUrl = customSetImages[activeSet.id] ?? activeSet.backdropUrl;

  /**
   * Renders one optical lens simulation layer (used both in main stage and A/B split-screen comparison).
   */
  const renderOpticalStage = (
    lensSpec: typeof activeLens,
    opt: typeof optics,
    interactive: boolean
  ) => {
    if (!draft) return null;
    const angleMeta = CAMERA_ANGLE_LABELS[draft.cameraAngle];
    const shotHint = SHOT_SIZE_LABELS[draft.shotSize].zoomHint;
    const combinedZoom = Math.min(2.2, opt.viewZoom * (0.65 + shotHint * 0.35));

    // Sort actors back-to-front by distanceM so nearer mannequins cleanly overlap farther ones
    const sortedActors = [...draft.actors].sort((a, b) => b.distanceM - a.distanceM);

    return (
      <div
        className="absolute inset-0 overflow-hidden bg-[#06080D]"
        style={{
          filter: lensSpec.cssFilter,
        }}
      >
        {/* Fixed Locked Set Backdrop scaled by real optical focal length + sensor crop */}
        <img
          src={activeBackdropUrl}
          alt={activeSet.name}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out"
          style={{
            transform: `scale(${combinedZoom}) translateY(${angleMeta.horizonShiftPx}px) rotate(${angleMeta.tiltDeg}deg)`,
            filter: `blur(${opt.bgBlurPx}px)`,
          }}
        />

        {/* Subtle atmospheric depth gradient so mannequins ground naturally into the set */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to top, rgba(6,8,13,0.56) 0%, rgba(6,8,13,0.08) 42%, rgba(6,8,13,0.18) 100%)',
          }}
        />

        {/* Placed Articulated Actor Mannequins with Locked Wardrobe & Real Optical Depth-of-Field Blur */}
        {sortedActors.map((actor) => {
          const isSelected = interactive && actor.instanceId === selectedActorId;
          // Perspective height scales inversely with distanceM and proportionally to lens zoom
          const baseHeightPct = Math.max(
            24,
            Math.min(115, (235 / Math.max(1.3, actor.distanceM)) * actor.heightScale * (0.72 + combinedZoom * 0.28))
          );
          // Ground foot line rises toward horizon as distance increases
          const bottomPct = Math.max(-22, Math.min(44, (actor.distanceM - 2.2) * 3.8 - 2));
          const defocusPx = computeActorDefocusPx(
            actor.distanceM,
            draft.focusDistanceM,
            draft.focalLengthMm,
            Math.max(draft.tStop, lensSpec.minTStop),
            activeCamera.sensorWidthMm
          );

          const inSharpFocus = defocusPx < 0.6;

          return (
            <div
              key={actor.instanceId}
              onPointerDown={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                setSelectedActorId(actor.instanceId);
                if (canEditBlocking) {
                  draggingActorRef.current = actor.instanceId;
                }
              }}
              className={`absolute -translate-x-1/2 select-none ${
                interactive && canEditBlocking ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
              }`}
              style={{
                left: `${actor.xPercent}%`,
                bottom: `${bottomPct}%`,
                height: `${baseHeightPct}%`,
                aspectRatio: '140 / 270',
                filter: defocusPx > 0 ? `blur(${defocusPx}px)` : undefined,
                transition: draggingActorRef.current === actor.instanceId ? 'none' : 'filter 180ms ease-out',
              }}
            >
              <StoryboardMannequinSvg
                actor={actor}
                keyLightColor={activeSet.keyLightColor}
                keyLightSide={activeSet.keyLightSide}
                selected={isSelected}
              />

              {/* Quiet floating telemetry label on selected mannequin only (zero clutter) */}
              {isSelected && (
                <div
                  className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded bg-[#090B10]/90 border border-amber-500/60 text-[10px] text-slate-100 pointer-events-none"
                  style={{ filter: 'none' }}
                >
                  <span>{actor.name}</span>
                  <span className="mx-1 text-slate-500">·</span>
                  <span className="tabular-nums-mono text-amber-400">{toPersianDigits(actor.distanceM.toFixed(1))}m</span>
                  <span className="mx-1 text-slate-500">·</span>
                  <span className={inSharpFocus ? 'text-sky-400' : 'text-slate-400'}>
                    {inSharpFocus ? 'فوکوس شارپ' : `بوکه ${toPersianDigits(defocusPx)}px`}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        {/* Realistic Lens Brand Optical Signature Layer */}
        {/* 1. Halation / Highlight Bloom */}
        {lensSpec.halationOpacity > 0.05 && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-screen"
            style={{
              background: `radial-gradient(circle at ${
                activeSet.keyLightSide === 'left' ? '22% 34%' : activeSet.keyLightSide === 'right' ? '78% 34%' : '50% 24%'
              }, ${lensSpec.halationColor} 0%, transparent 56%)`,
              opacity: lensSpec.halationOpacity,
            }}
          />
        )}

        {/* 2. Authentic Anamorphic Horizontal Optical Streak Flare */}
        {(lensSpec.flareType === 'anamorphic_amber' || lensSpec.flareType === 'anamorphic_cyan') && (
          <div
            className="absolute inset-x-0 pointer-events-none mix-blend-screen"
            style={{
              top: activeSet.keyLightSide === 'top' ? '24%' : '36%',
              height: '3px',
              background: `linear-gradient(90deg, transparent 4%, ${lensSpec.flareColor}55 24%, ${lensSpec.flareColor}CC 50%, ${lensSpec.flareColor}55 76%, transparent 96%)`,
              boxShadow: `0 0 18px 3px ${lensSpec.flareColor}66`,
              opacity: Math.max(0.28, 0.9 - (draft.tStop - 1.3) * 0.07),
            }}
          />
        )}

        {/* 3. Organic Lens Vignette (stronger wide open, cleaner stopped down) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,${Math.min(
              0.78,
              lensSpec.vignetteStrength * (1.15 - (draft.tStop - 1.3) * 0.06)
            ).toFixed(2)}) 100%)`,
          }}
        />

        {/* 4. Subtle Vintage 35mm Optical Grain Texture */}
        {lensSpec.grainOpacity > 0.08 && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-overlay"
            style={{
              opacity: lensSpec.grainOpacity,
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.22) 0.6px, transparent 0.6px)',
              backgroundSize: '3px 3px',
            }}
          />
        )}
      </div>
    );
  };

  return (
    <div className="studio-stack">
      {/* Studio Header & Fixed Scene Selector */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-line">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold text-ink tracking-tight">
            استودیوی استوری‌برد و شبیه‌ساز اپتیک دوربین
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            <span>اتصال مستقیم به سکانس‌های فیکس‌شده پروژه</span>
            <span aria-hidden="true">·</span>
            <span>مانکن‌های بازیگران با تست لباس فیکس</span>
            <span aria-hidden="true">·</span>
            <span>شبیه‌سازی واقعی مارک و جنس لنز سینمایی</span>
          </div>
        </div>

        {/* Fixed Scene Picker + Locked Palette Swatches */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="sb-scene-select" className="text-xs text-ink-secondary whitespace-nowrap">
              سکانس فیکس‌شده:
            </label>
            <select
              id="sb-scene-select"
              value={selectedSceneId}
              onChange={(e) => {
                setPlayingAnimatic(false);
                setSelectedSceneId(e.target.value);
                setSelectedShotId(null);
                setDraft(null);
              }}
              className="h-9 px-3 rounded-xl studio-input text-xs cursor-pointer max-w-[280px]"
            >
              {scenes.map((sc) => (
                <option key={sc.sceneId} value={sc.sceneId}>
                  سکانس {sc.sceneNumber} — {sc.title} ({sc.intExt}/{sc.dayNight})
                </option>
              ))}
            </select>
          </div>

          {/* Locked Scene Color Palette Swatches + Lookbook Reference */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl studio-surface">
            <span className="text-[11px] text-ink-secondary ml-1">پالت فیکس:</span>
            {activeSet.palette.map((sw) => (
              <span
                key={sw.hex}
                title={`${sw.label} (${sw.hex})`}
                className="w-4 h-4 rounded-sm border border-line-strong shrink-0"
                style={{ backgroundColor: sw.hex }}
              />
            ))}
            {(() => {
              const matchingAssets = lookbookAssets.filter(
                (a) => activeScene && a.sceneNumbers.includes(activeScene.sceneNumber)
              );
              const extraSwatches = matchingAssets.flatMap((a) => a.swatches).slice(0, 4);
              if (extraSwatches.length === 0) return null;
              return (
                <>
                  <span className="text-ink-muted mx-1">|</span>
                  <span className="text-[10px] text-accent-text font-semibold">لوک‌بوک:</span>
                  {extraSwatches.map((hex, i) => (
                    <span
                      key={`${hex}_${i}`}
                      title={`لوک‌بوک ${hex}`}
                      className="w-3.5 h-3.5 rounded-full border border-line-strong shrink-0"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Studio Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* View Mode Segmented Control */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl studio-surface">
          {(
            [
              { id: 'stage', label: 'ویزور اپتیکال', icon: Camera },
              { id: 'ab_compare', label: 'مقایسه دو لنز A/B', icon: Columns2 },
              { id: 'floorplan', label: 'کروکی میزانسن', icon: Compass },
              { id: 'previz_3d', label: 'پیش‌نمایش سه‌بعدی 3D', icon: Box },
            ] as const
          ).map((tab) => {
            const active = viewMode === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-accent-ink font-semibold' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sbViewMode"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-accent"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Utility & Primary Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Composition Guides */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              const order: GuideMode[] = ['thirds', 'golden', 'crosshair', 'none'];
              const next = order[(order.indexOf(guideMode) + 1) % order.length];
              setGuideMode(next);
            }}
            className="h-9 px-3 rounded-xl studio-surface hover:bg-surface-hover text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Grid3X3 className="w-3.5 h-3.5 text-accent-text" />
            <span>
              خطوط کادر:{' '}
              {guideMode === 'thirds'
                ? 'یک‌سوم'
                : guideMode === 'golden'
                ? 'نسبت طلایی'
                : guideMode === 'crosshair'
                ? 'مرکز'
                : 'خاموش'}
            </span>
          </motion.button>

          {/* Animatic Playback */}
          {sceneShots.length > 1 && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setPlayingAnimatic((v) => !v)}
              className={`h-9 px-3 rounded-xl border text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                playingAnimatic
                  ? 'bg-accent-soft border-accent-border text-accent-text font-semibold'
                  : 'studio-surface hover:bg-surface-hover text-ink-secondary hover:text-ink'
              }`}
            >
              {playingAnimatic ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playingAnimatic ? 'توقف انیماتیک' : 'پخش انیماتیک'}</span>
            </motion.button>
          )}

          {/* Print Shotlist */}
          {onPrintShotlist && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onPrintShotlist}
              className="h-9 px-3 rounded-xl studio-surface hover:bg-surface-hover text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-accent-text" />
              <span>چاپ شات‌لیست</span>
            </motion.button>
          )}

          {/* Save Changes to Firestore */}
          {canEditBlocking && draft && (
            <motion.button
              type="button"
              whileTap={dirty ? { scale: 0.97 } : undefined}
              disabled={!dirty || saving}
              onClick={handleSaveShot}
              className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                dirty
                  ? 'bg-accent hover:bg-accent-hover text-accent-ink cursor-pointer'
                  : 'studio-inset text-ink-muted cursor-not-allowed'
              }`}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{dirty ? 'ذخیره پلان' : 'ذخیره‌شده'}</span>
            </motion.button>
          )}
        </div>
      </div>

      {/* Empty Scene State */}
      {!draft ? (
        <div className="studio-surface rounded-2xl p-10 text-center space-y-4">
          <Film className="w-10 h-10 text-accent-text mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-ink">
              هنوز پلانی برای سکانس {activeScene?.sceneNumber ?? '—'} ثبت نشده است
            </h2>
            <p className="text-xs text-ink-secondary max-w-md mx-auto">
              با ساخت اولین پلان، صحنه فیکس‌شده این سکانس به‌صورت خودکار بارگذاری می‌شود و می‌توانید مانکن بازیگران و لنز دوربین را تنظیم کنید.
            </p>
          </div>
          {canEditFull && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => handleCreateNewShot(false)}
              className="h-10 px-5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ساخت اولین پلان این سکانس
            </motion.button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Dominant Anchor: Left/Center Optical Viewfinder + Floor Plan + Decoupage Footer (8 cols) */}
          <div className="xl:col-span-8 space-y-4">
            {/* Optical Monitor Container */}
            {viewMode === 'previz_3d' ? (
              <ErrorBoundary>
                <React.Suspense
                  fallback={
                    <div className="studio-surface rounded-2xl p-10 text-center text-xs text-ink-secondary flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-accent-text" />
                      در حال بارگذاری صحنه سه‌بعدی Three.js...
                    </div>
                  }
                >
                  <PreViz3DStudioView
                    shot={draft}
                    canSave={canEditBlocking}
                    onSavePrevizState={async (shotId, previz3dState) => {
                      await onUpdateShot(shotId, { previz3dState });
                      setDraft((prev) =>
                        prev && prev.shotId === shotId ? { ...prev, previz3dState } : prev
                      );
                    }}
                  />
                </React.Suspense>
              </ErrorBoundary>
            ) : viewMode === 'floorplan' ? (
              <StoryboardFloorPlan
                lockedSet={activeSet}
                actors={draft.actors}
                selectedActorId={selectedActorId}
                onSelectActor={setSelectedActorId}
                onMoveActor={(instanceId, xPercent, distanceM) =>
                  updateActor(instanceId, { xPercent, distanceM })
                }
                optics={optics}
                focusDistanceM={draft.focusDistanceM}
                focalLengthMm={draft.focalLengthMm}
                lensLabel={`${activeLens.brand} ${draft.focalLengthMm}mm T${draft.tStop}`}
                canEdit={canEditBlocking}
              />
            ) : (
              <div className="bg-[#0B0E15] border border-white/10 rounded-xl overflow-hidden">
                {/* Cinema Viewfinder Top HUD Strip (Unboxed Monospace Specs) */}
                <div className="px-4 py-2.5 bg-[#07090E] border-b border-white/8 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2 text-slate-300">
                    <span className="font-bold text-amber-400 tabular-nums-mono">
                      SC {draft.sceneNumber} · SHOT {draft.shotNumber}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">/</span>
                    <span className="text-white font-medium">{activeCamera.brand} {activeCamera.model}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-amber-300">
                      {activeLens.brand} {activeLens.series.split('(')[0].trim()}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 tabular-nums-mono text-slate-400">
                    <span>{toPersianDigits(draft.focalLengthMm)}mm</span>
                    <span aria-hidden="true">·</span>
                    <span>T{toPersianDigits(draft.tStop)}</span>
                    <span aria-hidden="true">·</span>
                    <span>فوکوس {toPersianDigits(draft.focusDistanceM.toFixed(1))}m</span>
                    <span aria-hidden="true">·</span>
                    <span>HFOV {toPersianDigits(optics.hfovDeg)}°</span>
                    <span aria-hidden="true">·</span>
                    <span>{draft.aspectRatio}</span>
                  </div>
                </div>

                {/* Split-Screen Lens B Picker Bar (Only in A/B Compare Mode) */}
                {viewMode === 'ab_compare' && (
                  <div className="px-4 py-2 bg-[#11151E] border-b border-white/8 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-amber-400 font-semibold">لنز A (راست):</span>
                      <span className="text-slate-200">{activeLens.brand} {activeLens.series}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sky-400 font-semibold">لنز B (چپ):</span>
                      <select
                        value={compareLensId}
                        onChange={(e) => setCompareLensId(e.target.value)}
                        className="h-8 px-2.5 rounded-md bg-[#090B10] border border-white/12 text-xs text-white focus:border-sky-400 focus:outline-none cursor-pointer"
                      >
                        {CINEMA_LENSES.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.brand} — {l.series}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Aspect-Locked Optical Viewport */}
                <div className="p-3 sm:p-4 bg-[#05070B] flex items-center justify-center">
                  <div
                    ref={stageRef}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={() => {
                      draggingActorRef.current = null;
                    }}
                    onPointerLeave={() => {
                      draggingActorRef.current = null;
                    }}
                    onClick={() => setSelectedActorId(null)}
                    className={`relative w-full ${ASPECT_PADDING[draft.aspectRatio]} max-h-[540px] rounded-lg overflow-hidden border border-white/12 shadow-2xl touch-none`}
                  >
                    {/* Either AI Rendered Frame or Live Optical Mannequin Stage */}
                    {showAiFrame && aiFrames[draft.shotId] && viewMode === 'stage' ? (
                      <img
                        src={aiFrames[draft.shotId]}
                        alt={`فریم استوری‌برد هوش مصنوعی پلان ${draft.shotNumber}`}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : viewMode === 'ab_compare' ? (
                      <>
                        {/* Right side: Lens A */}
                        {renderOpticalStage(activeLens, optics, false)}

                        {/* Left clipped overlay: Lens B */}
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                        >
                          {renderOpticalStage(compareLens, compareOptics, false)}
                        </div>

                        {/* Vertical Draggable Optical Divider */}
                        <div
                          className="absolute inset-y-0 w-0.5 bg-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.8)] pointer-events-none"
                          style={{ left: `${splitPercent}%` }}
                        />
                        <input
                          type="range"
                          aria-label="نوار مقایسه دو لنز"
                          min={10}
                          max={90}
                          value={splitPercent}
                          onChange={(e) => setSplitPercent(Number(e.target.value))}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
                        />

                        {/* Unboxed A/B corner labels */}
                        <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/75 text-[11px] text-sky-300 font-medium pointer-events-none z-10">
                          لنز B: {compareLens.brand} ({compareLens.bokehLabel})
                        </div>
                        <div className="absolute top-3 right-3 px-2.5 py-1 rounded bg-black/75 text-[11px] text-amber-300 font-medium pointer-events-none z-10">
                          لنز A: {activeLens.brand} ({activeLens.bokehLabel})
                        </div>
                      </>
                    ) : (
                      renderOpticalStage(activeLens, optics, true)
                    )}

                    {/* Cinema Composition Guide Overlay */}
                    {guideMode !== 'none' && !showAiFrame && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none opacity-40"
                      >
                        {guideMode === 'thirds' && (
                          <g stroke="#F8FAFC" strokeWidth="0.25" strokeDasharray="1.2 1.2">
                            <line x1="33.33" y1="0" x2="33.33" y2="100" />
                            <line x1="66.66" y1="0" x2="66.66" y2="100" />
                            <line x1="0" y1="33.33" x2="100" y2="33.33" />
                            <line x1="0" y1="66.66" x2="100" y2="66.66" />
                          </g>
                        )}
                        {guideMode === 'golden' && (
                          <g stroke="#F59E0B" strokeWidth="0.28">
                            <line x1="38.2" y1="0" x2="38.2" y2="100" />
                            <line x1="61.8" y1="0" x2="61.8" y2="100" />
                            <line x1="0" y1="38.2" x2="100" y2="38.2" />
                            <line x1="0" y1="61.8" x2="100" y2="61.8" />
                          </g>
                        )}
                        {guideMode === 'crosshair' && (
                          <g stroke="#F8FAFC" strokeWidth="0.25">
                            <line x1="46" y1="50" x2="54" y2="50" />
                            <line x1="50" y1="45" x2="50" y2="55" />
                            <rect x="5" y="5" width="90" height="90" fill="none" strokeDasharray="2 2" />
                          </g>
                        )}
                      </svg>
                    )}

                    {/* Live Dialogue Subtitle Bar during Animatic or if Dialogue present */}
                    {draft.dialogue.trim() && (
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pt-7 pb-3 pointer-events-none">
                        <p className="text-center text-xs sm:text-sm text-white font-medium drop-shadow">
                          {draft.dialogue}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Monitor Bottom Action Strip: AI Render + Frame Toggle + Optical Rack Focus Quick Bar */}
                <div className="px-4 py-3 bg-[#0D1018] border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
                  {/* AI Storyboard Render Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="سبک رندر هوش مصنوعی"
                      value={aiRenderStyle}
                      onChange={(e) => setAiRenderStyle(e.target.value as AiRenderStyle)}
                      className="h-8 px-2.5 rounded-lg bg-[#151A25] border border-white/10 text-xs text-slate-200 focus:border-amber-500 focus:outline-none cursor-pointer"
                    >
                      <option value="cinematic">فریم رئال سینمایی</option>
                      <option value="sketch">اسکچ مدادی استوری‌برد</option>
                      <option value="concept">کانسپت نور و رنگ</option>
                    </select>

                    <button
                      type="button"
                      disabled={aiRendering}
                      onClick={handleRenderAiFrame}
                      className="h-8 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {aiRendering ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{aiRendering ? 'در حال رندر فریم...' : 'تولید فریم واقعی با AI'}</span>
                    </button>

                    {aiFrames[draft.shotId] && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setViewMode('stage');
                            setShowAiFrame((v) => !v);
                          }}
                          className="h-8 px-3 rounded-lg bg-[#171C28] hover:bg-[#1F2738] border border-white/10 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          {showAiFrame ? 'بازگشت به مانکن تعاملی' : 'مشاهده فریم AI'}
                        </button>
                        <a
                          href={aiFrames[draft.shotId]}
                          download={`clacket_sc${draft.sceneNumber}_shot${draft.shotNumber}.png`}
                          className="h-8 px-2.5 rounded-lg bg-[#171C28] hover:bg-[#1F2738] border border-white/10 text-xs text-slate-300 inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          PNG
                        </a>
                      </>
                    )}
                  </div>

                  {/* Quick Rack-Focus Slider right beneath the viewfinder */}
                  <div className="flex items-center gap-2.5 text-xs">
                    <span className="text-sky-400 whitespace-nowrap">فوکوس (Rack Focus):</span>
                    <input
                      type="range"
                      min={1.2}
                      max={14}
                      step={0.1}
                      disabled={!canEditFull}
                      value={draft.focusDistanceM}
                      onChange={(e) => patchDraft({ focusDistanceM: Number(e.target.value) })}
                      className="w-28 sm:w-36 accent-sky-400 cursor-pointer"
                    />
                    <span className="tabular-nums-mono text-slate-200 w-12 text-left">
                      {toPersianDigits(draft.focusDistanceM.toFixed(1))}m
                    </span>
                  </div>
                </div>

                {aiError && (
                  <div className="px-4 py-2 bg-red-950/50 border-t border-red-500/30 text-xs text-red-300">
                    {aiError}
                  </div>
                )}
              </div>
            )}

            {/* Quick Synchronized Shot Decoupage Summary Bar */}
            <div className="studio-surface rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1">
                <div className="text-ink-muted">شرح اکشن و میزانسن پلان</div>
                <p className="text-ink leading-relaxed">{draft.actionNotes || '—'}</p>
              </div>
              <div className="space-y-1">
                <div className="text-ink-muted">مشخصات اپتیکال و شیشه لنز</div>
                <p className="text-accent-text font-semibold">
                  {activeLens.brand} · {activeLens.series}
                </p>
                <p className="text-ink-secondary leading-relaxed">{activeLens.characterSummary}</p>
              </div>
              <div className="space-y-1">
                <div className="text-ink-muted">یادداشت فنی کارگردان / DoP</div>
                <p className="text-ink leading-relaxed">
                  {draft.directorNotes || activeSet.wardrobeHarmonyNote}
                </p>
              </div>
            </div>
          </div>

          {/* Side Studio Inspector (4 cols, cleanly organized into 3 focused tabs) */}
          <div className="xl:col-span-4 studio-surface rounded-2xl overflow-hidden">
            {/* 3-Tab Switcher */}
            <div className="grid grid-cols-3 border-b border-line bg-surface-elevated">
              {(
                [
                  { id: 'optics', label: 'دوربین و لنز', icon: Aperture },
                  { id: 'cast', label: 'بازیگر و لباس', icon: Users },
                  { id: 'decoupage', label: 'دکوپاژ و صحنه', icon: Layers },
                ] as const
              ).map((tab) => {
                const active = inspectorTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInspectorTab(tab.id)}
                    className={`relative py-3 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active ? 'text-accent-text bg-surface font-semibold' : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {active && (
                      <motion.span
                        layoutId="sbInspectorTab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute bottom-0 inset-x-2 h-0.5 bg-accent rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="p-4 space-y-4 max-h-[650px] overflow-y-auto">
              {/* TAB 1: CAMERA BODY & REAL LENS GLASS SIMULATOR */}
              {inspectorTab === 'optics' && (
                <div className="space-y-4">
                  {/* Camera Body & Sensor Selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink block">بدنه دوربین و سنسور</label>
                    <select
                      disabled={!canEditFull}
                      value={draft.cameraBodyId}
                      onChange={(e) => patchDraft({ cameraBodyId: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl studio-input text-xs cursor-pointer"
                    >
                      {CAMERA_BODIES.map((cam) => (
                        <option key={cam.id} value={cam.id}>
                          {cam.brand} {cam.model} — {cam.sensorLabel}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-ink-secondary leading-relaxed">
                      {activeCamera.colorScienceNote} · اجاره روزانه:{' '}
                      {formatToman(activeCamera.dailyRentToman)}
                    </p>
                  </div>

                  {/* Lens Brand & Glass Family Cards */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">انتخاب مارک و جنس شیشه لنز</span>
                      <span className="text-[11px] text-accent-text font-semibold tabular-nums-mono">
                        {formatToman(activeLens.dailyRentToman)}/روز
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {CINEMA_LENSES.map((lens) => {
                        const isSelected = lens.id === draft.lensBrandId;
                        return (
                          <motion.button
                            key={lens.id}
                            type="button"
                            whileTap={{ scale: 0.985 }}
                            disabled={!canEditFull}
                            onClick={() => {
                              const nearestFocal = lens.focalLengthsMm.reduce((prev, curr) =>
                                Math.abs(curr - draft.focalLengthMm) <
                                Math.abs(prev - draft.focalLengthMm)
                                  ? curr
                                  : prev
                              );
                              patchDraft({
                                lensBrandId: lens.id,
                                focalLengthMm: nearestFocal,
                                tStop: Math.max(draft.tStop, lens.minTStop),
                                aspectRatio: lens.recommendedAspect,
                              });
                            }}
                            className={`w-full text-right p-2.5 rounded-xl border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-accent-soft border-accent-border'
                                : 'bg-surface-inset border-line hover:border-line-strong'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-semibold ${
                                  isSelected ? 'text-accent-text' : 'text-ink'
                                }`}
                              >
                                {lens.brand} · {lens.series}
                              </span>
                              <span className="text-[10px] tabular-nums-mono text-ink-muted shrink-0">
                                T{toPersianDigits(lens.minTStop)}
                              </span>
                            </div>
                            <div className="text-[11px] text-ink-secondary mt-1">
                              {lens.glassMaterial}
                            </div>
                            <div className="text-[10px] text-ink-muted mt-0.5">
                              {lens.bokehLabel} · پوشش {lens.coating}
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Focal Length Prime Selector */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">
                        فاصله کانونی (پرایم‌های موجود این ست)
                      </span>
                      <span className="tabular-nums-mono text-accent-text font-medium">
                        معادل ۳۵mm: {toPersianDigits(optics.equiv35mm)}mm
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeLens.focalLengthsMm.map((mm) => (
                        <button
                          key={mm}
                          type="button"
                          disabled={!canEditFull}
                          onClick={() => patchDraft({ focalLengthMm: mm })}
                          className={`px-2.5 py-1.5 rounded-lg text-xs tabular-nums-mono transition-colors cursor-pointer ${
                            draft.focalLengthMm === mm
                              ? 'bg-accent text-accent-ink font-bold'
                              : 'studio-inset text-ink-secondary hover:border-line-strong hover:text-ink'
                          }`}
                        >
                          {toPersianDigits(mm)}mm
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* T-Stop Aperture & Aspect Ratio */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-ink block">
                        دیافراگم (T-Stop)
                      </label>
                      <select
                        disabled={!canEditFull}
                        value={draft.tStop}
                        onChange={(e) => patchDraft({ tStop: Number(e.target.value) })}
                        className="w-full h-9 px-2.5 rounded-xl studio-input text-xs tabular-nums-mono cursor-pointer"
                      >
                        {T_STOP_OPTIONS.filter((t) => t >= activeLens.minTStop - 0.01).map((t) => (
                          <option key={t} value={t}>
                            T{t.toFixed(1)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-ink block">
                        نسبت تصویر (Aspect)
                      </label>
                      <select
                        disabled={!canEditFull}
                        value={draft.aspectRatio}
                        onChange={(e) =>
                          patchDraft({ aspectRatio: e.target.value as AspectRatioPreset })
                        }
                        className="w-full h-9 px-2.5 rounded-xl studio-input text-xs tabular-nums-mono cursor-pointer"
                      >
                        <option value="2.39:1">2.39:1 (Anamorphic Scope)</option>
                        <option value="1.85:1">1.85:1 (Cinema Flat)</option>
                        <option value="16:9">16:9 (Digital HD/4K)</option>
                        <option value="4:3">4:3 (Academy)</option>
                      </select>
                    </div>
                  </div>

                  {/* Live Optical Physics Readout */}
                  <div className="p-3 rounded-xl studio-inset grid grid-cols-2 gap-2.5 text-[11px]">
                    <div>
                      <span className="text-ink-muted block">زاویه دید افقی / عمودی</span>
                      <span className="text-ink tabular-nums-mono font-semibold">
                        {toPersianDigits(optics.hfovDeg)}° × {toPersianDigits(optics.vfovDeg)}°
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-muted block">باند فوکوس شارپ (DoF)</span>
                      <span className="text-sky-600 dark:text-sky-400 tabular-nums-mono font-semibold">
                        {optics.dofSpanLabel}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-muted block">فاصله هایپرفوکال</span>
                      <span className="text-ink-secondary tabular-nums-mono">
                        {toPersianDigits(optics.hyperfocalM)} متر
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-muted block">تأثیر روی رنگ پوست</span>
                      <span
                        className="text-accent-text truncate block font-medium"
                        title={activeLens.skinToneNote}
                      >
                        {activeLens.skinToneNote.split('—')[0]}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: LOCKED WARDROBE ACTORS & MANNEQUIN POSING */}
              {inspectorTab === 'cast' && (
                <div className="space-y-4">
                  {/* Add Locked Cast Members to Stage */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-ink">
                        افزودن بازیگر با لباس فیکس‌شده
                      </span>
                      {canEditBlocking && (
                        <button
                          type="button"
                          onClick={() => setAddingCustomChar((v) => !v)}
                          className="text-[11px] text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer font-medium"
                        >
                          <UserPlus className="w-3 h-3" />
                          کاراکتر جدید
                        </button>
                      )}
                    </div>

                    {addingCustomChar && canEditBlocking && (
                      <div className="p-3 rounded-xl studio-inset border-accent-border space-y-2.5">
                        <input
                          type="text"
                          value={customCharName}
                          onChange={(e) => setCustomCharName(e.target.value)}
                          placeholder="نام کاراکتر یا هنرور..."
                          className="w-full h-8 px-2.5 rounded-lg studio-input text-xs"
                        />
                        <div className="flex items-center gap-3 text-[11px] text-ink-secondary">
                          <label className="flex items-center gap-1.5">
                            لباس بیرونی
                            <input
                              type="color"
                              value={customCoatColor}
                              onChange={(e) => setCustomCoatColor(e.target.value)}
                              className="w-6 h-6 rounded cursor-pointer bg-transparent"
                            />
                          </label>
                          <label className="flex items-center gap-1.5">
                            شال/اکسنت
                            <input
                              type="color"
                              value={customAccentColor}
                              onChange={(e) => setCustomAccentColor(e.target.value)}
                              className="w-6 h-6 rounded cursor-pointer bg-transparent"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={handleAddCustomActor}
                            className="mr-auto px-3 py-1 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink font-semibold cursor-pointer"
                          >
                            افزودن
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-1.5">
                      {LOCKED_CAST_PRESETS.map((char) => (
                        <button
                          key={char.characterId}
                          type="button"
                          disabled={!canEditBlocking}
                          onClick={() => handleAddPresetActor(char.characterId)}
                          className="w-full p-2.5 rounded-xl studio-inset hover:bg-surface-hover hover:border-line-strong flex items-center justify-between gap-2 text-right cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex items-center -space-x-1 shrink-0">
                              <span
                                className="w-4 h-4 rounded-full border border-line-strong"
                                style={{ backgroundColor: char.wardrobe.coatColor }}
                              />
                              <span
                                className="w-4 h-4 rounded-full border border-line-strong"
                                style={{ backgroundColor: char.wardrobe.accentColor }}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-ink truncate">
                                {char.name}
                              </div>
                              <div className="text-[10px] text-ink-muted truncate">
                                {char.wardrobe.costumeLabel}
                              </div>
                            </div>
                          </div>
                          <Plus className="w-3.5 h-3.5 text-accent-text shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Placed Actors on Current Shot */}
                  <div className="pt-3 border-t border-line space-y-2">
                    <div className="text-xs font-semibold text-ink">
                      مانکن‌های حاضر در این پلان ({toPersianDigits(draft.actors.length)})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.actors.map((act) => (
                        <button
                          key={act.instanceId}
                          type="button"
                          onClick={() => setSelectedActorId(act.instanceId)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            act.instanceId === selectedActorId
                              ? 'bg-accent text-accent-ink font-semibold'
                              : 'studio-inset text-ink-secondary hover:text-ink'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/40"
                            style={{ backgroundColor: act.wardrobe.coatColor }}
                          />
                          <span>{act.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Selected Actor Controls: Pose, Facing, Distance, Locked Wardrobe Fine-Tuning */}
                  {selectedActor && (
                    <div className="p-3 rounded-xl studio-inset space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-accent-text">
                            {selectedActor.name}
                          </div>
                          <div className="text-[10px] text-ink-muted">
                            {selectedActor.wardrobe.costumeLabel}
                          </div>
                        </div>
                        {canEditBlocking && (
                          <button
                            type="button"
                            onClick={() => handleRemoveActor(selectedActor.instanceId)}
                            title="حذف از صحنه"
                            className="p-1.5 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-surface-hover cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] text-ink-secondary block">
                            حالت بدن (Pose)
                          </label>
                          <select
                            disabled={!canEditBlocking}
                            value={selectedActor.pose}
                            onChange={(e) =>
                              updateActor(selectedActor.instanceId, {
                                pose: e.target.value as ActorPose,
                              })
                            }
                            className="w-full h-8 px-2 rounded-lg studio-input text-xs cursor-pointer"
                          >
                            {(Object.keys(POSE_LABELS) as ActorPose[]).map((p) => (
                              <option key={p} value={p}>
                                {POSE_LABELS[p]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] text-ink-secondary block">
                            جهت نگاه (Eye-Line)
                          </label>
                          <select
                            disabled={!canEditBlocking}
                            value={selectedActor.facing}
                            onChange={(e) =>
                              updateActor(selectedActor.instanceId, {
                                facing: e.target.value as ActorFacing,
                              })
                            }
                            className="w-full h-8 px-2 rounded-lg studio-input text-xs cursor-pointer"
                          >
                            {(Object.keys(FACING_LABELS) as ActorFacing[]).map((f) => (
                              <option key={f} value={f}>
                                {FACING_LABELS[f]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Distance from camera & X Position sliders */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-ink-secondary">فاصله از لنز دوربین (عمق)</span>
                          <span className="tabular-nums-mono text-sky-600 dark:text-sky-400 font-semibold">
                            {toPersianDigits(selectedActor.distanceM.toFixed(1))} متر
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1.2}
                          max={14}
                          step={0.1}
                          disabled={!canEditBlocking}
                          value={selectedActor.distanceM}
                          onChange={(e) =>
                            updateActor(selectedActor.instanceId, {
                              distanceM: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-500 cursor-pointer"
                        />

                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-ink-secondary">موقعیت افقی در کادر</span>
                          <span className="tabular-nums-mono text-ink">
                            {toPersianDigits(selectedActor.xPercent)}٪
                          </span>
                        </div>
                        <input
                          type="range"
                          min={8}
                          max={92}
                          step={1}
                          disabled={!canEditBlocking}
                          value={selectedActor.xPercent}
                          onChange={(e) =>
                            updateActor(selectedActor.instanceId, {
                              xPercent: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>

                      {/* Wardrobe Color & Style Override */}
                      <div className="pt-2 border-t border-line space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink">
                          <Shirt className="w-3.5 h-3.5 text-accent-text" />
                          <span>تنظیم رنگ لباس و اکسسوار فیکس‌شده</span>
                        </div>
                        <div className="grid grid-cols-4 gap-2 text-[10px] text-ink-secondary">
                          <label className="flex flex-col items-center gap-1">
                            <input
                              type="color"
                              disabled={!canEditBlocking}
                              value={selectedActor.wardrobe.coatColor}
                              onChange={(e) =>
                                updateActorWardrobe(selectedActor.instanceId, {
                                  coatColor: e.target.value,
                                })
                              }
                              className="w-7 h-7 rounded cursor-pointer bg-transparent"
                            />
                            پالتو/کت
                          </label>
                          <label className="flex flex-col items-center gap-1">
                            <input
                              type="color"
                              disabled={!canEditBlocking}
                              value={selectedActor.wardrobe.shirtColor}
                              onChange={(e) =>
                                updateActorWardrobe(selectedActor.instanceId, {
                                  shirtColor: e.target.value,
                                })
                              }
                              className="w-7 h-7 rounded cursor-pointer bg-transparent"
                            />
                            پیراهن
                          </label>
                          <label className="flex flex-col items-center gap-1">
                            <input
                              type="color"
                              disabled={!canEditBlocking}
                              value={selectedActor.wardrobe.accentColor}
                              onChange={(e) =>
                                updateActorWardrobe(selectedActor.instanceId, {
                                  accentColor: e.target.value,
                                })
                              }
                              className="w-7 h-7 rounded cursor-pointer bg-transparent"
                            />
                            شال/اکسنت
                          </label>
                          <label className="flex flex-col items-center gap-1">
                            <input
                              type="color"
                              disabled={!canEditBlocking}
                              value={selectedActor.wardrobe.trouserColor}
                              onChange={(e) =>
                                updateActorWardrobe(selectedActor.instanceId, {
                                  trouserColor: e.target.value,
                                })
                              }
                              className="w-7 h-7 rounded cursor-pointer bg-transparent"
                            />
                            شلوار
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <select
                            disabled={!canEditBlocking}
                            value={selectedActor.wardrobe.coatStyle}
                            onChange={(e) =>
                              updateActorWardrobe(selectedActor.instanceId, {
                                coatStyle: e.target.value as WardrobeSpec['coatStyle'],
                              })
                            }
                            className="h-8 px-2 rounded-lg studio-input text-[11px] cursor-pointer"
                          >
                            <option value="overcoat">پالتو بلند</option>
                            <option value="trench">بارانی ترنچ</option>
                            <option value="blazer">کت رسمی</option>
                            <option value="jacket">کاپشن</option>
                            <option value="cardigan">ژاکت / مانتو</option>
                          </select>
                          <select
                            disabled={!canEditBlocking}
                            value={selectedActor.wardrobe.hasProp ?? 'none'}
                            onChange={(e) =>
                              updateActorWardrobe(selectedActor.instanceId, {
                                hasProp: e.target.value as WardrobeSpec['hasProp'],
                              })
                            }
                            className="h-8 px-2 rounded-lg studio-input text-[11px] cursor-pointer"
                          >
                            <option value="none">بدون اکسسوار دست</option>
                            <option value="briefcase">کیف نقشه چرم</option>
                            <option value="folder">پرونده / سند</option>
                            <option value="umbrella">چتر بارانی</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: DECOUPAGE, SET & DIALOGUE */}
              {inspectorTab === 'decoupage' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-ink-secondary block">کد پلان</label>
                      <input
                        type="text"
                        disabled={!canEditFull}
                        value={draft.shotNumber}
                        onChange={(e) => patchDraft({ shotNumber: e.target.value })}
                        className="w-full h-8 px-2.5 rounded-lg studio-input text-xs tabular-nums-mono"
                      />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <label className="text-[11px] text-ink-secondary block">
                        اندازه نما (Shot Size)
                      </label>
                      <select
                        disabled={!canEditFull}
                        value={draft.shotSize}
                        onChange={(e) => patchDraft({ shotSize: e.target.value as ShotSize })}
                        className="w-full h-8 px-2 rounded-lg studio-input text-xs cursor-pointer"
                      >
                        {(Object.keys(SHOT_SIZE_LABELS) as ShotSize[]).map((sz) => (
                          <option key={sz} value={sz}>
                            {sz} — {SHOT_SIZE_LABELS[sz].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-ink-secondary block">عنوان پلان</label>
                    <input
                      type="text"
                      disabled={!canEditFull}
                      value={draft.title}
                      onChange={(e) => patchDraft({ title: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg studio-input text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-ink-secondary block">زاویه دوربین</label>
                      <select
                        disabled={!canEditFull}
                        value={draft.cameraAngle}
                        onChange={(e) => patchDraft({ cameraAngle: e.target.value as CameraAngle })}
                        className="w-full h-8 px-2 rounded-lg studio-input text-xs cursor-pointer"
                      >
                        {(Object.keys(CAMERA_ANGLE_LABELS) as CameraAngle[]).map((ang) => (
                          <option key={ang} value={ang}>
                            {CAMERA_ANGLE_LABELS[ang].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-ink-secondary block">مدت پلان (ثانیه)</label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        disabled={!canEditFull}
                        value={draft.durationSec}
                        onChange={(e) =>
                          patchDraft({ durationSec: Math.max(1, Number(e.target.value)) })
                        }
                        className="w-full h-8 px-2.5 rounded-lg studio-input text-xs tabular-nums-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-ink-secondary block">حرکت دوربین</label>
                    <select
                      disabled={!canEditFull}
                      value={draft.cameraMovement}
                      onChange={(e) => patchDraft({ cameraMovement: e.target.value })}
                      className="w-full h-8 px-2 rounded-lg studio-input text-xs cursor-pointer"
                    >
                      {CAMERA_MOVEMENTS.map((mv) => (
                        <option key={mv} value={mv}>
                          {mv}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] text-ink-secondary">
                        صحنه طراحی‌شده فیکس (پس‌زمینه)
                      </label>
                      <label className="text-[11px] text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer font-medium">
                        <Upload className="w-3 h-3" />
                        آپلود عکس لوکیشن
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadCustomSet}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <select
                      disabled={!canEditFull}
                      value={draft.setId}
                      onChange={(e) => {
                        const chosen = LOCKED_SETS.find((s) => s.id === e.target.value);
                        patchDraft({
                          setId: e.target.value,
                          lightingMood: chosen?.defaultLightingMood ?? draft.lightingMood,
                        });
                      }}
                      className="w-full h-8 px-2 rounded-lg studio-input text-xs cursor-pointer"
                    >
                      {LOCKED_SETS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-ink-secondary block">
                      شرح اکشن و میزانسن
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canEditBlocking}
                      value={draft.actionNotes}
                      onChange={(e) => patchDraft({ actionNotes: e.target.value })}
                      className="w-full p-2.5 rounded-lg studio-input text-xs leading-relaxed"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-ink-secondary block">دیالوگ این پلان</label>
                    <textarea
                      rows={2}
                      disabled={!canEditFull}
                      value={draft.dialogue}
                      onChange={(e) => patchDraft({ dialogue: e.target.value })}
                      placeholder="دیالوگ یا صدای محیط پلان..."
                      className="w-full p-2.5 rounded-lg studio-input text-xs leading-relaxed"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-ink-secondary block">
                      یادداشت کارگردان و مدیر فیلم‌برداری
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canEditBlocking}
                      value={draft.directorNotes ?? ''}
                      onChange={(e) => patchDraft({ directorNotes: e.target.value })}
                      className="w-full p-2.5 rounded-lg studio-input text-xs leading-relaxed"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Filmstrip Timeline (Shot-by-Shot Decoupage Strip) */}
      <div className="studio-surface rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-display font-bold text-ink">
              نوار پلان‌های دکوپاژ سکانس {activeScene?.sceneNumber ?? '—'}
            </span>
            <span className="text-ink-muted" aria-hidden="true">
              ·
            </span>
            <span className="text-ink-secondary tabular-nums-mono">
              {toPersianDigits(sceneShots.length)} پلان · مجموع زمان{' '}
              {toPersianDigits(sceneShots.reduce((acc, s) => acc + s.durationSec, 0))} ثانیه
            </span>
          </div>

          {canEditFull && (
            <div className="flex items-center gap-2">
              {draft && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleCreateNewShot(true)}
                  className="h-8 px-3 rounded-xl studio-inset hover:bg-surface-hover text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  کپی از پلان فعلی
                </motion.button>
              )}
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => handleCreateNewShot(false)}
                className="h-8 px-3 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                پلان جدید
              </motion.button>
            </div>
          )}
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1">
          {sceneShots.map((sh) => {
            const isSelected = sh.shotId === draft?.shotId;
            const thumbSet = resolveSetForScene(sh.sceneId, sh.setId);
            const thumbLens =
              CINEMA_LENSES.find((l) => l.id === sh.lensBrandId) ?? CINEMA_LENSES[0];
            const thumbImg =
              aiFrames[sh.shotId] ?? customSetImages[thumbSet.id] ?? thumbSet.backdropUrl;

            return (
              <motion.div
                key={sh.shotId}
                whileTap={{ scale: 0.985 }}
                onClick={() => {
                  setPlayingAnimatic(false);
                  setSelectedShotId(sh.shotId);
                  setDraft({
                    ...sh,
                    actors: sh.actors.map((a) => ({ ...a, wardrobe: { ...a.wardrobe } })),
                  });
                  setSelectedActorId(sh.actors[0]?.instanceId ?? null);
                  setDirty(false);
                  setShowAiFrame(false);
                }}
                className={`w-56 shrink-0 rounded-xl overflow-hidden border transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-accent-border bg-accent-soft'
                    : 'border-line bg-surface-inset hover:border-line-strong'
                }`}
              >
                <div className="relative aspect-video bg-black overflow-hidden">
                  <img
                    src={thumbImg}
                    alt={sh.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-85"
                    style={{ filter: thumbLens.cssFilter }}
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2.5 py-1.5 flex items-center justify-between text-[10px]">
                    <span className="font-bold text-amber-400 tabular-nums-mono">
                      پلان {sh.shotNumber} · {sh.shotSize}
                    </span>
                    <span className="text-slate-200 tabular-nums-mono">
                      {toPersianDigits(sh.durationSec)}s
                    </span>
                  </div>
                </div>
                <div className="p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-ink truncate">{sh.title}</span>
                    {canEditFull && sceneShots.length > 1 && (
                      <button
                        type="button"
                        title="حذف پلان"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteShot(sh.shotId);
                        }}
                        className="p-1 text-ink-muted hover:text-rose-500 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="text-[10px] text-ink-muted truncate tabular-nums-mono">
                    {thumbLens.brand} {toPersianDigits(sh.focalLengthMm)}mm T
                    {toPersianDigits(sh.tStop)} · {toPersianDigits(sh.actors.length)} بازیگر
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
