"use client";

/** Indicatif unique : ActuHome est réservé aux numéros de la RDC. */
const DRC_CODE = "243";

interface PhoneNumberFieldProps {
  value: string;
  onChange: (value: string) => void;
  id: string;
  label: string;
  error?: string;
}

export function PhoneNumberField({
  value,
  onChange,
  id,
  label,
  error,
}: PhoneNumberFieldProps) {
  const nationalNumber = value.startsWith(DRC_CODE)
    ? value.slice(DRC_CODE.length)
    : value.replace(/\D/g, "");

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-[#0F172A]">
        {label}
      </label>
      <div
        className={`flex h-12 overflow-hidden rounded-xl border bg-white focus-within:ring-4 focus-within:ring-[#1E3A5F]/10 ${
          error ? "border-[#DC2626]" : "border-[#E2E8F0] focus-within:border-[#1E3A5F]"
        }`}
      >
        <span
          className="flex shrink-0 items-center gap-1.5 border-r border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-semibold text-[#0F172A]"
          aria-label="Indicatif RDC +243"
        >
          <span aria-hidden="true" className="text-base leading-none">🇨🇩</span>
          +243
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          value={nationalNumber}
          onChange={(event) => {
            // On retire le 0 initial (0812… → 812…) : le numéro est stocké en 243XXXXXXXXX.
            const digits = event.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9);
            onChange(`${DRC_CODE}${digits}`);
          }}
          placeholder="812 345 678"
          className="min-w-0 flex-1 px-3 text-sm tabular-nums text-[#0F172A] outline-none placeholder:text-[#94A3B8]"
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="text-xs text-[#DC2626]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
