import React, { useState } from 'react';
import { ExerciseId } from '../types/rehab';

interface BiomechanicalDiagramProps {
  exerciseId: ExerciseId;
  compact?: boolean;
  interactive?: boolean;
}

export const BiomechanicalDiagram: React.FC<BiomechanicalDiagramProps> = ({
  exerciseId,
  compact = false,
  interactive = true,
}) => {
  const [mode, setMode] = useState<'target' | 'error'>('target');
  const isError = mode === 'error';

  const strokePrimary = isError ? '#DC2626' : '#0284C7';
  const strokeAccent = isError ? '#DC2626' : '#0D9488';
  const arcFill = isError ? 'rgba(220, 38, 38, 0.14)' : 'rgba(13, 148, 136, 0.14)';

  const renderFigure = () => {
    switch (exerciseId) {
      case 'shoulder_raises': {
        // Front view: torso upright or leaning, right arm raised to 95 deg (or 55 deg error)
        const torsoTopX = isError ? 114 : 100;
        const shoulderY = 64;
        const armAngleRad = isError ? (-28 * Math.PI) / 180 : (4 * Math.PI) / 180;
        const armLen = 48;
        const rShoulderX = torsoTopX + 18;
        const rWristX = rShoulderX + Math.cos(armAngleRad) * armLen;
        const rWristY = shoulderY - Math.sin(armAngleRad) * armLen;
        const lShoulderX = torsoTopX - 18;

        return (
          <g>
            {/* Ghost reference line at 90 deg */}
            <line
              x1={rShoulderX}
              y1={shoulderY}
              x2={rShoulderX + 52}
              y2={shoulderY}
              stroke="#CBD5E1"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            {/* Angle wedge */}
            <path
              d={`M ${rShoulderX} ${shoulderY + 26} A 26 26 0 0 0 ${rShoulderX + 26 * Math.cos(armAngleRad)} ${shoulderY - 26 * Math.sin(armAngleRad)} L ${rShoulderX} ${shoulderY} Z`}
              fill={arcFill}
            />
            {/* Legs */}
            <line x1="90" y1="122" x2="86" y2="174" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
            <line x1="110" y1="122" x2="114" y2="174" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
            {/* Pelvis */}
            <line x1="86" y1="122" x2="114" y2="122" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
            {/* Spine */}
            <line x1="100" y1="122" x2={torsoTopX} y2={shoulderY} stroke={isError ? '#DC2626' : '#0F172A'} strokeWidth="4.5" strokeLinecap="round" />
            {/* Shoulders */}
            <line x1={lShoulderX} y1={shoulderY} x2={rShoulderX} y2={shoulderY} stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
            {/* Head */}
            <circle cx={torsoTopX} cy="42" r="11" fill="#F8FAFC" stroke="#0F172A" strokeWidth="3" />
            {/* Left arm resting */}
            <line x1={lShoulderX} y1={shoulderY} x2={lShoulderX - 8} y2="114" stroke="#64748B" strokeWidth="3.5" strokeLinecap="round" />
            {/* Active raised arm */}
            <line x1={rShoulderX} y1={shoulderY} x2={rWristX} y2={rWristY} stroke={strokeAccent} strokeWidth="4.5" strokeLinecap="round" />
            {/* Joint nodes */}
            <circle cx={rShoulderX} cy={shoulderY} r="4.5" fill={strokeAccent} />
            <circle cx={rWristX} cy={rWristY} r="4" fill={strokeAccent} />
            <text x={rShoulderX + 26} y={shoulderY + 28} fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600" fill={strokeAccent}>
              {isError ? '58°' : '92°'}
            </text>
          </g>
        );
      }

      case 'arm_extensions': {
        // Side profile: shoulder -> elbow -> wrist extension
        const shX = isError ? 78 : 88;
        const shY = 66;
        const elX = shX + 34;
        const elY = 64;
        const wrX = isError ? elX + 28 : elX + 38;
        const wrY = isError ? elY - 26 : elY - 4;
        const headX = isError ? 74 : 88;

        return (
          <g>
            {/* Torso & legs */}
            <line x1="90" y1="120" x2="88" y2="174" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
            <line x1="90" y1="120" x2={shX} y2={shY} stroke={isError ? '#DC2626' : '#0F172A'} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={headX} cy="44" r="11" fill="#F8FAFC" stroke="#0F172A" strokeWidth="3" />
            {/* Extension arc */}
            <path
              d={`M ${elX - 18} ${elY} A 18 18 0 0 1 ${elX + 14} ${isError ? elY - 12 : elY - 2} L ${elX} ${elY} Z`}
              fill={arcFill}
            />
            {/* Upper arm + forearm */}
            <line x1={shX} y1={shY} x2={elX} y2={elY} stroke={strokePrimary} strokeWidth="4.5" strokeLinecap="round" />
            <line x1={elX} y1={elY} x2={wrX} y2={wrY} stroke={strokeAccent} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={shX} cy={shY} r="4" fill={strokePrimary} />
            <circle cx={elX} cy={elY} r="4.5" fill={strokeAccent} />
            <circle cx={wrX} cy={wrY} r="4" fill={strokeAccent} />
            <text x={elX - 10} y={elY + 24} fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600" fill={strokeAccent}>
              {isError ? '132°' : '174°'}
            </text>
          </g>
        );
      }

      case 'knee_bends': {
        // Side view standing with knee flexed backward
        const shX = isError ? 112 : 94;
        const hipX = 94;
        const hipY = 108;
        const kneeX = 98;
        const kneeY = 142;
        const ankleX = isError ? 82 : 66;
        const ankleY = isError ? 168 : 138;

        return (
          <g>
            {/* Reference vertical line */}
            <line x1={hipX} y1="45" x2={hipX} y2="176" stroke="#E2E8F0" strokeWidth="1.5" strokeDasharray="4 3" />
            {/* Support leg */}
            <line x1={hipX} y1={hipY} x2={hipX + 4} y2="174" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
            {/* Torso */}
            <line x1={hipX} y1={hipY} x2={shX} y2="62" stroke={isError ? '#DC2626' : '#0F172A'} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={shX} cy="42" r="11" fill="#F8FAFC" stroke="#0F172A" strokeWidth="3" />
            {/* Knee angle sector */}
            <path
              d={`M ${kneeX - 2} ${kneeY - 20} A 20 20 0 0 0 ${ankleX + 12} ${ankleY - 4} L ${kneeX} ${kneeY} Z`}
              fill={arcFill}
            />
            {/* Active thigh & shin */}
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke={strokePrimary} strokeWidth="4.5" strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke={strokeAccent} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={hipX} cy={hipY} r="4" fill={strokePrimary} />
            <circle cx={kneeX} cy={kneeY} r="4.5" fill={strokeAccent} />
            <circle cx={ankleX} cy={ankleY} r="4" fill={strokeAccent} />
            <text x={kneeX + 12} y={kneeY + 6} fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600" fill={strokeAccent}>
              {isError ? '144°' : '94°'}
            </text>
          </g>
        );
      }

      case 'squats': {
        // Side profile squat
        const hipX = isError ? 78 : 74;
        const hipY = isError ? 112 : 128;
        const shX = isError ? 124 : 96;
        const shY = isError ? 82 : 76;
        const kneeX = 114;
        const kneeY = isError ? 132 : 134;
        const ankleX = 96;
        const ankleY = 174;

        return (
          <g>
            {/* Floor line */}
            <line x1="44" y1="176" x2="156" y2="176" stroke="#CBD5E1" strokeWidth="1.5" />
            {/* Angle arc */}
            <path
              d={`M ${kneeX - 18} ${kneeY - 4} A 18 18 0 0 1 ${kneeX - 8} ${kneeY + 18} L ${kneeX} ${kneeY} Z`}
              fill={arcFill}
            />
            {/* Torso */}
            <line x1={hipX} y1={hipY} x2={shX} y2={shY} stroke={isError ? '#DC2626' : '#0F172A'} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={shX + 4} cy={shY - 19} r="11" fill="#F8FAFC" stroke="#0F172A" strokeWidth="3" />
            {/* Arms forward for balance */}
            <line x1={shX} y1={shY + 4} x2={shX + 34} y2={shY + 10} stroke="#64748B" strokeWidth="3.5" strokeLinecap="round" />
            {/* Thigh & shin */}
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke={strokePrimary} strokeWidth="4.5" strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke={strokeAccent} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={hipX} cy={hipY} r="4" fill={strokePrimary} />
            <circle cx={kneeX} cy={kneeY} r="4.5" fill={strokeAccent} />
            <circle cx={ankleX} cy={ankleY} r="4" fill={strokeAccent} />
            <text x={kneeX + 12} y={kneeY + 6} fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600" fill={strokeAccent}>
              {isError ? '138°' : '96°'}
            </text>
          </g>
        );
      }

      case 'leg_raises': {
        // Side profile supine or standing leg raise — let's show crisp standing straight-leg raise
        const shX = isError ? 70 : 88;
        const hipX = 88;
        const hipY = 108;
        const kneeX = isError ? 120 : 122;
        const kneeY = isError ? 128 : 132;
        const ankleX = isError ? 132 : 148;
        const ankleY = isError ? 156 : 150;

        return (
          <g>
            {/* Support leg */}
            <line x1={hipX} y1={hipY} x2={hipX - 2} y2="174" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
            {/* Torso */}
            <line x1={hipX} y1={hipY} x2={shX} y2="62" stroke={isError ? '#DC2626' : '#0F172A'} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={shX} cy="42" r="11" fill="#F8FAFC" stroke="#0F172A" strokeWidth="3" />
            {/* Lift angle wedge */}
            <path
              d={`M ${hipX} ${hipY + 26} A 26 26 0 0 0 ${hipX + 20} ${hipY + 16} L ${hipX} ${hipY} Z`}
              fill={arcFill}
            />
            {/* Raised leg */}
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke={strokePrimary} strokeWidth="4.5" strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke={strokeAccent} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={hipX} cy={hipY} r="4.5" fill={strokePrimary} />
            <circle cx={kneeX} cy={kneeY} r="4.5" fill={isError ? '#DC2626' : strokeAccent} />
            <circle cx={ankleX} cy={ankleY} r="4" fill={strokeAccent} />
            <text x={hipX + 18} y={hipY + 42} fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600" fill={strokeAccent}>
              {isError ? '22°' : '48°'}
            </text>
          </g>
        );
      }
    }
  };

  const statusCaption = isError
    ? exerciseId === 'shoulder_raises'
      ? 'Trunk lean + low elevation'
      : exerciseId === 'arm_extensions'
        ? 'Incomplete extension + lean'
        : exerciseId === 'knee_bends'
          ? 'Shallow bend + torso lean'
          : exerciseId === 'squats'
            ? 'Excessive forward back lean'
            : 'Knee bent + back leaning'
    : 'Neutral spine · Target joint zone';

  return (
    <div className="flex flex-col">
      <div
        className={`relative flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 ${
          compact ? 'h-40' : 'h-52'
        }`}
      >
        <svg
          viewBox="0 0 200 195"
          className="h-full w-auto max-w-full"
          role="img"
          aria-label={`Biomechanical reference diagram for ${exerciseId}`}
        >
          {/* Subtle clinical grid */}
          <defs>
            <pattern id={`grid-${exerciseId}-${compact ? 'c' : 'f'}`} width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E2E8F0" strokeWidth="0.6" />
            </pattern>
          </defs>
          <rect width="200" height="195" fill={`url(#grid-${exerciseId}-${compact ? 'c' : 'f'})`} />
          {renderFigure()}
        </svg>

        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-medium">
          <span className={isError ? 'text-red-700' : 'text-teal-700'}>
            {statusCaption}
          </span>
        </div>
      </div>

      {interactive && (
        <div className="mt-2.5 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('target')}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'target'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Target Form
          </button>
          <button
            type="button"
            onClick={() => setMode('error')}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'error'
                ? 'bg-white text-red-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Error Example
          </button>
        </div>
      )}
    </div>
  );
};
