import React, { useEffect, useState } from 'react';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: number;
  onValueChange: (val: number) => void;
  allowDecimal?: boolean;
  emptyWhenZero?: boolean;
  maxValue?: number;
}

function formatNumberToDraft(val: number, emptyWhenZero: boolean): string {
  if (!Number.isFinite(val)) return '';
  if (val === 0 && emptyWhenZero) return '';
  return String(val);
}

function sanitizeNumericDraft(
  raw: string,
  allowDecimal: boolean
): string {
  if (!allowDecimal) {
    const digitsOnly = raw.replace(/\D/g, '');
    return digitsOnly.replace(/^0+(\d)/, '$1');
  }

  let cleaned = '';
  let hasDot = false;
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') {
      cleaned += ch;
    } else if (ch === '.' && !hasDot) {
      cleaned += ch;
      hasDot = true;
    }
  }

  if (!cleaned) return '';
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx === -1) {
    return cleaned.replace(/^0+(\d)/, '$1');
  }

  const intPart = cleaned.slice(0, dotIdx).replace(/^0+(\d)/, '$1');
  const decPart = cleaned.slice(dotIdx + 1);
  return `${intPart || '0'}.${decPart}`;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onValueChange,
  allowDecimal = false,
  emptyWhenZero = true,
  maxValue,
  onFocus,
  onBlur,
  inputMode,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatNumberToDraft(value, emptyWhenZero));

  useEffect(() => {
    if (!focused) {
      setDraft(formatNumberToDraft(value, emptyWhenZero));
    }
  }, [value, emptyWhenZero, focused]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    setDraft(formatNumberToDraft(value, emptyWhenZero));
    onFocus?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let nextDraft = sanitizeNumericDraft(e.target.value, allowDecimal);

    if (nextDraft === '' || nextDraft === '.') {
      setDraft(nextDraft);
      onValueChange(0);
      return;
    }

    let parsed = Number(nextDraft);
    if (!Number.isFinite(parsed) || parsed < 0) {
      parsed = 0;
    }

    if (maxValue !== undefined && parsed > maxValue) {
      parsed = maxValue;
      nextDraft = String(maxValue);
    }

    setDraft(nextDraft);
    onValueChange(parsed);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    const parsed = draft === '' || draft === '.' ? 0 : Number(draft);
    const finalNum = Number.isFinite(parsed) && parsed >= 0
      ? (maxValue !== undefined ? Math.min(maxValue, parsed) : parsed)
      : 0;
    setDraft(formatNumberToDraft(finalNum, emptyWhenZero));
    if (finalNum !== value) {
      onValueChange(finalNum);
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={inputMode ?? (allowDecimal ? 'decimal' : 'numeric')}
      value={draft}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
};
