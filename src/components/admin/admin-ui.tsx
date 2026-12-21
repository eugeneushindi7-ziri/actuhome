"use client";

import React, { useEffect } from "react";
import { Loader2, X } from "lucide-react";

/** Appel JSON vers les routes d'administration, avec message d'erreur lisible. */
export async function adminFetch<T = Record<string, unknown>>(
  url: string,
  init?: { method?: string; body?: unknown }
): Promise<T> {
  const response = await fetch(url, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error || "Une erreur est survenue. Réessayez.");
  }
  return payload;
}

export function AdminCard({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-base font-bold text-[#0F172A]">{title}</h2>}
            {description && <p className="mt-0.5 text-xs leading-5 text-[#64748B]">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

type ButtonTone = "primary" | "secondary" | "danger" | "success" | "ghost" | "gold";

const TONES: Record<ButtonTone, string> = {
  primary: "bg-[#1E3A5F] text-white hover:bg-[#162C49]",
  secondary: "border border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50",
  danger: "bg-rose-600 text-white hover:bg-rose-700",
  success: "bg-emerald-600 text-white hover:bg-emerald-700",
  ghost: "text-[#1E3A5F] hover:bg-slate-100",
  gold: "bg-[#C5A059] text-[#0F1E3A] hover:bg-[#D4B06C]",
};

export function AdminButton({
  tone = "primary",
  loading = false,
  className = "",
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: ButtonTone; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${TONES[tone]} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function AdminModal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  title: React.ReactNode;
  description?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="modal-backdrop fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-scale-in sm:rounded-3xl ${
          wide ? "sm:max-w-3xl" : "sm:max-w-lg"
        }`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-[#0F172A]">{title}</h3>
            {description && <p className="mt-0.5 text-xs leading-5 text-[#64748B]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#475569] hover:bg-slate-200"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-[#F8FAFC] px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] outline-none placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10";

export const textareaClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6 text-[#0F172A] outline-none placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10";

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block min-w-0 space-y-1.5 ${className}`}>
      <span className="text-xs font-bold text-[#334155]">{label}</span>
      {children}
      {hint && <span className="block text-[11px] leading-4 text-[#64748B]">{hint}</span>}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[#0F172A]">{label}</p>
        {description && <p className="mt-0.5 text-xs leading-5 text-[#64748B]">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? "bg-[#1E3A5F]" : "bg-slate-300"}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-6" : "left-1"}`} />
        <span className="sr-only">{label}</span>
      </button>
    </div>
  );
}

export function StatusPill({ tone, children }: { tone: "green" | "red" | "amber" | "blue" | "slate" | "gold"; children: React.ReactNode }) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700",
    red: "bg-rose-50 text-rose-700",
    amber: "bg-amber-50 text-amber-800",
    blue: "bg-blue-50 text-[#1877F2]",
    slate: "bg-slate-100 text-slate-600",
    gold: "bg-[#FFF7E6] text-[#9A6B12]",
  } as const;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${tones[tone]}`}>
      {children}
    </span>
  );
}

/** Choix rapide d'une durée (jours) ou d'une date précise. */
export function DurationPicker({
  presets,
  value,
  onChange,
}: {
  presets: Array<{ days: number; label: string }>;
  value: { days: number | null; until: string };
  onChange: (value: { days: number | null; until: string }) => void;
}) {
  const custom = value.days === null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => (
          <button
            key={preset.days}
            type="button"
            onClick={() => onChange({ days: preset.days, until: "" })}
            className={`h-9 rounded-xl px-3 text-xs font-bold ${
              value.days === preset.days ? "bg-[#1E3A5F] text-white" : "border border-slate-200 bg-white text-[#334155]"
            }`}
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange({ days: null, until: value.until })}
          className={`h-9 rounded-xl px-3 text-xs font-bold ${
            custom ? "bg-[#1E3A5F] text-white" : "border border-slate-200 bg-white text-[#334155]"
          }`}
        >
          Date précise
        </button>
      </div>
      {custom && (
        <input
          type="datetime-local"
          value={value.until}
          min={new Date(Date.now() + 3_600_000).toISOString().slice(0, 16)}
          onChange={(event) => onChange({ days: null, until: event.target.value })}
          className={inputClass}
        />
      )}
      <p className="text-[11px] text-[#64748B]">
        Expire le{" "}
        <strong className="text-[#0F172A]">
          {(() => {
            const date = custom
              ? value.until
                ? new Date(value.until)
                : null
              : new Date(Date.now() + (value.days ?? 0) * 86_400_000);
            return date && Number.isFinite(date.getTime())
              ? date.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })
              : "—";
          })()}
        </strong>
      </p>
    </div>
  );
}

export function durationPayload(value: { days: number | null; until: string }): { days?: number; until?: string } {
  if (value.days !== null) return { days: value.days };
  return value.until ? { until: new Date(value.until).toISOString() } : {};
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

export function formatDay(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}
