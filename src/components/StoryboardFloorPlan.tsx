import React, { useRef } from 'react';
import { LockedSetPreset, OpticalComputation } from '../data/storyboardCatalog';
import { StoryboardActorPlacement } from '../types/clacket';
import { toPersianDigits } from '../utils/jalali';

interface StoryboardFloorPlanProps {
  lockedSet: LockedSetPreset;
  actors: StoryboardActorPlacement[];
  selectedActorId: string | null;
  onSelectActor: (instanceId: string) => void;
  onMoveActor: (instanceId: string, xPercent: number, distanceM: number) => void;
  optics: OpticalComputation;
  focusDistanceM: number;
  focalLengthMm: number;
  lensLabel: string;
  canEdit: boolean;
}

/**
 * Synchronized Top-Down Architectural Floor Plan / Mise-en-scène Sketch.
 * Outer studio chrome adapts to theme tokens while the optical SVG floorplan canvas
 * stays dark-calibrated like a cinema monitor for high-contrast lens FOV & DoF arcs.
 */
export const StoryboardFloorPlan: React.FC<StoryboardFloorPlanProps> = ({
  lockedSet,
  actors,
  selectedActorId,
  onSelectActor,
  onMoveActor,
  optics,
  focusDistanceM,
  focalLengthMm,
  lensLabel,
  canEdit,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingIdRef = useRef<string | null>(null);

  const W = 520;
  const H = 340;
  const camX = W / 2;
  const camY = H - 34;
  const maxDepthM = Math.max(12, Math.min(20, lockedSet.roomDepthM));

  // Map actor (xPercent, distanceM) <-> SVG (x, y)
  const distToY = (distM: number) => {
    const ratio = Math.max(0.06, Math.min(0.96, distM / maxDepthM));
    return camY - ratio * (H - 64);
  };

  const xPctToX = (xPct: number) => 42 + (xPct / 100) * (W - 84);

  const pointerToStage = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * W;
    const sy = ((clientY - rect.top) / rect.height) * H;
    const xPercent = Math.max(8, Math.min(92, Math.round(((sx - 42) / (W - 84)) * 100)));
    const depthRatio = Math.max(0.08, Math.min(0.95, (camY - sy) / (H - 64)));
    const distanceM = Math.max(1.2, Math.min(16, Math.round(depthRatio * maxDepthM * 10) / 10));
    return { xPercent, distanceM };
  };

  // Real Lens FOV cone geometry
  const halfFovRad = ((Math.min(115, Math.max(8, optics.hfovDeg)) / 2) * Math.PI) / 180;
  const coneLength = H - 56;
  const coneHalfW = Math.tan(halfFovRad) * coneLength;
  const leftConeX = camX - coneHalfW;
  const rightConeX = camX + coneHalfW;
  const topConeY = camY - coneLength;

  // Focus plane & DoF band radii
  const pxPerMeter = (H - 64) / maxDepthM;
  const focusR = focusDistanceM * pxPerMeter;
  const nearR = Math.max(10, optics.nearDofM * pxPerMeter);
  const farR = Math.min(coneLength, optics.farDofM * pxPerMeter);

  const arcPath = (radius: number) => {
    const r = Math.max(12, Math.min(coneLength, radius));
    const dx = Math.sin(halfFovRad) * r;
    const dy = Math.cos(halfFovRad) * r;
    return `M ${camX - dx} ${camY - dy} A ${r} ${r} 0 0 1 ${camX + dx} ${camY - dy}`;
  };

  // 180-degree Axis of Action between first two actors
  const axisActors = actors.length >= 2 ? [actors[0], actors[1]] : null;

  return (
    <div className="studio-surface rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-ink font-semibold">
          <span className="font-display">کروکی میزانسن و مخروط دید لنز</span>
          <span className="text-ink-muted" aria-hidden="true">
            ·
          </span>
          <span className="text-accent-text tabular-nums-mono">
            HFOV {toPersianDigits(optics.hfovDeg)}° ({toPersianDigits(focalLengthMm)}mm)
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-ink-secondary">
          <span>
            ابعاد صحنه: {toPersianDigits(lockedSet.roomWidthM)}×{toPersianDigits(lockedSet.roomDepthM)} متر
          </span>
          <span aria-hidden="true">·</span>
          <span>باند فوکوس: {optics.dofSpanLabel}</span>
        </div>
      </div>

      {/* Dark-calibrated optical radar canvas */}
      <div className="relative w-full overflow-hidden rounded-xl bg-[#07090E] border border-line-strong">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none touch-none"
          onPointerMove={(e) => {
            if (!draggingIdRef.current || !canEdit) return;
            const coords = pointerToStage(e.clientX, e.clientY);
            if (coords) {
              onMoveActor(draggingIdRef.current, coords.xPercent, coords.distanceM);
            }
          }}
          onPointerUp={() => {
            draggingIdRef.current = null;
          }}
          onPointerLeave={() => {
            draggingIdRef.current = null;
          }}
        >
          {/* Architectural meter grid */}
          <g stroke="rgba(148,163,184,0.08)" strokeWidth="1">
            {[2, 4, 6, 8, 10, 12, 14].map((m) => {
              if (m >= maxDepthM) return null;
              const y = distToY(m);
              return (
                <g key={m}>
                  <line x1="28" y1={y} x2={W - 28} y2={y} strokeDasharray="3 4" />
                  <text
                    x="10"
                    y={y + 3}
                    fill="rgba(148,163,184,0.45)"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {m}m
                  </text>
                </g>
              );
            })}
            {[15, 30, 50, 70, 85].map((xp) => (
              <line
                key={xp}
                x1={xPctToX(xp)}
                y1="18"
                x2={xPctToX(xp)}
                y2={camY}
                strokeDasharray="3 5"
              />
            ))}
          </g>

          {/* Room Walls Outline */}
          <rect
            x="28"
            y="18"
            width={W - 56}
            height={H - 52}
            rx="6"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="1.5"
          />

          {/* Key Light Source Indicator */}
          <g>
            {lockedSet.keyLightSide === 'left' && (
              <>
                <circle cx="42" cy="110" r="10" fill={lockedSet.keyLightColor} opacity="0.25" />
                <circle cx="42" cy="110" r="4.5" fill={lockedSet.keyLightColor} />
                <text x="56" y="114" fill={lockedSet.keyLightColor} fontSize="9">
                  نور اصلی
                </text>
              </>
            )}
            {lockedSet.keyLightSide === 'right' && (
              <>
                <circle cx={W - 42} cy="110" r="10" fill={lockedSet.keyLightColor} opacity="0.25" />
                <circle cx={W - 42} cy="110" r="4.5" fill={lockedSet.keyLightColor} />
                <text x={W - 96} y="114" fill={lockedSet.keyLightColor} fontSize="9">
                  نور اصلی
                </text>
              </>
            )}
            {lockedSet.keyLightSide === 'top' && (
              <>
                <circle cx={camX} cy="128" r="12" fill={lockedSet.keyLightColor} opacity="0.22" />
                <circle cx={camX} cy="128" r="4.5" fill={lockedSet.keyLightColor} />
              </>
            )}
          </g>

          {/* Real Optical FOV Cone */}
          <polygon
            points={`${camX},${camY} ${leftConeX},${topConeY} ${rightConeX},${topConeY}`}
            fill="rgba(245, 158, 11, 0.08)"
            stroke="rgba(245, 158, 11, 0.45)"
            strokeWidth="1.2"
          />

          {/* Depth of Field Sharp Zone Band (Near -> Far) */}
          <path
            d={arcPath(nearR)}
            fill="none"
            stroke="rgba(56, 189, 248, 0.45)"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          <path
            d={arcPath(farR)}
            fill="none"
            stroke="rgba(56, 189, 248, 0.45)"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />

          {/* Exact Focal Plane Arc */}
          <path d={arcPath(focusR)} fill="none" stroke="#38BDF8" strokeWidth="2" />

          {/* 180-Degree Axis of Action Line */}
          {axisActors && (
            <g>
              <line
                x1={xPctToX(axisActors[0].xPercent)}
                y1={distToY(axisActors[0].distanceM)}
                x2={xPctToX(axisActors[1].xPercent)}
                y2={distToY(axisActors[1].distanceM)}
                stroke="#F43F5E"
                strokeWidth="1.5"
                strokeDasharray="6 4"
                opacity="0.8"
              />
              <text
                x={(xPctToX(axisActors[0].xPercent) + xPctToX(axisActors[1].xPercent)) / 2}
                y={(distToY(axisActors[0].distanceM) + distToY(axisActors[1].distanceM)) / 2 - 10}
                fill="#FDA4AF"
                fontSize="9"
                textAnchor="middle"
              >
                خط فرضی ۱۸۰°
              </text>
            </g>
          )}

          {/* Placed Actors on Floor Plan */}
          {actors.map((actor) => {
            const ax = xPctToX(actor.xPercent);
            const ay = distToY(actor.distanceM);
            const isSelected = actor.instanceId === selectedActorId;
            const inFocus = actor.distanceM >= optics.nearDofM && actor.distanceM <= optics.farDofM;

            return (
              <g
                key={actor.instanceId}
                className={canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectActor(actor.instanceId);
                  if (canEdit) {
                    draggingIdRef.current = actor.instanceId;
                  }
                }}
              >
                {/* Focus status ring */}
                <circle
                  cx={ax}
                  cy={ay}
                  r={isSelected ? 17 : 13}
                  fill={actor.wardrobe.coatColor}
                  stroke={isSelected ? '#F59E0B' : inFocus ? '#38BDF8' : '#64748B'}
                  strokeWidth={isSelected ? 2.4 : 1.6}
                />
                {/* Costume accent inner dot */}
                <circle cx={ax} cy={ay} r="5" fill={actor.wardrobe.accentColor} />
                {/* Gaze direction chevron */}
                {actor.facing === 'right' && (
                  <path
                    d={`M ${ax + 15} ${ay - 4} L ${ax + 21} ${ay} L ${ax + 15} ${ay + 4}`}
                    fill="none"
                    stroke="#F8FAFC"
                    strokeWidth="1.4"
                  />
                )}
                {actor.facing === 'left' && (
                  <path
                    d={`M ${ax - 15} ${ay - 4} L ${ax - 21} ${ay} L ${ax - 15} ${ay + 4}`}
                    fill="none"
                    stroke="#F8FAFC"
                    strokeWidth="1.4"
                  />
                )}
                {actor.facing === 'front' && (
                  <path
                    d={`M ${ax - 4} ${ay + 15} L ${ax} ${ay + 21} L ${ax + 4} ${ay + 15}`}
                    fill="none"
                    stroke="#F8FAFC"
                    strokeWidth="1.4"
                  />
                )}
                {actor.facing === 'back' && (
                  <path
                    d={`M ${ax - 4} ${ay - 15} L ${ax} ${ay - 21} L ${ax + 4} ${ay - 15}`}
                    fill="none"
                    stroke="#F8FAFC"
                    strokeWidth="1.4"
                  />
                )}
                <text
                  x={ax}
                  y={ay - 20}
                  fill="#F8FAFC"
                  fontSize="10"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {actor.name} ({actor.distanceM.toFixed(1)}m)
                </text>
              </g>
            );
          })}

          {/* Camera Body & Matte Box Icon */}
          <g transform={`translate(${camX}, ${camY})`}>
            <polygon points="-9,-14 9,-14 6,-4 -6,-4" fill="#F59E0B" />
            <rect
              x="-12"
              y="-4"
              width="24"
              height="16"
              rx="3"
              fill="#1E293B"
              stroke="#F59E0B"
              strokeWidth="1.5"
            />
            <text x="0" y="25" fill="#F59E0B" fontSize="9.5" fontWeight="600" textAnchor="middle">
              {lensLabel}
            </text>
          </g>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary">
        <span>
          {canEdit
            ? 'نکته: می‌توانید هر کاراکتر را مستقیماً روی کروکی بکشید تا عمق (فاصله از دوربین) و بوکه اپتیکال آن به‌صورت زنده تغییر کند.'
            : 'نمای فقط‌خواندنی کروکی میزانسن و ناحیه فوکوس اپتیکال.'}
        </span>
        <span className="text-sky-600 dark:text-sky-400 font-medium">
          خط آبی: صفحه فوکوس دقیق ({toPersianDigits(focusDistanceM)} متر)
        </span>
      </div>
    </div>
  );
};
