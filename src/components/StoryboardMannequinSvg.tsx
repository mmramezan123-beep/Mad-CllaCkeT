import React from 'react';
import { StoryboardActorPlacement } from '../types/clacket';

interface StoryboardMannequinSvgProps {
  actor: StoryboardActorPlacement;
  keyLightColor: string;
  keyLightSide: 'left' | 'right' | 'top';
  selected: boolean;
}

/**
 * Studio-grade 2.5D articulated cinema mannequin rendered with the actor's locked wardrobe palette,
 * pose kinematics, directional rim light, and optional prop.
 */
export const StoryboardMannequinSvg: React.FC<StoryboardMannequinSvgProps> = ({
  actor,
  keyLightColor,
  keyLightSide,
  selected,
}) => {
  const { wardrobe, pose, facing } = actor;
  const flipX = facing === 'left' ? -1 : 1;
  const isBack = facing === 'back' || pose === 'ots_back';

  // Pose-specific articulation offsets
  const torsoTilt =
    pose === 'running' ? 12 : pose === 'examining' ? 14 : pose === 'walking' ? 4 : 0;
  const headTilt = pose === 'examining' ? 14 : pose === 'talking' ? -4 : 0;
  const sittingDrop = pose === 'sitting' ? 32 : 0;

  // Rim light direction on mannequin silhouette
  const rimGradId = `rim_${actor.instanceId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const rimX1 = keyLightSide === 'left' ? '0%' : keyLightSide === 'right' ? '100%' : '50%';
  const rimY1 = keyLightSide === 'top' ? '0%' : '15%';
  const rimX2 = keyLightSide === 'left' ? '65%' : keyLightSide === 'right' ? '35%' : '50%';
  const rimY2 = keyLightSide === 'top' ? '70%' : '55%';

  const coatBottomY =
    wardrobe.coatStyle === 'trench' || wardrobe.coatStyle === 'overcoat'
      ? 182
      : wardrobe.coatStyle === 'blazer'
      ? 152
      : 142;

  return (
    <svg
      viewBox="0 0 140 270"
      className="w-full h-full overflow-visible select-none"
      aria-label={`مانکن ${actor.name}`}
    >
      <defs>
        <linearGradient id={rimGradId} x1={rimX1} y1={rimY1} x2={rimX2} y2={rimY2}>
          <stop offset="0%" stopColor={keyLightColor} stopOpacity="0.48" />
          <stop offset="55%" stopColor={keyLightColor} stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
        </linearGradient>
      </defs>

      {/* Grounded contact shadow */}
      <ellipse
        cx="70"
        cy="256"
        rx={pose === 'running' ? 38 : pose === 'sitting' ? 34 : 28}
        ry="7"
        fill="rgba(0,0,0,0.62)"
      />

      {/* Selection studio reticle */}
      {selected && (
        <g opacity="0.9">
          <ellipse
            cx="70"
            cy="256"
            rx="38"
            ry="10"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
        </g>
      )}

      <g
        transform={`translate(70, ${sittingDrop}) scale(${flipX}, 1) translate(-70, 0)`}
      >
        {/* Legs & Trousers */}
        {pose === 'running' ? (
          <g>
            {/* Back leg */}
            <path
              d="M60 156 L42 204 L26 244 L38 248 L56 208 L68 164 Z"
              fill={wardrobe.trouserColor}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
            {/* Front leg */}
            <path
              d="M72 156 L92 198 L106 248 L92 252 L78 206 L64 162 Z"
              fill={wardrobe.trouserColor}
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1"
            />
            <ellipse cx="30" cy="249" rx="9" ry="4.5" fill="#0B0D12" />
            <ellipse cx="102" cy="252" rx="10" ry="4.5" fill="#0B0D12" />
          </g>
        ) : pose === 'walking' ? (
          <g>
            <path
              d="M58 156 L49 206 L44 250 L56 250 L62 206 L68 158 Z"
              fill={wardrobe.trouserColor}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
            <path
              d="M71 156 L82 204 L91 250 L79 251 L71 206 L65 158 Z"
              fill={wardrobe.trouserColor}
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1"
            />
            <ellipse cx="50" cy="252" rx="9" ry="4" fill="#0B0D12" />
            <ellipse cx="87" cy="253" rx="9.5" ry="4" fill="#0B0D12" />
          </g>
        ) : pose === 'sitting' ? (
          <g>
            {/* Chair hint */}
            <path d="M36 168 L98 168 L98 175 L36 175 Z" fill="#1F242D" opacity="0.85" />
            <line x1="42" y1="175" x2="40" y2="224" stroke="#1F242D" strokeWidth="4" />
            <line x1="92" y1="175" x2="94" y2="224" stroke="#1F242D" strokeWidth="4" />
            {/* Bent legs */}
            <path
              d="M54 152 L98 158 L104 218 L91 219 L85 170 L52 166 Z"
              fill={wardrobe.trouserColor}
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1"
            />
            <path
              d="M48 156 L86 162 L90 220 L78 220 L74 174 L46 170 Z"
              fill={wardrobe.trouserColor}
              opacity="0.88"
            />
            <ellipse cx="99" cy="222" rx="10" ry="4" fill="#0B0D12" />
            <ellipse cx="84" cy="223" rx="9" ry="4" fill="#0B0D12" />
          </g>
        ) : (
          <g>
            {/* Standing / Talking / OTS / Examining */}
            <path
              d="M55 154 L51 250 L64 250 L68 168 L72 168 L76 250 L89 250 L85 154 Z"
              fill={wardrobe.trouserColor}
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="1"
            />
            <ellipse cx="57" cy="252" rx="9" ry="4" fill="#0B0D12" />
            <ellipse cx="83" cy="252" rx="9" ry="4" fill="#0B0D12" />
          </g>
        )}

        {/* Upper Torso + Coat + Arms + Head group */}
        <g transform={`rotate(${torsoTilt}, 70, 152)`}>
          {/* Back Arm */}
          {pose === 'running' ? (
            <path
              d="M47 76 L26 106 L34 128 L44 124 L38 106 L54 86 Z"
              fill={wardrobe.coatColor}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          ) : (
            <path
              d="M46 74 L35 122 L38 152 L48 150 L47 122 L55 84 Z"
              fill={wardrobe.coatColor}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          )}

          {/* Optional Prop in left hand (briefcase/umbrella) */}
          {wardrobe.hasProp === 'briefcase' && (
            <g transform="translate(20, 146)">
              <rect x="0" y="4" width="26" height="19" rx="2.5" fill={wardrobe.accentColor} stroke="rgba(0,0,0,0.5)" strokeWidth="1" />
              <path d="M8 4 L8 0 L18 0 L18 4" fill="none" stroke={wardrobe.accentColor} strokeWidth="2" />
              <line x1="0" y1="11" x2="26" y2="11" stroke="rgba(0,0,0,0.35)" strokeWidth="1" />
            </g>
          )}
          {wardrobe.hasProp === 'umbrella' && (
            <g transform="translate(26, 142)">
              <line x1="12" y1="0" x2="6" y2="96" stroke="#1E293B" strokeWidth="2.5" />
              <path d="M10 4 C14 -2, 18 0, 16 6" fill="none" stroke="#9A5B25" strokeWidth="2" />
            </g>
          )}

          {/* Main Coat / Jacket Body */}
          <path
            d={`M46 72 C52 66, 88 66, 94 72 L101 ${coatBottomY} L39 ${coatBottomY} Z`}
            fill={wardrobe.coatColor}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />

          {/* Inner Shirt V-Neck & Lapels (only when not facing completely away) */}
          {!isBack && (
            <>
              <path d="M60 69 L80 69 L75 118 L65 118 Z" fill={wardrobe.shirtColor} />
              {/* Coat Lapels */}
              <path d="M58 69 L67 112 L52 104 Z" fill={wardrobe.coatColor} stroke="rgba(255,255,255,0.15)" strokeWidth="0.8" />
              <path d="M82 69 L73 112 L88 104 Z" fill={wardrobe.coatColor} stroke="rgba(255,255,255,0.15)" strokeWidth="0.8" />
              {/* Scarf / Tie / Vest Accent */}
              <path
                d="M58 68 Q70 80 82 68 L80 88 Q70 96 60 88 Z"
                fill={wardrobe.accentColor}
                opacity="0.92"
              />
              <path
                d="M68 85 L75 85 L78 124 L69 128 Z"
                fill={wardrobe.accentColor}
                opacity="0.85"
              />
            </>
          )}

          {/* Coat Rim-Light Shading Overlay */}
          <path
            d={`M46 72 C52 66, 88 66, 94 72 L101 ${coatBottomY} L39 ${coatBottomY} Z`}
            fill={`url(#${rimGradId})`}
          />

          {/* Front Arm */}
          {pose === 'talking' ? (
            <g>
              <path
                d="M93 74 L106 112 L122 102 L117 93 L103 100 L96 76 Z"
                fill={wardrobe.coatColor}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
              <circle cx="122" cy="96" r="5" fill={wardrobe.skinTone} />
            </g>
          ) : pose === 'examining' ? (
            <g>
              <path
                d="M92 75 L108 110 L96 132 L87 128 L96 110 L86 84 Z"
                fill={wardrobe.coatColor}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
              <circle cx="91" cy="131" r="5" fill={wardrobe.skinTone} />
            </g>
          ) : pose === 'running' ? (
            <g>
              <path
                d="M92 76 L112 102 L126 88 L119 80 L108 91 L96 74 Z"
                fill={wardrobe.coatColor}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
              <circle cx="124" cy="83" r="5" fill={wardrobe.skinTone} />
            </g>
          ) : (
            <g>
              <path
                d="M93 74 L104 122 L101 152 L91 150 L93 122 L85 84 Z"
                fill={wardrobe.coatColor}
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="1"
              />
              <circle cx="96" cy="153" r="4.8" fill={wardrobe.skinTone} />
            </g>
          )}

          {/* Optional Folder Prop */}
          {wardrobe.hasProp === 'folder' && (
            <rect
              x="88"
              y="112"
              width="22"
              height="28"
              rx="2"
              transform="rotate(-12, 96, 124)"
              fill="#D6C7B2"
              stroke="#78350F"
              strokeWidth="1"
            />
          )}

          {/* Neck & Head */}
          <g transform={`rotate(${headTilt}, 70, 62)`}>
            <rect x="64" y="55" width="12" height="16" rx="4" fill={wardrobe.skinTone} />
            {/* Head oval */}
            <ellipse cx="70" cy="40" rx="14.5" ry="18" fill={wardrobe.skinTone} />
            {/* Hair / Back of Head */}
            {isBack ? (
              <path
                d="M55 42 C55 22, 85 22, 85 42 C85 52, 80 57, 70 57 C60 57, 55 52, 55 42 Z"
                fill={wardrobe.hairColor}
              />
            ) : (
              <>
                <path
                  d="M55 37 C55 21, 85 21, 85 37 C82 30, 77 27, 70 27 C63 27, 58 30, 55 37 Z"
                  fill={wardrobe.hairColor}
                />
                {/* Subtle facial plane & gaze line (clean studio mannequin style) */}
                <line
                  x1={facing === 'right' ? 72 : 66}
                  y1="38"
                  x2={facing === 'right' ? 81 : 74}
                  y2="38"
                  stroke="rgba(15,23,42,0.45)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <line
                  x1={facing === 'right' ? 76 : 70}
                  y1="38"
                  x2={facing === 'right' ? 76 : 70}
                  y2="46"
                  stroke="rgba(15,23,42,0.3)"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </>
            )}
            {/* Subtle directional rim on head */}
            <ellipse cx="70" cy="40" rx="14.5" ry="18" fill={`url(#${rimGradId})`} opacity="0.6" />
          </g>
        </g>
      </g>
    </svg>
  );
};
