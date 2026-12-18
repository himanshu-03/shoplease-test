import React, { useMemo } from 'react';
import type { Agreement, Building, LegalTemplate, Tenant } from '../types';
import { parseLegalDocumentBlocks, type TextRun } from '../utils/legalDocumentLayout';

interface LegalDocumentPreviewProps {
  template: Pick<LegalTemplate, 'id' | 'name' | 'type'>;
  bodyText: string;
  building: Pick<Building, 'ownerProfile'>;
  tenant: Pick<Tenant, 'name' | 'type' | 'rep'>;
  agreement: Pick<Agreement, 'witnesses'>;
  maxHeightClass?: string;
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
}) => {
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

  const w1 = agreement.witnesses[0] ?? { name: '', address: '' };
  const w2 = agreement.witnesses[1] ?? { name: '', address: '' };
  const ownerUpper = (building.ownerProfile.name || 'OWNER').toUpperCase();
  const role = tenant.type !== 'individual' ? TENANT_SIGNATORY_ROLE[tenant.type] : '';

  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-slate-700 bg-white text-black shadow-sm p-5 sm:p-8 text-[12px] sm:text-[13px] leading-[1.6] font-sans overflow-x-hidden ${
        maxHeightClass ? `${maxHeightClass} overflow-y-auto overscroll-contain` : ''
      }`}
    >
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
    </div>
  );
};
