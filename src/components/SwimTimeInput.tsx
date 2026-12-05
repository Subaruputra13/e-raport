"use client";

import { formatDigitsToSwimTime, parseSwimTimeToMs } from "@/lib/swim-time";

export function SwimTimeInput({
  id,
  value,
  onChange,
  placeholder = "00:34.10",
  required = false,
  disabled = false,
}: {
  id?: string;
  value: string;
  onChange: (formatted: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const hasValue = value.trim().length > 0;
  const isInvalid = hasValue && parseSwimTimeToMs(value) === null;

  return (
    <div>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={value}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(formatDigitsToSwimTime(e.target.value))}
        className={`min-h-12 w-full rounded-lg border bg-white px-3.5 font-mono text-base font-bold tracking-wider text-slate-900 focus:outline-none ${
          isInvalid
            ? "border-red-500 focus:border-red-600"
            : "border-slate-300 focus:border-brand-600"
        } disabled:bg-slate-100`}
      />
      {isInvalid && (
        <p className="mt-1 text-xs font-medium text-red-700">
          Detik harus 00–59 dan waktu &gt; 00:00.00
        </p>
      )}
    </div>
  );
}
