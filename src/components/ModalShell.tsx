import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { acquireScrollLock } from '../utils/scrollLock';

export interface ModalShellProps {
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerRight?: React.ReactNode;
  subHeader?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
  closeDisabled?: boolean;
  closeAriaLabel?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const ModalShell: React.FC<ModalShellProps> = ({
  onClose,
  title,
  subtitle,
  headerRight,
  subHeader,
  footer,
  maxWidthClass = 'sm:max-w-lg',
  zIndexClass = 'z-50',
  closeDisabled = false,
  closeAriaLabel = 'Close modal',
  bodyClassName = '',
  children,
}) => {
  useEffect(() => {
    const releaseLock = acquireScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !closeDisabled) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, closeDisabled]);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (!closeDisabled) onClose();
      }}
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] modal-backdrop-safe animate-backdrop-in overscroll-none`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} modal-sheet-h flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-pop`}
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0 sm:hidden" />

        {(title !== undefined || headerRight !== undefined) && (
          <div className="shrink-0 px-5 sm:px-6 pt-3 pb-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              {typeof title === 'string' ? (
                <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100 truncate">
                  {title}
                </h2>
              ) : (
                title
              )}
              {subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerRight}
              <button
                type="button"
                disabled={closeDisabled}
                onClick={onClose}
                aria-label={closeAriaLabel}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {subHeader && <div className="shrink-0">{subHeader}</div>}

        <div
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 sm:py-5 ${
            footer ? '' : 'pb-safe-6 sm-pb-safe-6'
          } ${bodyClassName}`}
        >
          {children}
        </div>

        {footer && (
          <div className="shrink-0 px-5 sm:px-6 py-3.5 sm:py-4 pb-safe-5 sm-pb-safe-5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modalContent;
  }
  return createPortal(modalContent, document.body);
};
