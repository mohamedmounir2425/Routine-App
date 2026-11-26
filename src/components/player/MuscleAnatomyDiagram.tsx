import React, { useState } from 'react';
import { useHealthThemeColor } from '../../features/health/healthTheme';

interface Props {
  targetMuscles?: string[];
  category?: string;
  className?: string;
}

export const MuscleAnatomyDiagram: React.FC<Props> = ({
  targetMuscles = [],
  category = 'back',
  className = '',
}) => {
  const { isBlue } = useHealthThemeColor();
  const [view3D, setView3D] = useState(false);

  const musclesLower = targetMuscles.map(m => m.toLowerCase());
  const isAbs = musclesLower.some(m => m.includes('abs') || m.includes('core') || m.includes('بطن') || m.includes('جذع')) || category === 'core';
  const isLowerBack = musclesLower.some(m => m.includes('back') || m.includes('lower') || m.includes('ظهر') || m.includes('قطنية')) || category === 'back';
  const isChest = musclesLower.some(m => m.includes('chest') || m.includes('صدر') || m.includes('pushup'));
  const isGlutes = musclesLower.some(m => m.includes('glute') || m.includes('hip') || m.includes('مؤخرة') || m.includes('حوض') || m.includes('squat'));
  const isLegs = musclesLower.some(m => m.includes('leg') || m.includes('thigh') || m.includes('quad') || m.includes('فخذ') || m.includes('ساق')) || category === 'legs';

  return (
    <div className={`flex flex-col items-center justify-center p-5 bg-slate-900/90 rounded-3xl border border-white/10 ${className}`}>
      {/* View Switcher: 2D Anatomy Map vs 3D Muscle Figure */}
      <div className="flex items-center gap-2 mb-3">
        <button
          type="button"
          onClick={() => setView3D(false)}
          className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
            !view3D
              ? isBlue ? 'bg-blue-600 text-white shadow-md' : 'bg-emerald-500 text-slate-950 shadow-md'
              : 'bg-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          خريطة العضلات (Muscle Map)
        </button>
        <button
          type="button"
          onClick={() => setView3D(true)}
          className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
            view3D
              ? isBlue ? 'bg-blue-600 text-white shadow-md' : 'bg-emerald-500 text-slate-950 shadow-md'
              : 'bg-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          الرسم التشريحي للحركة (3D)
        </button>
      </div>

      {/* Main Illustration Display */}
      <div className="relative w-full max-w-sm flex items-center justify-center py-2 min-h-[220px]">
        {view3D ? (
          <div className="flex flex-col items-center justify-center animate-fadeIn">
            <img
              src="/exercises/illustrations/cat-cow-muscle-3d.png"
              alt="3D Muscle Anatomy"
              className="max-h-56 object-contain rounded-2xl filter drop-shadow-lg"
            />
            <span className="text-[11px] text-slate-400 mt-2 font-bold">
              توضيح العضلات النشطة أثناء وضعية الحركة
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center animate-fadeIn">
            <img
              src="/exercises/anatomy/muscle_map.png"
              alt="Anatomy Muscle Map"
              className="max-h-64 object-contain filter drop-shadow-md rounded-xl"
            />
          </div>
        )}
      </div>

      {/* Focus Area Chips - Exactly as in Leap Fitness (PDF Page 9) */}
      <div className="w-full pt-4 mt-2 border-t border-white/10 text-right">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
          منطقة التركيز (FOCUS AREA)
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAbs && (
            <span className="px-3.5 py-1.5 rounded-full text-xs font-black bg-blue-500/20 text-blue-300 border border-blue-500/40 flex items-center gap-2 shadow-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <span>عضلات البطن (Abs)</span>
            </span>
          )}
          {isLowerBack && (
            <span className="px-3.5 py-1.5 rounded-full text-xs font-black bg-blue-500/20 text-blue-300 border border-blue-500/40 flex items-center gap-2 shadow-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-400" />
              <span>أسفل الظهر (Lower back)</span>
            </span>
          )}
          {isGlutes && (
            <span className="px-3.5 py-1.5 rounded-full text-xs font-black bg-blue-500/20 text-blue-300 border border-blue-500/40 flex items-center gap-2 shadow-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <span>عضلات الحوض (Glutes)</span>
            </span>
          )}
          {isChest && (
            <span className="px-3.5 py-1.5 rounded-full text-xs font-black bg-blue-500/20 text-blue-300 border border-blue-500/40 flex items-center gap-2 shadow-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <span>عضلات الصدر (Chest)</span>
            </span>
          )}
          {isLegs && (
            <span className="px-3.5 py-1.5 rounded-full text-xs font-black bg-blue-500/20 text-blue-300 border border-blue-500/40 flex items-center gap-2 shadow-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <span>عضلات الأرجل (Legs)</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
