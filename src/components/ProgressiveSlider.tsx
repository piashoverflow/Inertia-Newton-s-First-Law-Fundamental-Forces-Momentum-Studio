import React from 'react';

interface ProgressiveSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  displayValue?: string;
  onChange: (value: number) => void;
  ticks?: { value: number; label: string }[];
  disabled?: boolean;
}

export const ProgressiveSlider: React.FC<ProgressiveSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  displayValue,
  onChange,
  ticks,
  disabled = false,
}) => {
  const clamped = Math.min(max, Math.max(min, value));
  const percent = max === min ? 0 : ((clamped - min) / (max - min)) * 100;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[13px] font-semibold text-slate-800 leading-tight">
          {label}
        </label>
        <span className="font-scientific-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
          {displayValue ?? `${value}${unit ? ` ${unit}` : ''}`}
        </span>
      </div>
      <div className="relative flex items-center py-1">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          disabled={disabled}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          aria-label={label}
          className="emerald-progressive-slider disabled:opacity-50"
          style={{
            background: `linear-gradient(to right, #059669 0%, #059669 ${percent}%, #d1fae5 ${percent}%, #a7f3d0 100%)`,
          }}
        />
      </div>
      {ticks && ticks.length > 0 && (
        <div className="flex items-center justify-between text-[10px] font-medium text-slate-500 px-0.5">
          {ticks.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => onChange(t.value)}
              className="hover:text-emerald-700 transition-colors cursor-pointer"
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
