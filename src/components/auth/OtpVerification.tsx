"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";

interface OtpVerificationProps {
  destination: string;
  channel: "email" | "whatsapp";
  developmentCode?: string;
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<string | undefined>;
}

export function OtpVerification({
  destination,
  channel,
  developmentCode,
  onVerify,
  onResend,
}: OtpVerificationProps) {
  const [digits, setDigits] = useState(Array(6).fill(""));
  const [seconds, setSeconds] = useState(60);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [devCode, setDevCode] = useState(developmentCode);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const code = digits.join("");

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  const updateDigits = (value: string, startAt: number) => {
    const numbers = value.replace(/\D/g, "").slice(0, 6 - startAt);
    setDigits((current) => {
      const next = [...current];
      for (let index = 0; index < numbers.length; index += 1) {
        next[startAt + index] = numbers[index];
      }
      return next;
    });
    const nextIndex = Math.min(startAt + numbers.length, 5);
    inputRefs.current[nextIndex]?.focus();
    setError("");
  };

  const verify = async (value: string) => {
    if (value.length !== 6) return;
    setLoading(true);
    setError("");
    try {
      await onVerify(value);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Code invalide. Réessayez."
      );
      setDigits(Array(6).fill(""));
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError("");
    try {
      const nextCode = await onResend();
      setDevCode(nextCode);
      setDigits(Array(6).fill(""));
      setSeconds(60);
      inputRefs.current[0]?.focus();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Impossible de renvoyer le code."
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <section className="space-y-6" aria-labelledby="otp-heading">
      <div className="space-y-2 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#25D366]/10 text-[#25D366]">
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 id="otp-heading" className="text-xl font-extrabold text-[#0F172A]">
          Vérifiez votre compte
        </h2>
        <p className="text-sm leading-6 text-[#64748B]">
          Saisissez le code à 6 chiffres envoyé par{" "}
          {channel === "email" ? "e-mail" : "WhatsApp"} à{" "}
          <span className="font-semibold text-[#0F172A]">{destination}</span>.
        </p>
      </div>

      {devCode && (
        <p
          className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs text-amber-900"
          role="status"
        >
          Code de test local : <strong className="tracking-widest">{devCode}</strong>
        </p>
      )}

      <div className="flex justify-center gap-2 sm:gap-3" dir="ltr">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              inputRefs.current[index] = element;
            }}
            aria-label={`Chiffre ${index + 1} du code`}
            autoComplete={index === 0 ? "one-time-code" : "off"}
            inputMode="numeric"
            maxLength={1}
            value={digit}
            disabled={loading}
            onChange={(event) => {
              const nextValue = event.target.value;
              if (nextValue.length > 1) {
                updateDigits(nextValue, index);
                return;
              }
              updateDigits(nextValue, index);
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digit && index > 0) {
                inputRefs.current[index - 1]?.focus();
              }
              if (event.key === "ArrowLeft" && index > 0) {
                inputRefs.current[index - 1]?.focus();
              }
              if (event.key === "ArrowRight" && index < 5) {
                inputRefs.current[index + 1]?.focus();
              }
            }}
            onPaste={(event) => {
              event.preventDefault();
              updateDigits(event.clipboardData.getData("text"), index);
            }}
            className="h-12 w-10 rounded-xl border border-[#E2E8F0] bg-white text-center text-lg font-bold text-[#0F172A] outline-none focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10 sm:h-14 sm:w-12"
          />
        ))}
      </div>

      {error && (
        <p className="text-center text-sm text-[#DC2626]" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={code.length !== 6 || loading}
        onClick={() => void verify(code)}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] text-sm font-bold text-white transition hover:bg-[#162C49] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Vérifier le code
      </button>

      <div className="text-center text-sm text-[#64748B]">
        {seconds > 0 ? (
          <span>Renvoyer le code dans {seconds}s</span>
        ) : (
          <button
            type="button"
            disabled={resending}
            onClick={() => void resend()}
            className="min-h-11 font-bold text-[#1E3A5F] underline-offset-4 hover:underline disabled:opacity-50"
          >
            {resending ? "Envoi en cours…" : "Renvoyer le code"}
          </button>
        )}
      </div>
    </section>
  );
}
