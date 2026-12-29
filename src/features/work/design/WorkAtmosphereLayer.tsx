import React from 'react';
import type { WorkAtmosphereId } from './workThemes';

interface WorkAtmosphereLayerProps {
  atmosphere: WorkAtmosphereId;
}

interface WorkSidebarCornerArtProps {
  atmosphere: WorkAtmosphereId;
  dir?: 'ltr' | 'rtl';
}

/** Faceted 6-point crystalline snowflake vector (detailed multi-tier frost crystal) */
const SnowflakeCrystal: React.FC<{
  size: number;
  className?: string;
  style?: React.CSSProperties;
}> = ({ size, className, style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    className={className}
    style={style}
    aria-hidden="true"
  >
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Primary 6-axis crystalline arms */}
      <line x1="16" y1="2.5" x2="16" y2="29.5" strokeWidth="1.25" />
      <line x1="4.3" y1="9.25" x2="27.7" y2="22.75" strokeWidth="1.25" />
      <line x1="27.7" y1="9.25" x2="4.3" y2="22.75" strokeWidth="1.25" />
      {/* Outer chevrons */}
      <path d="M12.5 6.2L16 9.4L19.5 6.2" strokeWidth="1.05" />
      <path d="M12.5 25.8L16 22.6L19.5 25.8" strokeWidth="1.05" />
      <path d="M6.2 14.2L10.3 12.7L9.3 8.6" strokeWidth="1.05" />
      <path d="M25.8 17.8L21.7 19.3L22.7 23.4" strokeWidth="1.05" />
      <path d="M25.8 14.2L21.7 12.7L22.7 8.6" strokeWidth="1.05" />
      <path d="M6.2 17.8L10.3 19.3L9.3 23.4" strokeWidth="1.05" />
      {/* Inner delicate ice barbs */}
      <path d="M14 10.6L16 12.4L18 10.6" strokeWidth="0.85" />
      <path d="M14 21.4L16 19.6L18 21.4" strokeWidth="0.85" />
    </g>
    {/* Faceted crystal center core */}
    <polygon
      points="16,12.2 19.3,14.1 19.3,17.9 16,19.8 12.7,17.9 12.7,14.1"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth="0.9"
    />
    <circle cx="16" cy="16" r="1.3" fill="currentColor" />
  </svg>
);

/**
 * Seamless dendritic frost web SVG for top workspace corners.
 * Uses radial CSS maskImage so edges dissolve 100% smoothly with ZERO hard box boundary.
 */
const FrostCornerWeb: React.FC<{
  className?: string;
  gradId: string;
  mirror?: boolean;
}> = ({ className, gradId, mirror = false }) => (
  <div
    aria-hidden="true"
    className={className}
    style={{
      maskImage:
        'radial-gradient(ellipse 96% 96% at 0% 0%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.72) 45%, rgba(0,0,0,0.18) 72%, rgba(0,0,0,0) 96%)',
      WebkitMaskImage:
        'radial-gradient(ellipse 96% 96% at 0% 0%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.72) 45%, rgba(0,0,0,0.18) 72%, rgba(0,0,0,0) 96%)',
      transform: mirror ? 'scaleX(-1)' : undefined,
    }}
  >
    <svg viewBox="0 0 260 150" fill="none" className="w-full h-auto block">
      <defs>
        <radialGradient
          id={gradId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(0 0) rotate(26) scale(210 120)"
        >
          <stop stopColor="#ffffff" stopOpacity="0.40" />
          <stop offset="0.32" stopColor="#bae6fd" stopOpacity="0.22" />
          <stop offset="0.62" stopColor="#7dd3fc" stopOpacity="0.10" />
          <stop offset="0.92" stopColor="#7dd3fc" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M0 0H260V150H0Z" fill={`url(#${gradId})`} />
      {/* Curved organic dendritic frost fronds */}
      <g stroke="currentColor" strokeLinecap="round" className="text-sky-500/65 dark:text-sky-100/75">
        <path d="M0 0Q88 6 204 20" strokeWidth="1.05" strokeOpacity="0.52" />
        <path d="M0 0Q74 22 174 52" strokeWidth="1.15" strokeOpacity="0.62" />
        <path d="M0 0Q58 38 134 86" strokeWidth="1.05" strokeOpacity="0.54" />
        <path d="M0 0Q38 56 84 114" strokeWidth="0.9" strokeOpacity="0.44" />
        <path d="M0 0Q16 62 34 128" strokeWidth="0.8" strokeOpacity="0.36" />
        {/* Delicate ice fern sub-branches */}
        <path d="M52 5L74 22M84 8L106 27M124 12L144 30M156 16L172 32" strokeWidth="0.68" strokeOpacity="0.48" />
        <path d="M44 13L56 36M76 23L88 47M106 33L118 58M136 42L146 66" strokeWidth="0.72" strokeOpacity="0.5" />
        <path d="M36 25L62 29M68 45L94 49M96 65L124 68" strokeWidth="0.62" strokeOpacity="0.44" />
        <path d="M26 39L32 64M50 74L54 98M22 86L44 96" strokeWidth="0.6" strokeOpacity="0.4" />
        {/* Organic crystal webbing */}
        <path d="M18 14L40 4L58 26L44 46L16 42" strokeWidth="0.52" strokeOpacity="0.38" />
        <path d="M62 14L86 40L72 68L42 66" strokeWidth="0.48" strokeOpacity="0.34" />
        <path d="M104 22L134 48L116 80" strokeWidth="0.45" strokeOpacity="0.28" />
      </g>
      <g fill="currentColor" className="text-white">
        <circle cx="16" cy="12" r="1.4" fillOpacity="0.9" />
        <circle cx="42" cy="18" r="1.1" fillOpacity="0.8" />
        <circle cx="28" cy="34" r="1.25" fillOpacity="0.74" />
        <circle cx="68" cy="24" r="1" fillOpacity="0.65" />
        <circle cx="98" cy="15" r="1.1" fillOpacity="0.6" />
        <circle cx="84" cy="48" r="0.95" fillOpacity="0.55" />
        <circle cx="124" cy="32" r="1" fillOpacity="0.48" />
        <circle cx="52" cy="64" r="0.9" fillOpacity="0.48" />
        <circle cx="146" cy="18" r="0.85" fillOpacity="0.4" />
        <circle cx="166" cy="36" r="0.8" fillOpacity="0.32" />
      </g>
    </svg>
  </div>
);

const OUTER_SNOW_FLAKES = [
  { left: '1.1%', size: 13, delay: '0s', dur: '17s', crystal: true },
  { left: '3.6%', size: 4, delay: '3.5s', dur: '20s', crystal: false },
  { left: '5.8%', size: 10, delay: '7.5s', dur: '19s', crystal: true },
  { left: '2.2%', size: 3.5, delay: '11s', dur: '23s', crystal: false },
  { right: '1.3%', size: 12, delay: '2s', dur: '18s', crystal: true },
  { right: '3.9%', size: 4, delay: '6s', dur: '21s', crystal: false },
  { right: '6.2%', size: 10, delay: '10s', dur: '16s', crystal: true },
  { right: '2.4%', size: 3.5, delay: '13.5s', dur: '24s', crystal: false },
];

const OUTER_PETALS = [
  { left: '1.5%', size: 10, delay: '0s', dur: '19s' },
  { left: '4.5%', size: 8, delay: '5.5s', dur: '23s' },
  { left: '6.8%', size: 9, delay: '11s', dur: '21s' },
  { right: '1.6%', size: 10, delay: '2.5s', dur: '20s' },
  { right: '4.2%', size: 8, delay: '8s', dur: '24s' },
  { right: '6.6%', size: 9, delay: '13.5s', dur: '22s' },
];

/**
 * Purely decorative, zero-interaction edge atmosphere overlay scoped strictly to /work.
 * Every visual element dissolves seamlessly into the workspace edges with zero hard box seams.
 */
export const WorkAtmosphereLayer: React.FC<WorkAtmosphereLayerProps> = ({ atmosphere }) => {
  if (atmosphere === 'none') return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-[5] overflow-hidden"
    >
      {/* 1. Winter Frost */}
      {atmosphere === 'winter' && (
        <>
          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sky-200/75 via-white/70 to-sky-200/75 dark:from-sky-300/40 dark:via-white/35 dark:to-sky-300/40" />
          <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-sky-300/12 dark:from-sky-200/8 to-transparent" />

          <FrostCornerWeb
            gradId="workAtmoFrostTopL"
            className="absolute top-0 left-0 w-44 md:w-56 opacity-65 dark:opacity-50"
          />
          <FrostCornerWeb
            gradId="workAtmoFrostTopR"
            mirror
            className="absolute top-0 right-0 w-44 md:w-56 opacity-65 dark:opacity-50"
          />

          {OUTER_SNOW_FLAKES.map((flake, i) =>
            flake.crystal ? (
              <SnowflakeCrystal
                key={i}
                size={flake.size}
                className="work-atmo-snow absolute -top-5 text-sky-400/75 dark:text-sky-100/75"
                style={{
                  left: flake.left,
                  right: flake.right,
                  animationDelay: flake.delay,
                  animationDuration: flake.dur,
                  opacity: 0,
                }}
              />
            ) : (
              <span
                key={i}
                className="work-atmo-snow absolute -top-3 rounded-full bg-sky-300/80 dark:bg-white/80"
                style={{
                  left: flake.left,
                  right: flake.right,
                  width: flake.size,
                  height: flake.size,
                  animationDelay: flake.delay,
                  animationDuration: flake.dur,
                  opacity: 0,
                }}
              />
            )
          )}
        </>
      )}

      {/* 2. Aurora */}
      {atmosphere === 'aurora' && (
        <>
          <div className="work-atmo-aurora absolute -top-14 inset-x-[-10%] h-36 rounded-full bg-gradient-to-r from-emerald-400/18 via-cyan-400/16 to-violet-500/18 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400/55 via-cyan-400/55 to-transparent" />
          <span className="work-atmo-twinkle absolute top-3 left-[12%] w-1 h-1 rounded-full bg-emerald-400/75 dark:bg-emerald-200/85" />
          <span className="work-atmo-twinkle absolute top-5 right-[15%] w-1 h-1 rounded-full bg-cyan-400/75 dark:bg-cyan-200/85" style={{ animationDelay: '1.8s' }} />
          <span className="work-atmo-twinkle absolute top-2 right-[32%] w-0.5 h-0.5 rounded-full bg-violet-400/75 dark:bg-violet-200/85" style={{ animationDelay: '3s' }} />
        </>
      )}

      {/* 3. Cosmic */}
      {atmosphere === 'cosmic' && (
        <>
          <div className="absolute -top-16 -right-12 w-64 h-48 rounded-full bg-violet-500/14 dark:bg-violet-500/12 blur-3xl" />
          <svg
            viewBox="0 0 180 90"
            fill="none"
            className="absolute top-0 right-0 w-48 opacity-40 dark:opacity-50 text-violet-600 dark:text-violet-200"
          >
            <path d="M18 18L56 32L96 14L142 36L168 12" stroke="currentColor" strokeWidth="0.6" strokeOpacity="0.5" />
            <path d="M56 32L74 62L120 56L142 36" stroke="currentColor" strokeWidth="0.6" strokeOpacity="0.35" />
            <circle cx="18" cy="18" r="1.5" fill="currentColor" className="work-atmo-twinkle" />
            <circle cx="56" cy="32" r="2" fill="currentColor" />
            <circle cx="96" cy="14" r="1.4" fill="currentColor" className="work-atmo-twinkle" style={{ animationDelay: '1.5s' }} />
            <circle cx="142" cy="36" r="1.8" fill="currentColor" />
            <circle cx="74" cy="62" r="1.3" fill="currentColor" className="work-atmo-twinkle" style={{ animationDelay: '2.6s' }} />
            <circle cx="120" cy="56" r="1.4" fill="currentColor" />
          </svg>
        </>
      )}

      {/* 4. Ramadan Nights */}
      {atmosphere === 'ramadan' && (
        <>
          <div className="absolute -top-12 -left-12 w-56 h-56 rounded-full bg-amber-400/14 dark:bg-amber-400/9 blur-3xl" />
          <div className="absolute -top-12 -right-12 w-56 h-56 rounded-full bg-amber-400/14 dark:bg-amber-400/9 blur-3xl" />

          <div className="work-atmo-sway absolute top-0 left-3 md:left-6 opacity-70 dark:opacity-60">
            <svg width="28" height="62" viewBox="0 0 28 62" fill="none">
              <defs>
                <radialGradient id="workAtmoLanternGlow" cx="0.5" cy="0.5" r="0.5">
                  <stop stopColor="#fbbf24" stopOpacity="0.7" />
                  <stop offset="1" stopColor="#fbbf24" stopOpacity="0" />
                </radialGradient>
              </defs>
              <line x1="14" y1="0" x2="14" y2="16" stroke="#b97a20" strokeWidth="1" />
              <circle cx="14" cy="30" r="11" fill="url(#workAtmoLanternGlow)" className="work-atmo-twinkle" />
              <path d="M9.5 16H18.5L21 20.5H7L9.5 16Z" stroke="#b97a20" strokeWidth="1.15" fill="#d97706" fillOpacity="0.24" />
              <path d="M7 20.5L5.5 35L14 43L22.5 35L21 20.5H7Z" stroke="#b97a20" strokeWidth="1.15" fill="#fbbf24" fillOpacity="0.22" />
              <line x1="14" y1="20.5" x2="14" y2="43" stroke="#b97a20" strokeWidth="0.7" strokeOpacity="0.55" />
              <line x1="14" y1="43" x2="14" y2="52" stroke="#b97a20" strokeWidth="1" />
              <circle cx="14" cy="53.5" r="1.6" fill="#b97a20" />
            </svg>
          </div>

          <div
            className="work-atmo-sway absolute top-0 right-4 md:right-8 opacity-70 dark:opacity-60"
            style={{ animationDelay: '1.6s' }}
          >
            <svg width="34" height="56" viewBox="0 0 34 56" fill="none">
              <line x1="17" y1="0" x2="17" y2="14" stroke="#b97a20" strokeWidth="1" />
              <path
                d="M20.5 16A10.5 10.5 0 1 0 25.5 32A8 8 0 1 1 20.5 16Z"
                stroke="#b97a20"
                strokeWidth="1.2"
                fill="#fbbf24"
                fillOpacity="0.22"
              />
              <circle cx="25" cy="20" r="1.7" fill="#f59e0b" fillOpacity="0.68" className="work-atmo-twinkle" />
              <circle cx="12" cy="41" r="1.2" fill="#d97706" fillOpacity="0.5" className="work-atmo-twinkle" />
            </svg>
          </div>
        </>
      )}

      {/* 5. Match Day / Championship */}
      {atmosphere === 'championship' && (
        <>
          <div className="absolute -top-16 -left-10 w-64 h-48 rounded-full bg-emerald-400/13 dark:bg-emerald-400/11 blur-3xl" />
          <div className="absolute -top-16 -right-10 w-64 h-48 rounded-full bg-amber-300/15 dark:bg-amber-300/9 blur-3xl" />
          <div className="absolute top-0.5 left-[14%] w-1 h-1 rounded-full bg-amber-500/55 work-atmo-twinkle" />
          <div className="absolute top-1 right-[18%] w-1 h-1 rounded-full bg-emerald-500/55 work-atmo-twinkle" style={{ animationDelay: '1.4s' }} />
          <div className="absolute top-0.5 left-[74%] w-1 h-1 rounded-full bg-amber-400/55 work-atmo-twinkle" style={{ animationDelay: '2.5s' }} />
        </>
      )}

      {/* 6. Tactical HUD */}
      {atmosphere === 'tactical' && (
        <>
          <div className="absolute inset-x-0 top-0 h-[1.5px] overflow-hidden">
            <div className="work-atmo-hud-sweep h-full w-1/3 bg-gradient-to-r from-transparent via-[var(--cu-accent)] to-transparent opacity-65" />
          </div>
          <div className="absolute top-1.5 left-1.5 w-3.5 h-3.5 border-t-[1.5px] border-l-[1.5px] border-[var(--cu-accent)] opacity-60" />
          <div className="absolute top-1.5 right-1.5 w-3.5 h-3.5 border-t-[1.5px] border-r-[1.5px] border-[var(--cu-accent)] opacity-60" />
          <div className="absolute bottom-1.5 left-1.5 w-3.5 h-3.5 border-b-[1.5px] border-l-[1.5px] border-[var(--cu-accent)] opacity-60" />
          <div className="absolute bottom-1.5 right-1.5 w-3.5 h-3.5 border-b-[1.5px] border-r-[1.5px] border-[var(--cu-accent)] opacity-60" />
        </>
      )}

      {/* 7. Botanical */}
      {atmosphere === 'botanical' && (
        <>
          <svg
            viewBox="0 0 180 120"
            fill="none"
            className="absolute top-0 right-0 w-44 md:w-56 opacity-[0.16] dark:opacity-[0.17] text-emerald-700 dark:text-emerald-300"
          >
            <path d="M180 10C140 22 110 40 72 64" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M142 26C136 16 146 6 156 12C156 22 149 28 142 26Z" fill="currentColor" fillOpacity="0.45" />
            <path d="M122 36C112 28 102 36 108 46C118 46 124 41 122 36Z" fill="currentColor" fillOpacity="0.4" />
            <path d="M98 48C92 38 102 28 110 35C110 44 104 49 98 48Z" fill="currentColor" fillOpacity="0.35" />
            <path d="M78 60C68 54 62 63 70 70C78 68 82 64 78 60Z" fill="currentColor" fillOpacity="0.35" />
          </svg>
          {OUTER_PETALS.map((petal, i) => (
            <svg
              key={i}
              viewBox="0 0 12 12"
              className="work-atmo-drift absolute -top-5 text-emerald-600/55 dark:text-emerald-300/45"
              style={{
                left: petal.left,
                right: petal.right,
                width: petal.size,
                height: petal.size,
                animationDelay: petal.delay,
                animationDuration: petal.dur,
                opacity: 0,
              }}
            >
              <path d="M1 11C2 4 6 1 11 1C11 6 8 10 1 11Z" fill="currentColor" />
            </svg>
          ))}
        </>
      )}
    </div>
  );
};

/**
 * Seamless illustrated corner artwork tucked into the empty bottom space of WorkHierarchySidebar.
 * Uses a multi-stop vertical alpha fade mask so there is NEVER a hard horizontal line/box edge.
 */
export const WorkSidebarCornerArt: React.FC<WorkSidebarCornerArtProps> = ({
  atmosphere,
  dir = 'ltr',
}) => {
  if (atmosphere === 'none') return null;
  const flipClass = dir === 'rtl' ? '-scale-x-100' : '';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute bottom-0 inset-x-0 h-64 overflow-hidden z-0 ${flipClass}`}
      style={{
        maskImage:
          'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.9) 34%, rgba(0,0,0,0.38) 68%, rgba(0,0,0,0) 100%)',
        WebkitMaskImage:
          'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.9) 34%, rgba(0,0,0,0.38) 68%, rgba(0,0,0,0) 100%)',
      }}
    >
      {/* Winter: Layered shaded snowdrifts + organic fractal frost fronds + faceted snowflakes & glowing bokeh */}
      {atmosphere === 'winter' && (
        <div className="relative w-full h-full">
          <svg
            viewBox="0 0 252 256"
            preserveAspectRatio="xMinYMax slice"
            fill="none"
            className="w-full h-full block"
          >
            <defs>
              <radialGradient
                id="workSideAtmoFrostBloom"
                cx="0"
                cy="1"
                r="1"
                gradientUnits="userSpaceOnUse"
                gradientTransform="translate(-10 256) rotate(-36) scale(210 175)"
              >
                <stop stopColor="#e0f2fe" stopOpacity="0.65" />
                <stop offset="0.35" stopColor="#7dd3fc" stopOpacity="0.28" />
                <stop offset="0.68" stopColor="#38bdf8" stopOpacity="0.06" />
                <stop offset="1" stopColor="#38bdf8" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="workSideAtmoSnowBack" x1="0" y1="190" x2="0" y2="256" gradientUnits="userSpaceOnUse">
                <stop stopColor="#bae6fd" stopOpacity="0.48" />
                <stop offset="1" stopColor="#e0f2fe" stopOpacity="0.16" />
              </linearGradient>
              <linearGradient id="workSideAtmoSnowFront" x1="0" y1="205" x2="0" y2="256" gradientUnits="userSpaceOnUse">
                <stop stopColor="#ffffff" stopOpacity="0.82" />
                <stop offset="1" stopColor="#bae6fd" stopOpacity="0.36" />
              </linearGradient>
            </defs>

            {/* Soft radial frost atmosphere that fades cleanly to 0 before edges */}
            <rect x="0" y="0" width="252" height="256" fill="url(#workSideAtmoFrostBloom)" />

            {/* Softly shaded layered snowdrifts */}
            <path
              d="M0 256V208C32 194 64 200 100 218C136 234 176 226 252 248V256H0Z"
              fill="url(#workSideAtmoSnowBack)"
            />
            <path
              d="M0 256V224C28 214 66 224 108 236C146 246 184 240 232 256H0Z"
              fill="url(#workSideAtmoSnowFront)"
            />

            {/* Organic curved window-frost fronds radiating from bottom-left */}
            <g stroke="currentColor" strokeLinecap="round" className="text-sky-500/55 dark:text-sky-100/65">
              <path d="M0 256Q14 196 36 122" strokeWidth="1.25" strokeOpacity="0.58" />
              <path d="M0 256Q38 198 94 134" strokeWidth="1.3" strokeOpacity="0.64" />
              <path d="M0 256Q68 210 152 164" strokeWidth="1.1" strokeOpacity="0.52" />
              <path d="M0 256Q98 228 196 208" strokeWidth="0.9" strokeOpacity="0.4" />
              {/* Feathered ice barbs */}
              <path d="M12 206L34 194M20 176L44 166M28 148L48 142" strokeWidth="0.8" strokeOpacity="0.46" />
              <path d="M36 202L52 174M56 178L72 154M76 154L92 166M68 166L92 158" strokeWidth="0.78" strokeOpacity="0.48" />
              <path d="M62 214L86 190M94 196L120 176M126 178L142 188M104 226L134 206" strokeWidth="0.7" strokeOpacity="0.4" />
            </g>

            {/* Soft snow bokeh particles */}
            <g fill="currentColor" className="text-white dark:text-sky-100">
              <circle cx="18" cy="198" r="3" fillOpacity="0.45" />
              <circle cx="62" cy="166" r="2.2" fillOpacity="0.4" />
              <circle cx="114" cy="152" r="1.8" fillOpacity="0.34" />
              <circle cx="148" cy="194" r="2.4" fillOpacity="0.32" />
              <circle cx="176" cy="176" r="1.6" fillOpacity="0.28" />
              <circle cx="38" cy="112" r="1.8" fillOpacity="0.3" />
              <circle cx="88" cy="108" r="1.5" fillOpacity="0.24" />
              <circle cx="132" cy="128" r="1.3" fillOpacity="0.22" />
            </g>
          </svg>

          {/* Floating faceted crystalline snowflakes rising gently out of the frost */}
          <SnowflakeCrystal
            size={28}
            className="work-atmo-corner-float absolute bottom-10 left-6 text-sky-500/75 dark:text-sky-100/80 drop-shadow-sm"
          />
          <SnowflakeCrystal
            size={18}
            className="work-atmo-corner-float absolute bottom-24 left-20 text-sky-400/65 dark:text-sky-100/65"
            style={{ animationDelay: '1.8s' }}
          />
          <SnowflakeCrystal
            size={13}
            className="work-atmo-corner-float absolute bottom-12 left-32 text-sky-400/55 dark:text-white/55"
            style={{ animationDelay: '3.4s' }}
          />
        </div>
      )}

      {/* Aurora: Glowing undulating curtains behind layered alpine pine & mountain silhouettes */}
      {atmosphere === 'aurora' && (
        <div className="relative w-full h-full">
          <svg
            viewBox="0 0 252 256"
            preserveAspectRatio="xMinYMax slice"
            fill="none"
            className="w-full h-full block"
          >
            <defs>
              <linearGradient id="workSideAtmoAuroraGlow" x1="0" y1="70" x2="252" y2="195" gradientUnits="userSpaceOnUse">
                <stop stopColor="#8b5cf6" stopOpacity="0.16" />
                <stop offset="0.32" stopColor="#06b6d4" stopOpacity="0.36" />
                <stop offset="0.62" stopColor="#10b981" stopOpacity="0.48" />
                <stop offset="1" stopColor="#10b981" stopOpacity="0.12" />
              </linearGradient>
              <linearGradient id="workSideAtmoAuroraFade" x1="126" y1="52" x2="126" y2="232" gradientUnits="userSpaceOnUse">
                <stop stopColor="#34d399" stopOpacity="0.36" />
                <stop offset="0.45" stopColor="#22d3ee" stopOpacity="0.24" />
                <stop offset="1" stopColor="#06b6d4" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="workSideAtmoMountain1" x1="0" y1="138" x2="0" y2="256" gradientUnits="userSpaceOnUse">
                <stop stopColor="#0f766e" stopOpacity="0.46" />
                <stop offset="1" stopColor="#0f766e" stopOpacity="0.14" />
              </linearGradient>
              <linearGradient id="workSideAtmoMountain2" x1="0" y1="182" x2="0" y2="256" gradientUnits="userSpaceOnUse">
                <stop stopColor="#115e59" stopOpacity="0.62" />
                <stop offset="1" stopColor="#134e4a" stopOpacity="0.24" />
              </linearGradient>
            </defs>
            {/* Glowing aurora curtains extending fully beneath mountains to eliminate horizontal seam */}
            <path
              className="work-atmo-aurora"
              d="M-12 162C36 140 78 72 134 62C184 54 214 108 264 132V256H-12V162Z"
              fill="url(#workSideAtmoAuroraFade)"
            />
            <path
              className="work-atmo-aurora"
              d="M-12 182C42 150 92 98 148 86C194 76 226 118 264 146V256H-12V182Z"
              fill="url(#workSideAtmoAuroraGlow)"
              style={{ animationDelay: '1.4s' }}
            />
            {/* Opaque sidebar-toned occlusion base so aurora sits strictly behind the mountain ridge */}
            <path
              d="M0 256V184L36 148L72 182L116 138L164 188L208 160L252 198V256H0Z"
              fill="var(--cu-bg-sidebar)"
            />
            {/* Layered alpine peaks */}
            <path
              d="M0 256V184L36 148L72 182L116 138L164 188L208 160L252 198V256H0Z"
              fill="url(#workSideAtmoMountain1)"
            />
            {/* Snow-capped ridge highlights */}
            <path d="M116 138L128 156L114 152L104 158Z" fill="#ffffff" fillOpacity="0.35" />
            <path d="M36 148L46 164L34 160L26 166Z" fill="#ffffff" fillOpacity="0.28" />
            <path
              d="M0 256V210L48 182L94 214L144 188L202 222L252 206V256H0Z"
              fill="url(#workSideAtmoMountain2)"
            />
          </svg>
          <span className="work-atmo-twinkle absolute top-16 left-10 w-1.5 h-1.5 rounded-full bg-emerald-300/80" />
          <span className="work-atmo-twinkle absolute top-12 left-28 w-1 h-1 rounded-full bg-cyan-200/85" style={{ animationDelay: '2.1s' }} />
        </div>
      )}

      {/* Cosmic: Shaded Saturn planet with split ring, nebula haze & crisp constellation */}
      {atmosphere === 'cosmic' && (
        <div className="relative w-full h-full">
          <svg
            viewBox="0 0 252 256"
            preserveAspectRatio="xMinYMax slice"
            fill="none"
            className="w-full h-full block"
          >
            <defs>
              <radialGradient
                id="workSideAtmoNebula"
                cx="0.22"
                cy="0.82"
                r="0.7"
              >
                <stop stopColor="#8b5cf6" stopOpacity="0.34" />
                <stop offset="0.55" stopColor="#6366f1" stopOpacity="0.1" />
                <stop offset="1" stopColor="#6366f1" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="workSideAtmoPlanet" cx="0.35" cy="0.3" r="0.75">
                <stop stopColor="#c4b5fd" stopOpacity="0.85" />
                <stop offset="0.5" stopColor="#7c3aed" stopOpacity="0.6" />
                <stop offset="1" stopColor="#312e81" stopOpacity="0.72" />
              </radialGradient>
            </defs>
            <rect x="0" y="0" width="252" height="256" fill="url(#workSideAtmoNebula)" />
            {/* Dotted orbit arc */}
            <circle cx="48" cy="204" r="78" stroke="#8b5cf6" strokeWidth="0.8" strokeDasharray="3 6" strokeOpacity="0.32" />
            {/* Back Saturn ring */}
            <path
              d="M4 218A52 13 -22 0 1 92 190"
              stroke="#a78bfa"
              strokeWidth="4.5"
              strokeOpacity="0.3"
            />
            {/* Shaded Planet sphere */}
            <circle cx="48" cy="204" r="28" fill="url(#workSideAtmoPlanet)" />
            {/* Front Saturn ring */}
            <path
              d="M92 190A52 13 -22 0 1 4 218"
              stroke="#ddd6fe"
              strokeWidth="2.8"
              strokeOpacity="0.62"
            />
            {/* Subtle constellation */}
            <g className="text-violet-500/60 dark:text-violet-200/70">
              <path d="M98 148L136 130L170 154L206 124" stroke="currentColor" strokeWidth="0.75" strokeOpacity="0.45" />
              <circle cx="98" cy="148" r="2" fill="currentColor" className="work-atmo-twinkle" />
              <circle cx="136" cy="130" r="1.4" fill="currentColor" />
              <circle cx="170" cy="154" r="1.8" fill="currentColor" className="work-atmo-twinkle" style={{ animationDelay: '1.8s' }} />
              <circle cx="206" cy="124" r="1.5" fill="currentColor" />
            </g>
          </svg>
        </div>
      )}

      {/* Ramadan: Ornate shaded lantern + warm candle glow + arabesque star filigree & crescent */}
      {atmosphere === 'ramadan' && (
        <div className="relative w-full h-full">
          <svg
            viewBox="0 0 252 256"
            preserveAspectRatio="xMinYMax slice"
            fill="none"
            className="w-full h-full block"
          >
            <defs>
              <radialGradient id="workSideAtmoRamadanGlow" cx="0.22" cy="0.82" r="0.68">
                <stop stopColor="#fbbf24" stopOpacity="0.34" />
                <stop offset="0.55" stopColor="#d97706" stopOpacity="0.1" />
                <stop offset="1" stopColor="#d97706" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect x="0" y="0" width="252" height="256" fill="url(#workSideAtmoRamadanGlow)" />
            {/* Layered geometric arabesque star filigree */}
            <g className="text-amber-600/45 dark:text-amber-300/45" stroke="currentColor">
              <rect x="14" y="176" width="58" height="58" strokeWidth="1.15" />
              <rect x="14" y="176" width="58" height="58" transform="rotate(45 43 205)" strokeWidth="1.15" />
              <circle cx="43" cy="205" r="17" strokeWidth="0.95" />
              <circle cx="43" cy="205" r="6" fill="currentColor" fillOpacity="0.22" />
            </g>
            {/* Golden crescent rising cleanly above filigree */}
            <path
              d="M114 146A16 16 0 1 0 132 162A12.2 12.2 0 1 1 114 146Z"
              fill="#fbbf24"
              fillOpacity="0.34"
              stroke="#b97a20"
              strokeWidth="1.2"
            />
            <circle cx="132" cy="146" r="2" fill="#f59e0b" className="work-atmo-twinkle" />
            <circle cx="78" cy="128" r="1.4" fill="#d97706" className="work-atmo-twinkle" style={{ animationDelay: '1.6s' }} />
            <circle cx="164" cy="196" r="1.5" fill="#fbbf24" className="work-atmo-twinkle" style={{ animationDelay: '2.7s' }} />
          </svg>
        </div>
      )}

      {/* Championship / Match Day: Shaded metallic trophy cup + faceted football + stadium arcs */}
      {atmosphere === 'championship' && (
        <div className="relative w-full h-full">
          <svg
            viewBox="0 0 252 256"
            preserveAspectRatio="xMinYMax slice"
            fill="none"
            className="w-full h-full block"
          >
            <defs>
              <radialGradient id="workSideAtmoChampGlow" cx="0.2" cy="0.86" r="0.66">
                <stop stopColor="#10b981" stopOpacity="0.28" />
                <stop offset="0.6" stopColor="#fbbf24" stopOpacity="0.08" />
                <stop offset="1" stopColor="#fbbf24" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="workSideAtmoGold" x1="36" y1="162" x2="78" y2="218" gradientUnits="userSpaceOnUse">
                <stop stopColor="#fde68a" stopOpacity="0.85" />
                <stop offset="0.55" stopColor="#d97706" stopOpacity="0.6" />
                <stop offset="1" stopColor="#92400e" stopOpacity="0.45" />
              </linearGradient>
            </defs>
            <rect x="0" y="0" width="252" height="256" fill="url(#workSideAtmoChampGlow)" />
            <path d="M0 256V156A100 100 0 0 1 100 256H0Z" stroke="#059669" strokeWidth="1" strokeOpacity="0.26" />
            <path d="M0 256V190A66 66 0 0 1 66 256H0Z" stroke="#059669" strokeWidth="1" strokeOpacity="0.34" />
            {/* Contoured Golden Trophy */}
            <path d="M36 168H72V190C72 203 63 210 54 210C45 210 36 203 36 190V168Z" fill="url(#workSideAtmoGold)" stroke="#92400e" strokeWidth="1.2" />
            <path d="M36 176H27C27 187 31 193 36 194M72 176H81C81 187 77 193 72 194" stroke="#b45309" strokeWidth="1.3" />
            <path d="M54 210V226M42 226H66M38 232H70" stroke="#92400e" strokeWidth="1.6" strokeLinecap="round" />
            {/* Faceted Football */}
            <circle cx="110" cy="222" r="14" fill="#ffffff" fillOpacity="0.72" stroke="#334155" strokeWidth="1.15" />
            <polygon points="110,214 116,219 114,226 106,226 104,219" fill="#334155" fillOpacity="0.65" />
          </svg>
        </div>
      )}

      {/* Tactical HUD: Precision radar sweep with degree ticks & telemetry nodes */}
      {atmosphere === 'tactical' && (
        <div className="relative w-full h-full">
          <svg
            viewBox="0 0 252 256"
            preserveAspectRatio="xMinYMax slice"
            fill="none"
            className="w-full h-full block text-[var(--cu-accent)]"
          >
            <defs>
              <radialGradient id="workSideAtmoRadar" cx="0" cy="1" r="0.85">
                <stop stopColor="currentColor" stopOpacity="0.22" />
                <stop offset="0.65" stopColor="currentColor" stopOpacity="0.04" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="0" cy="256" r="160" fill="url(#workSideAtmoRadar)" />
            <circle cx="0" cy="256" r="64" stroke="currentColor" strokeWidth="1" strokeOpacity="0.4" />
            <circle cx="0" cy="256" r="102" stroke="currentColor" strokeWidth="0.9" strokeDasharray="4 5" strokeOpacity="0.34" />
            <circle cx="0" cy="256" r="142" stroke="currentColor" strokeWidth="0.75" strokeOpacity="0.2" />
            <path d="M0 256L116 140" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.35" />
            <path d="M18 228H46L58 216H88" stroke="currentColor" strokeWidth="1" strokeOpacity="0.48" />
            <circle cx="88" cy="216" r="2.2" fill="currentColor" fillOpacity="0.65" className="work-atmo-twinkle" />
            {[16, 28, 40, 52].map((x) =>
              [192, 204, 216, 228].map((y) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="1.05" fill="currentColor" fillOpacity="0.28" />
              ))
            )}
          </svg>
        </div>
      )}

      {/* Botanical: Layered eucalyptus stems & translucent veined leaves */}
      {atmosphere === 'botanical' && (
        <div className="relative w-full h-full">
          <svg
            viewBox="0 0 252 256"
            preserveAspectRatio="xMinYMax slice"
            fill="none"
            className="w-full h-full block text-emerald-700/55 dark:text-emerald-300/50"
          >
            <defs>
              <radialGradient id="workSideAtmoBotGlow" cx="0.18" cy="0.86" r="0.68">
                <stop stopColor="#10b981" stopOpacity="0.22" />
                <stop offset="1" stopColor="#10b981" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect x="0" y="0" width="252" height="256" fill="url(#workSideAtmoBotGlow)" />
            <path d="M0 256C28 206 58 164 106 124" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M0 256C48 226 98 212 156 206" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeOpacity="0.72" />
            <path d="M24 214C16 192 34 180 46 194C44 208 34 216 24 214Z" fill="currentColor" fillOpacity="0.34" />
            <path d="M54 178C50 156 70 148 80 162C74 176 62 182 54 178Z" fill="currentColor" fillOpacity="0.28" />
            <path d="M84 146C86 124 104 120 112 134C104 146 92 150 84 146Z" fill="currentColor" fillOpacity="0.24" />
            <path d="M68 224C70 206 88 204 94 218C84 226 74 228 68 224Z" fill="currentColor" fillOpacity="0.3" />
            <path d="M112 214C116 196 134 196 140 208C130 218 118 218 112 214Z" fill="currentColor" fillOpacity="0.24" />
          </svg>
        </div>
      )}
    </div>
  );
};
