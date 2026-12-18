import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalShell } from './ModalShell';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-2 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
          compact
            ? 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            : 'bg-indigo-600 px-4 py-2.5 text-sm text-white hover:bg-indigo-700'
        }`}
      >
        <Download className="w-4 h-4" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Smartphone className="w-4 h-4" />
          Install on iPhone
        </button>

        {showIOSGuide && (
          <ModalShell
            onClose={() => setShowIOSGuide(false)}
            title="Install on iPhone / iPad"
            closeAriaLabel="Close instructions"
            maxWidthClass="sm:max-w-sm"
            footer={
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 min-h-[44px]"
              >
                Got it
              </button>
            }
          >
            <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal pl-5">
              <li>Tap the <strong>Share</strong> icon in Safari&apos;s bottom toolbar.</li>
              <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> to use ShopLease offline like a native app.</li>
            </ol>
          </ModalShell>
        )}
      </>
    );
  }

  return null;
};
