import React, { useState } from 'react';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  value: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
};

/** A number box that can be cleared and typed in freely. Only numbers within the limits are reported. */
export const NumberInput: React.FC<Props> = ({ value, min = -Infinity, max = Infinity, onChange, ...rest }) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      {...rest}
      type="number"
      min={Number.isFinite(min) ? min : undefined}
      max={Number.isFinite(max) ? max : undefined}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(v) && v >= min && v <= max) onChange(v);
      }}
      onBlur={() => {
        const v = Number(draft);
        if (draft && Number.isFinite(v) && (v < min || v > max)) onChange(Math.min(max, Math.max(min, v)));
        setDraft(null);
      }}
    />
  );
};
