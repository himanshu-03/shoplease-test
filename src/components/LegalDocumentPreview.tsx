import React, { useEffect, useMemo, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import type { Agreement, Building, LegalTemplate, Tenant } from '../types';
import { parseLegalDocumentBlocks, type TextRun } from '../utils/legalDocumentLayout';

export interface PreviewDocOption {
  id: string;
  name: string;
}

interface LegalDocumentPreviewProps {
  template: Pick<LegalTemplate, 'id' | 'name' | 'type'>;
  bodyText: string;
  building: Pick<Building, 'ownerProfile'>;
  tenant: Pick<Tenant, 'name' | 'type' | 'rep'>;
  agreement: Pick<Agreement, 'witnesses'>;
  maxHeightClass?: string;
  allowFullscreen?: boolean;
  allDocs?: PreviewDocOption[];
  onSelectDocId?: (id: string) => void;
}

const TENANT_SIGNATORY_ROLE: Record<Tenant['type'], string> = {
  individual: '',
  proprietorship: 'Proprietor',
  partnership: 'Partner',
  company: 'Authorized Signatory',
};

const renderRuns = (runs: TextRun[]) =>
  runs.map((run, idx) => {
    if (run.missing) {
      return (
        <mark key={idx} className="bg-amber-200 text-amber-950 px-1 rounded font-semibold">
          {run.text}
        </mark>
      );
    }
    if (run.bold) {
      return (
        <strong key={idx} className="font-bold text-black">
          {run.text}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{run.text}</React.Fragment>;
  });

export const LegalDocumentPreview: React.FC<LegalDocumentPreviewProps> = ({
  template,
  bodyText,
  building,
  tenant,
  agreement,
  maxHeightClass = '',
  allowFullscreen = true,
  allDocs,
  onSelectDocId,
}) => {
  const [fullscreen, setFullscreen] = useState(false);

  const blocks = useMemo(
    () =>
      parseLegalDocumentBlocks({
        template,
        bodyText,
        building,
        tenant,
      }),
    [template, bodyText, building, tenant]
  );

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);

  const w1 = agreement.witnesses[0] ?? { name: '', address: '' };
  const w2 = agreement.witnesses[1] ?? { name: '', address: '' };
  const ownerUpper = (building.ownerProfile.name || 'OWNER').toUpperCase();
  const role = tenant.type !== 'individual' ? TENANT_SIGNATORY_ROLE[tenant.type] : '';

  const documentPaperContent = (
    <div className="max-w-[68ch] mx-auto space-y-2.5">
      {blocks.map((blk, i) => {
        if (blk.type === 'spacer') {
          return <div key={i} className="h-1" />;
        }
        if (blk.type === 'title') {
          return (
            <div key={i} className="text-center pb-2">
              {blk.lines.map((line, li) => (
                <p
                  key={li}
                  className={`font-bold text-[13.5px] sm:text-[14.5px] tracking-wide ${
                    blk.underline ? 'underline underline-offset-4' : ''
                  }`}
                >
                  {line}
                </p>
              ))}
            </div>
          );
        }
        if (blk.type === 'conjunction') {
          return (
            <p
              key={i}
              className={`text-center py-0.5 ${blk.underline ? 'underline underline-offset-2' : ''}`}
            >
              {blk.text}
            </p>
          );
        }
        if (blk.type === 'heading') {
          return (
            <p
              key={i}
              className={`font-bold pt-1.5 pb-0.5 ${
                blk.align === 'center' ? 'text-center' : 'text-left'
              } ${blk.underline ? 'underline underline-offset-2' : ''}`}
            >
              {blk.text}
            </p>
          );
        }
        if (blk.type === 'identityBlock') {
          return (
            <p key={i} className="pl-6 sm:pl-10 text-left">
              {renderRuns(blk.runs)}
            </p>
          );
        }
        if (blk.type === 'indentedParagraph') {
          return (
            <p key={i} className="indent-6 sm:indent-10 text-justify">
              {renderRuns(blk.runs)}
            </p>
          );
        }
        if (blk.type === 'clause') {
          return (
            <div key={i} className="flex items-start gap-2.5 pl-2 sm:pl-4 text-justify">
              <span className="shrink-0 min-w-[20px]">{blk.num}</span>
              <p className="flex-1">{renderRuns(blk.runs)}</p>
            </div>
          );
        }
        if (blk.type === 'boundary') {
          return (
            <div key={i} className="grid grid-cols-[72px_16px_1fr] sm:grid-cols-[90px_20px_1fr] pl-6 sm:pl-10 py-0.5">
              <span>{blk.dir}</span>
              <span>:</span>
              <span>{blk.value}</span>
            </div>
          );
        }
        return (
          <p key={i} className="text-justify">
            {renderRuns(blk.runs)}
          </p>
        );
      })}

      {/* Witness & Signatory Block */}
      <div className="pt-6 space-y-5">
        <p className="underline underline-offset-2">WITNESSES:</p>

        <div className="grid grid-cols-[1fr_auto] items-start gap-4 pl-2 sm:pl-4">
          <div className="min-w-0">
            <span>1)</span>
            {w1.name?.trim() && (
              <div className="pl-5 -mt-4 text-[11px] text-slate-700">
                <p className="font-medium">{w1.name.trim()}</p>
                {w1.address?.trim() && <p>{w1.address.trim()}</p>}
              </div>
            )}
          </div>
          <div className="text-center min-w-[160px] sm:min-w-[220px]">
            <p className="font-bold">{ownerUpper}</p>
            <p>(LESSOR)</p>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto] items-start gap-4 pl-2 sm:pl-4">
          <div className="min-w-0">
            <span>2)</span>
            {w2.name?.trim() && (
              <div className="pl-5 -mt-4 text-[11px] text-slate-700">
                <p className="font-medium">{w2.name.trim()}</p>
                {w2.address?.trim() && <p>{w2.address.trim()}</p>}
              </div>
            )}
          </div>
          <div className="text-center min-w-[160px] sm:min-w-[220px]">
            <p className="font-bold">{tenant.name || 'LESSEE'}</p>
            {tenant.type !== 'individual' && (
              <>
                <p className="font-bold">Firm represented by its</p>
                <p>
                  {role}{' '}
                  <strong className="font-bold">{tenant.rep.name || ''}</strong>
                </p>
              </>
            )}
            <p>(LESSEE)</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white text-black shadow-sm overflow-hidden">
        {allowFullscreen && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-slate-50 border-b border-slate-200">
            <span className="text-[11px] font-semibold text-slate-600 truncate">
              {template.name}
            </span>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="min-h-[32px] inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 shrink-0 btn-press"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Full Screen
            </button>
          </div>
        )}

        <div
          role={allowFullscreen ? 'button' : undefined}
          tabIndex={allowFullscreen ? 0 : undefined}
          aria-label={allowFullscreen ? `Open ${template.name} in full screen` : undefined}
          onClick={() => {
            if (!allowFullscreen) return;
            const sel = window.getSelection()?.toString();
            if (!sel) setFullscreen(true);
          }}
          onKeyDown={(e) => {
            if (!allowFullscreen) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setFullscreen(true);
            }
          }}
          className={`p-5 sm:p-8 text-[12px] sm:text-[13px] leading-[1.6] font-sans overflow-x-hidden ${
            allowFullscreen ? 'cursor-zoom-in' : ''
          } ${maxHeightClass ? `${maxHeightClass} overflow-y-auto overscroll-contain` : ''}`}
        >
          {documentPaperContent}
        </div>
      </div>

      {fullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${template.name} full screen preview`}
          className="fixed inset-0 z-[80] bg-slate-950/95 backdrop-blur-sm flex flex-col pt-safe pb-safe animate-backdrop-in"
        >
          <div className="shrink-0 px-safe-4 py-3 border-b border-slate-800 bg-slate-900/95 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-bold text-white truncate">
                {template.name}
              </p>
              {allDocs && allDocs.length > 1 && onSelectDocId && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mt-1.5">
                  {allDocs.map((docOpt) => (
                    <button
                      key={docOpt.id}
                      type="button"
                      onClick={() => onSelectDocId(docOpt.id)}
                      className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        docOpt.id === template.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {docOpt.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shrink-0 btn-press"
            >
              <X className="w-4 h-4" />
              Close
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6 md:p-8">
            <div className="max-w-3xl mx-auto rounded-2xl bg-white text-black shadow-2xl p-5 sm:p-10 text-[12.5px] sm:text-[13.5px] leading-[1.65] font-sans">
              {documentPaperContent}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
