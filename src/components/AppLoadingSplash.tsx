import React from 'react';
import appIconImg from '../assets/images/shoplease_icon.png';

interface AppLoadingSplashProps {
  progress?: number;
  stage?: string;
}

export const AppLoadingSplash: React.FC<AppLoadingSplashProps> = ({
  progress = 20,
  stage = 'Loading workspace…',
}) => {
  const clamped = Math.max(8, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={stage}
      className="min-h-dvh w-full bg-white text-slate-900 p-safe-6 flex flex-col items-center justify-center select-none"
    >
      <div className="w-full max-w-xs flex flex-col items-center text-center gap-6">
        {/* App Emblem */}
        <div className="relative flex items-center justify-center">
          <div className="absolute -inset-3 rounded-3xl bg-indigo-500/10 blur-xl" />
          <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-indigo-900 shadow-lg ring-1 ring-slate-200/80">
            <img
              src={appIconImg}
              alt="ShopLease"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Title & Live Stage */}
        <div className="space-y-1.5 w-full">
          <h1 className="font-display font-bold text-xl tracking-tight text-slate-900">
            ShopLease
          </h1>
          <p className="text-sm font-medium text-slate-500 min-h-[20px]">
            {stage}
          </p>
        </div>

        {/* Sleek Linear Progress Track */}
        <div className="w-full space-y-2">
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden ring-1 ring-slate-200/70">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-rose-500 transition-[width] duration-300 ease-out"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400 px-0.5">
            <span>Syncing data</span>
            <span className="font-mono-num font-semibold text-indigo-600">{clamped}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
