import React from 'react';

interface CircularTimerProps {
  timeLeft: number;
  totalTime: number;
  size?: number;
  strokeWidth?: number;
  readyCountdown?: number | null;
  isPaused?: boolean;
  label?: string;
  isWarning?: boolean;
  onClick?: () => void;
}

export const CircularTimer: React.FC<CircularTimerProps> = ({
  timeLeft,
  totalTime,
  size = 104,
  strokeWidth = 6.5,
  readyCountdown = null,
  isPaused = false,
  label = 'ثانية',
  isWarning = false,
  onClick,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const effectiveTotal = Math.max(totalTime > 0 ? totalTime : 60, timeLeft);
  const progress = Math.max(0, Math.min(1, timeLeft / effectiveTotal));
  const dashoffset = circumference * (1 - progress);

  // Format time display
  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const formattedTime = mins > 0 
    ? `${mins}:${secs.toString().padStart(2, '0')}` 
    : secs.toString();

  const isCountingReady = readyCountdown !== null && readyCountdown > 0;

  return (
    <div 
      onClick={onClick}
      className={`relative inline-flex items-center justify-center select-none ${onClick ? 'cursor-pointer' : ''}`}
      style={{ width: size, height: size }}
      title={isPaused ? 'مؤقت متوقف مؤقتاً' : `المتبقي: ${timeLeft} ثانية`}
    >
      <svg
        width={size}
        height={size}
        className="transform -rotate-90 origin-center"
      >
        <defs>
          <linearGradient id="timerGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style={{ stopColor: isWarning ? 'var(--warning-base)' : 'var(--space-primary)' }} />
            <stop offset="100%" style={{ stopColor: isWarning ? 'var(--warning-text)' : 'var(--success-base)' }} />
          </linearGradient>
        </defs>

        {/* Background Track Circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          style={{ stroke: 'var(--border-default)' }}
          strokeWidth={strokeWidth}
        />

        {/* Animated Progress Ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#timerGradient)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={isCountingReady ? 0 : dashoffset}
          className="transition-all duration-300 ease-linear"
        />
      </svg>

      {/* Center Display */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        {isCountingReady ? (
          <div className="flex flex-col items-center justify-center animate-in zoom-in-50 duration-200">
            <span className="text-4xl sm:text-5xl font-black font-mono text-space-text">
              {readyCountdown}
            </span>
            <span className="text-[10px] text-space-text/80 font-bold uppercase tracking-wider">
              استعد
            </span>
          </div>
        ) : readyCountdown === 0 ? (
          <div className="flex flex-col items-center justify-center animate-in zoom-in duration-150">
            <span className="text-2xl sm:text-3xl font-black text-success-text">
              انطلق!
            </span>
          </div>
        ) : (
          <>
            <span className={`font-black font-mono tracking-tight leading-none ${
              mins > 0 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
            } ${isWarning ? 'text-warning-text' : 'text-space-text'}`}>
              {formattedTime}
            </span>
            {label && (
              <span className="text-[10px] text-text-muted font-semibold mt-0.5">
                {label}
              </span>
            )}
            {isPaused && (
              <span className="text-[9px] text-warning-text font-bold bg-warning-soft border border-warning-border px-1.5 py-0.5 rounded mt-0.5 animate-pulse">
                إيقاف مؤقت
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};
