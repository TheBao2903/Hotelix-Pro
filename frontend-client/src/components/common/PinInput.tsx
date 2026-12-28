import React, { useRef } from 'react';

interface PinInputProps {
  value: string;
  onChange: (next: string) => void;
  labelPrefix?: string;
  idPrefix?: string;
  autoFocus?: boolean;
}

export const PinInput: React.FC<PinInputProps> = ({
  value,
  onChange,
  labelPrefix = 'PIN',
  idPrefix = 'pin-digit',
  autoFocus = false,
}) => {
  const refs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  const digits = [0, 1, 2, 3].map((i) => value[i] || '');

  const setFromString = (raw: string, startIndex: number) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[startIndex] = '';
      onChange(next.join(''));
      return;
    }
    if (clean.length >= 2) {
      const sliced = clean.slice(0, 4);
      onChange(sliced);
      const focusIdx = Math.min(3, sliced.length);
      refs[focusIdx]?.current?.focus();
      return;
    }
    const next = [...digits];
    next[startIndex] = clean[0];
    onChange(next.join(''));
    if (startIndex < 3) {
      refs[startIndex + 1]?.current?.focus();
    }
  };

  return (
    <div className="grid grid-cols-4 gap-2.5">
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={refs[idx]}
          id={`${idPrefix}-${idx + 1}`}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          autoFocus={autoFocus && idx === 0}
          maxLength={4}
          aria-label={`${labelPrefix} ${idx + 1} / 4`}
          value={digit}
          onChange={(e) => setFromString(e.target.value, idx)}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = e.clipboardData.getData('text');
            setFromString(pasted, 0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digit && idx > 0) {
              e.preventDefault();
              const next = [...digits];
              next[idx - 1] = '';
              onChange(next.join(''));
              refs[idx - 1]?.current?.focus();
            } else if (e.key === 'ArrowLeft' && idx > 0) {
              refs[idx - 1]?.current?.focus();
            } else if (e.key === 'ArrowRight' && idx < 3) {
              refs[idx + 1]?.current?.focus();
            }
          }}
          className="h-12 w-full rounded-md border border-border-hairline bg-surface text-center text-lg font-semibold text-on-surface tabular-nums focus:border-primary"
        />
      ))}
    </div>
  );
};
