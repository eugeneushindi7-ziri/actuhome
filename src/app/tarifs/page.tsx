"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Check,
  ChevronDown,
  CreditCard,
  Crown,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useActuHome } from "@/context/ActuHomeContext";
import {
  MONETIZATION_OFFERS,
  formatOfferBasePrice,
  formatOfferPrice,
  getCdfPerUsd,
  getPromotionPercent,
  type MonetizationOffer,
  type PaymentCurrency,
} from "@/lib/monetization";
import { DRC_OPERATOR_LABELS, detectDrcOperator, drcNationalNumber } from "@/lib/drc-operators";
import { useSiteSettings } from "@/lib/use-site-settings";

/** Prix d'une offre, avec l'ancien prix barré pendant une promotion. */
function OfferPrice({
  offer,
  currency,
  className = "",
  strikeClassName = "text-[#94A3B8]",
}: {
  offer: MonetizationOffer;
  currency: PaymentCurrency;
  className?: string;
  strikeClassName?: string;
}) {
  const pricing = useSiteSettings().pricing;
  const base = formatOfferBasePrice(offer, currency, pricing);
  return (
    <>
      {base && <s className={`mr-1.5 text-[0.6em] font-medium ${strikeClassName}`}>{base}</s>}
      <span className={className}>{formatOfferPrice(offer, currency, pricing)}</span>
    </>
  );
}

type CreatedPayment = {
  reference: string;
  offer: string;
  amountCents: number;
  status: string;
  checkoutUrl?: string;
  providerTransactionId?: string;
};

const boostChoices = [
  { offer: "boost_3d", days: "3 jours", hint: "Idéal pour tester" },
  { offer: "boost_7d", days: "7 jours", hint: "Le plus choisi" },
  { offer: "boost_14d", days: "14 jours", hint: "Visibilité maximale" },
] as const;

const OFFER_DETAILS: Record<MonetizationOffer, { title: string; perks: string[]; period?: string }> = {
  badge_blue: {
    title: "Badge Bleu",
    period: "/ mois",
    perks: [
      "Badge bleu sur votre profil, vos annonces et vos Stories",
      "Plus de confiance, plus de contacts WhatsApp",
      "Actif 30 jours dès la confirmation du paiement",
    ],
  },
  boost_3d: {
    title: "Boost 3 jours",
    perks: ["Annonce mise en avant dans les résultats", "Étiquette « Sponsorisé »", "Statistiques de vues et de contacts"],
  },
  boost_7d: {
    title: "Boost 7 jours",
    perks: ["Annonce mise en avant dans les résultats", "Étiquette « Sponsorisé »", "Statistiques de vues et de contacts"],
  },
  boost_14d: {
    title: "Boost 14 jours",
    perks: ["Annonce mise en avant dans les résultats", "Étiquette « Sponsorisé »", "Statistiques de vues et de contacts"],
  },
  premium: {
    title: "Premium",
    period: "/ mois",
    perks: ["Badge Bleu inclus", "1 boost de 30 jours sur l’annonce de votre choix", "Statistiques détaillées : vues et clics"],
  },
};

const FAQ = [
  {
    q: "Quand mon annonce est-elle sponsorisée ?",
    a: "Dès que Getapay confirme le paiement. Elle apparaît en priorité auprès des personnes dont la recherche correspond (ville, type de bien, budget).",
  },
  {
    q: "Quand le Badge Bleu apparaît-il ?",
    a: "Dès la confirmation du paiement. Il reste actif 30 jours. ActuHome peut le retirer en cas d’abus signalé.",
  },
  {
    q: "Puis-je payer en francs congolais ?",
    a: "Oui, par Mobile Money (M-Pesa, Airtel Money, Orange Money). La carte bancaire est facturée en dollars.",
  },
  {
    q: "Y a-t-il un renouvellement automatique ?",
    a: "Non. Chaque période est payée à l’avance, sans engagement ni prélèvement automatique.",
  },
];

function isOffer(value: string | null): value is MonetizationOffer {
  return Boolean(value) && Object.prototype.hasOwnProperty.call(MONETIZATION_OFFERS, value as string);
}

export default function PricingPage() {
  const { currentUser, currentUserAgency, data, openAuthModal } = useActuHome();
  const siteSettings = useSiteSettings();
  const pricing = siteSettings.pricing;
  const promoPercent = getPromotionPercent(pricing);
  const { mobileMoneyEnabled, cardPaymentsEnabled } = siteSettings.features;
  const [selectedOffer, setSelectedOffer] = useState<MonetizationOffer | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"mobile_money" | "card">("mobile_money");
  const [currency, setCurrency] = useState<PaymentCurrency>("USD");
  const [mobileNational, setMobileNational] = useState(
    drcNationalNumber(currentUser?.phoneWhatsapp ?? "") ?? ""
  );
  const [phoneNumber, setPhoneNumber] = useState(currentUser?.phoneWhatsapp ?? "");
  const [cardProvider, setCardProvider] = useState<"VISA" | "MASTERCARD">("VISA");
  const [billingAddress, setBillingAddress] = useState("");
  const [payment, setPayment] = useState<CreatedPayment | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (paymentMethod === "mobile_money" && !mobileMoneyEnabled && cardPaymentsEnabled) setPaymentMethod("card");
    if (paymentMethod === "card" && !cardPaymentsEnabled && mobileMoneyEnabled) setPaymentMethod("mobile_money");
  }, [paymentMethod, mobileMoneyEnabled, cardPaymentsEnabled]);

  // L'étape (offres / paiement) suit l'URL : le bouton « retour » du navigateur ramène aux offres.
  const syncFromUrl = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    const offer = params.get("offer");
    if (isOffer(offer)) {
      setSelectedOffer(offer);
      setPropertyId(params.get("property")?.slice(0, 128) ?? "");
    } else {
      setSelectedOffer(null);
    }
    setPayment(null);
    setIdempotencyKey("");
    setError("");
  }, []);

  useEffect(() => {
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [syncFromUrl]);

  useEffect(() => {
    if (currentUser?.phoneWhatsapp) {
      setPhoneNumber((current) => current || currentUser.phoneWhatsapp);
      setMobileNational((current) => current || (drcNationalNumber(currentUser.phoneWhatsapp) ?? ""));
    }
  }, [currentUser?.phoneWhatsapp]);

  // Le paiement par carte est facturé en USD uniquement.
  const effectiveCurrency: PaymentCurrency = paymentMethod === "card" ? "USD" : currency;
  const detectedOperator = mobileNational.length === 9 ? detectDrcOperator(mobileNational) : null;

  const properties = useMemo(
    () =>
      data?.properties.filter(
        (property) =>
          property.agencyId === currentUserAgency?.id &&
          property.status === "active"
      ) ?? [],
    [data?.properties, currentUserAgency?.id]
  );
  const requiresProperty =
    selectedOffer === "boost_3d" ||
    selectedOffer === "boost_7d" ||
    selectedOffer === "boost_14d";

  /** Ouvre l'étape « paiement » de l'offre choisie, en haut de l'écran. */
  const chooseOffer = (offer: MonetizationOffer) => {
    const params = new URLSearchParams(window.location.search);
    params.set("offer", offer);
    if (!offer.startsWith("boost_") && offer !== "premium") params.delete("property");
    window.history.pushState(null, "", `/tarifs?${params.toString()}`);
    setSelectedOffer(offer);
    if (!params.get("property")) setPropertyId("");
    setPayment(null);
    setIdempotencyKey("");
    setError("");
    window.scrollTo({ top: 0 });
  };

  const backToOffers = () => {
    window.history.pushState(null, "", "/tarifs");
    setSelectedOffer(null);
    setPayment(null);
    setError("");
    window.scrollTo({ top: 0 });
  };

  const submitPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedOffer) return;
    if (!currentUser) {
      openAuthModal("login");
      return;
    }
    if (!currentUserAgency || !["seller", "agency"].includes(currentUser.role)) {
      setError("Créez d’abord votre profil vendeur pour acheter une offre.");
      return;
    }
    if (paymentMethod === "mobile_money" && !detectedOperator) {
      setError(
        mobileNational.length < 9
          ? "Saisissez les 9 chiffres de votre numéro Mobile Money après +243."
          : "Ce numéro n’est pas reconnu comme M-Pesa, Airtel Money ou Orange Money."
      );
      return;
    }
    const key = idempotencyKey || crypto.randomUUID();
    setIdempotencyKey(key);
    setError("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offer: selectedOffer,
          propertyId: propertyId || undefined,
          paymentMethod,
          currency: effectiveCurrency,
          phoneNumber: paymentMethod === "mobile_money" ? `243${mobileNational}` : phoneNumber,
          cardProvider: paymentMethod === "card" ? cardProvider : undefined,
          billingAddress: paymentMethod === "card" ? billingAddress : undefined,
          idempotencyKey: key,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Impossible de créer le paiement.");
      }
      const created = result.payment as CreatedPayment;
      setPayment(created);
      if (created.status === "paid") {
        router.push(`/paiement/retour?reference=${encodeURIComponent(created.reference)}`);
      } else if (paymentMethod === "card" && created.checkoutUrl) {
        // Page 3-D Secure hébergée par Getapay, qui renvoie ensuite vers /paiement/retour.
        window.location.assign(created.checkoutUrl);
      } else if (paymentMethod === "mobile_money") {
        router.push(
          `/paiement/retour?reference=${encodeURIComponent(created.reference)}&method=mobile_money`
        );
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Le prestataire de paiement est momentanément indisponible."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const currencySwitch = (
    <div
      role="radiogroup"
      aria-label="Devise de paiement"
      className="inline-flex rounded-2xl border border-[#E6D8B5] bg-white p-1 shadow-sm"
    >
      {(
        [
          ["USD", "USD · $"],
          ["CDF", "CDF · FC"],
        ] as const
      ).map(([code, label]) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={currency === code}
          onClick={() => {
            setCurrency(code);
            setIdempotencyKey("");
            if (code === "CDF") setPaymentMethod("mobile_money");
          }}
          className={`h-9 rounded-xl px-4 text-sm font-bold transition-colors ${
            currency === code ? "bg-[#10254D] text-white shadow" : "text-[#4A5568] hover:text-[#0F1E3A]"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <AppShell>
      <div className="ah-warm-backdrop min-h-screen px-4 pb-12 pt-8 sm:px-6">
        <div className="mx-auto max-w-6xl">
          {selectedOffer ? (
            <CheckoutStep
              offer={selectedOffer}
              currency={currency}
              effectiveCurrency={effectiveCurrency}
              currencySwitch={currencySwitch}
              onBack={backToOffers}
              payment={payment}
              onSubmit={submitPayment}
              requiresProperty={requiresProperty}
              properties={properties}
              propertyId={propertyId}
              onPropertyChange={(value) => {
                setPropertyId(value);
                setIdempotencyKey("");
              }}
              paymentMethod={paymentMethod}
              onPaymentMethodChange={(method) => {
                setPaymentMethod(method);
                setIdempotencyKey("");
              }}
              mobileNational={mobileNational}
              onMobileNationalChange={(value) => {
                setMobileNational(value);
                setIdempotencyKey("");
              }}
              detectedOperator={detectedOperator}
              phoneNumber={phoneNumber}
              onPhoneNumberChange={(value) => {
                setPhoneNumber(value);
                setIdempotencyKey("");
              }}
              cardProvider={cardProvider}
              onCardProviderChange={(value) => {
                setCardProvider(value);
                setIdempotencyKey("");
              }}
              billingAddress={billingAddress}
              onBillingAddressChange={(value) => {
                setBillingAddress(value);
                setIdempotencyKey("");
              }}
              error={error}
              isSubmitting={isSubmitting}
              isLoggedIn={Boolean(currentUser)}
            />
          ) : (
            <div className="animate-fade-up">
              <header className="mx-auto mb-10 max-w-3xl text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D8B5] bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#9A762D] shadow-sm backdrop-blur">
                  <Sparkles className="h-3.5 w-3.5" /> Visibilité immobilière
                </span>
                <h1 className="mt-4 font-serif text-4xl font-semibold tracking-tight text-[#0F1E3A] sm:text-5xl">
                  Vendez et louez plus vite
                </h1>
                <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-[#4A5568]">
                  La publication reste gratuite. Choisissez une offre pour gagner en confiance et en visibilité.
                </p>
                {promoPercent > 0 && (
                  <div className="mx-auto mt-5 inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#C5A059] bg-[#FFF7E6] px-4 py-2.5 text-sm font-bold text-[#7A5A1C] shadow-sm animate-scale-in">
                    <span className="rounded-lg bg-[#C5A059] px-2 py-0.5 text-xs font-extrabold text-[#0F1E3A]">-{promoPercent} %</span>
                    <span>{pricing.promotion.label || "Promotion sur toutes les offres"}</span>
                    {pricing.promotion.endsAt && (
                      <span className="font-semibold text-[#9A762D]">
                        · jusqu&apos;au{" "}
                        {new Date(pricing.promotion.endsAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
                      </span>
                    )}
                  </div>
                )}
                <div className="mt-6 flex justify-center">{currencySwitch}</div>
              </header>

              <section className="stagger grid grid-cols-1 gap-5 lg:grid-cols-3" aria-label="Offres ActuHome">
                {/* BADGE BLEU */}
                <article className="lift flex flex-col rounded-3xl border border-[#E6D8B5] bg-white p-6 shadow-[0_12px_35px_rgba(15,30,58,0.06)]">
                  <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#1877F2]">
                    <BadgeCheck className="h-7 w-7" />
                  </div>
                  <h2 className="font-serif text-2xl font-semibold text-[#0F1E3A]">Badge Bleu</h2>
                  <p className="mt-1 text-sm text-[#4A5568]">Inspirez confiance aux acheteurs</p>
                  <p className="mt-6 text-4xl font-semibold tracking-tight text-[#0F1E3A]">
                    <OfferPrice offer="badge_blue" currency={currency} />{" "}
                    <span className="text-sm font-medium text-[#64748B]">/ mois</span>
                  </p>
                  <PerkList perks={OFFER_DETAILS.badge_blue.perks} />
                  <button
                    type="button"
                    onClick={() => chooseOffer("badge_blue")}
                    className="mt-auto inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1877F2] font-semibold text-white hover:bg-[#1466D8]"
                  >
                    Obtenir le badge <ArrowRight className="h-4 w-4" />
                  </button>
                </article>

                {/* BOOST */}
                <article className="lift flex flex-col rounded-3xl border border-[#E6D8B5] bg-white p-6 shadow-[0_12px_35px_rgba(15,30,58,0.06)]">
                  <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FBF4E7] text-[#C5A059]">
                    <Zap className="h-7 w-7" />
                  </div>
                  <h2 className="font-serif text-2xl font-semibold text-[#0F1E3A]">Boost sponsorisé</h2>
                  <p className="mt-1 text-sm text-[#4A5568]">Votre annonce en tête des résultats</p>
                  <p className="mt-6 text-sm font-semibold text-[#0F1E3A]">Choisissez une durée :</p>
                  <div className="mt-3 space-y-2">
                    {boostChoices.map((choice) => (
                      <button
                        key={choice.offer}
                        type="button"
                        onClick={() => chooseOffer(choice.offer)}
                        className="group flex w-full items-center justify-between rounded-xl border border-[#EEE7D8] px-3.5 py-2.5 text-left hover:border-[#C5A059] hover:bg-[#FFFBF2]"
                      >
                        <span>
                          <span className="block text-sm font-bold text-[#0F1E3A]">
                            <OfferPrice offer={choice.offer} currency={currency} /> · {choice.days}
                          </span>
                          <span className="block text-xs text-[#64748B]">{choice.hint}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 text-[#C5A059] transition-transform group-hover:translate-x-0.5" />
                      </button>
                    ))}
                  </div>
                </article>

                {/* PREMIUM */}
                <article className="lift relative flex flex-col overflow-hidden rounded-3xl border border-[#C5A059] bg-[#0F1E3A] p-6 text-white shadow-[0_24px_60px_-20px_rgba(15,30,58,0.6)]">
                  <span className="absolute right-5 top-5 rounded-full bg-[#C5A059] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#0F1E3A]">
                    Le plus complet
                  </span>
                  <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-[#E9C980]">
                    <Crown className="h-7 w-7" />
                  </div>
                  <h2 className="font-serif text-2xl font-semibold">Premium</h2>
                  <p className="mt-1 text-sm text-white/70">Confiance + visibilité + données</p>
                  <p className="mt-6 text-4xl font-semibold tracking-tight">
                    <OfferPrice offer="premium" currency={currency} strikeClassName="text-white/50" />{" "}
                    <span className="text-sm font-medium text-white/60">/ mois</span>
                  </p>
                  <PerkList perks={OFFER_DETAILS.premium.perks} dark />
                  <button
                    type="button"
                    onClick={() => chooseOffer("premium")}
                    className="mt-auto inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#C5A059] font-bold text-[#0F1E3A] hover:bg-[#D4B06C]"
                  >
                    Passer Premium <ArrowRight className="h-4 w-4" />
                  </button>
                </article>
              </section>

              <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { icon: <ShieldCheck className="h-4 w-4" />, text: "Paiement sécurisé par Getapay" },
                  { icon: <Smartphone className="h-4 w-4" />, text: "M-Pesa · Airtel Money · Orange Money" },
                  { icon: <Check className="h-4 w-4" />, text: "Sans engagement ni renouvellement" },
                ].map((item) => (
                  <div
                    key={item.text}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-[#EEE7D8] bg-white/70 px-3 py-3 text-xs font-semibold text-[#4A5568]"
                  >
                    <span className="text-[#C5A059]">{item.icon}</span>
                    {item.text}
                  </div>
                ))}
              </div>

              <section className="mx-auto mt-10 max-w-3xl" aria-labelledby="faq-title">
                <h2 id="faq-title" className="mb-3 text-center font-serif text-2xl font-semibold text-[#0F1E3A]">
                  Questions fréquentes
                </h2>
                <div className="divide-y divide-[#EEE7D8] overflow-hidden rounded-2xl border border-[#E6D8B5] bg-white">
                  {FAQ.map((item) => (
                    <details key={item.q} className="group px-5 py-4">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-[#0F1E3A]">
                        {item.q}
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#C5A059] transition-transform group-open:rotate-180" />
                      </summary>
                      <p className="mt-2 animate-fade-in text-sm leading-6 text-[#4A5568]">{item.a}</p>
                    </details>
                  ))}
                </div>
                {currency === "CDF" && (
                  <p className="mt-3 text-center text-xs text-[#64748B]">
                    Prix en francs congolais au taux de 1 $ = {getCdfPerUsd(pricing).toLocaleString("fr-FR")} FC, arrondis à la centaine.
                  </p>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

function PerkList({ perks, dark = false }: { perks: string[]; dark?: boolean }) {
  return (
    <ul className="mb-6 mt-5 space-y-2.5 text-sm">
      {perks.map((perk) => (
        <li key={perk} className={`flex items-start gap-2 ${dark ? "text-white/85" : "text-[#4A5568]"}`}>
          <Check className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? "text-[#E9C980]" : "text-[#C5A059]"}`} />
          {perk}
        </li>
      ))}
    </ul>
  );
}

const STEPS = ["Offre", "Paiement", "Confirmation"] as const;

function Stepper({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-2 text-xs font-bold" aria-label="Étapes du paiement">
      {STEPS.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${
                done
                  ? "bg-[#16A34A] text-white"
                  : active
                    ? "bg-[#10254D] text-white"
                    : "bg-white text-[#94A3B8] ring-1 ring-[#E2E8F0]"
              }`}
              aria-current={active ? "step" : undefined}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <span className={`hidden sm:inline ${active ? "text-[#0F1E3A]" : "text-[#94A3B8]"}`}>{label}</span>
            {index < STEPS.length - 1 && <span className="h-px w-6 bg-[#E2E8F0] sm:w-10" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

type CheckoutProps = {
  offer: MonetizationOffer;
  currency: PaymentCurrency;
  effectiveCurrency: PaymentCurrency;
  currencySwitch: React.ReactNode;
  onBack: () => void;
  payment: CreatedPayment | null;
  onSubmit: (event: React.FormEvent) => void;
  requiresProperty: boolean;
  properties: Array<{ id: string; title: string; city: string }>;
  propertyId: string;
  onPropertyChange: (value: string) => void;
  paymentMethod: "mobile_money" | "card";
  onPaymentMethodChange: (method: "mobile_money" | "card") => void;
  mobileNational: string;
  onMobileNationalChange: (value: string) => void;
  detectedOperator: ReturnType<typeof detectDrcOperator>;
  phoneNumber: string;
  onPhoneNumberChange: (value: string) => void;
  cardProvider: "VISA" | "MASTERCARD";
  onCardProviderChange: (value: "VISA" | "MASTERCARD") => void;
  billingAddress: string;
  onBillingAddressChange: (value: string) => void;
  error: string;
  isSubmitting: boolean;
  isLoggedIn: boolean;
};

function CheckoutStep(props: CheckoutProps) {
  const { offer, effectiveCurrency, payment } = props;
  const siteSettings = useSiteSettings();
  const pricing = siteSettings.pricing;
  const { mobileMoneyEnabled, cardPaymentsEnabled } = siteSettings.features;
  const details = OFFER_DETAILS[offer];
  const inputClass =
    "h-12 w-full rounded-xl border border-[#E6D8B5] bg-white px-3 text-sm text-[#0F1E3A] outline-none focus:border-[#C5A059] focus:ring-4 focus:ring-[#C5A059]/15";

  return (
    <div className="animate-slide-in-right">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={props.onBack}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E6D8B5] bg-white px-3.5 text-sm font-semibold text-[#0F1E3A] hover:bg-[#FFFBF2]"
        >
          <ArrowLeft className="h-4 w-4" /> Changer d&apos;offre
        </button>
        <Stepper current={payment ? 2 : 1} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* FORMULAIRE */}
        <section className="min-w-0 rounded-3xl border border-[#E6D8B5] bg-white p-4 shadow-[0_12px_35px_rgba(15,30,58,0.06)] sm:p-7">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#C5A059]">Paiement sécurisé</p>
              <h1 className="mt-1 font-serif text-2xl font-semibold text-[#0F1E3A] sm:text-3xl">
                Finaliser votre commande
              </h1>
            </div>
            <LockKeyhole className="mt-1 h-5 w-5 shrink-0 text-[#C5A059]" />
          </div>

          {payment ? (
            <div className="animate-scale-in rounded-2xl border border-[#E6D8B5] bg-[#FAF8F5] p-5">
              <p className="font-semibold text-[#0F1E3A]">Commande créée · {payment.reference}</p>
              {payment.checkoutUrl ? (
                <a
                  href={payment.checkoutUrl}
                  rel="noreferrer"
                  className="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-[#10254D] px-5 text-sm font-semibold text-white"
                >
                  Continuer vers Getapay <ArrowRight className="ml-2 h-4 w-4" />
                </a>
              ) : (
                <p className="mt-3 text-sm leading-6 text-[#4A5568]">
                  Validez la demande de paiement envoyée sur votre téléphone.
                </p>
              )}
              <Link prefetch={false}
                href={`/paiement/retour?reference=${encodeURIComponent(payment.reference)}`}
                className="mt-4 block text-sm font-semibold text-[#1877F2] underline"
              >
                Suivre le statut du paiement
              </Link>
            </div>
          ) : (
            <form onSubmit={props.onSubmit} className="space-y-6">
              {(props.requiresProperty || offer === "premium") && (
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#0F1E3A]">
                    {offer === "premium" ? "Annonce de votre boost Premium (facultatif)" : "Annonce à booster"}
                  </span>
                  <select
                    required={props.requiresProperty}
                    value={props.propertyId}
                    onChange={(event) => props.onPropertyChange(event.target.value)}
                    className={inputClass}
                  >
                    <option value="">Sélectionnez une annonce</option>
                    {props.properties.map((property) => (
                      <option key={property.id} value={property.id}>
                        {property.title} · {property.city}
                      </option>
                    ))}
                  </select>
                  {props.properties.length === 0 && (
                    <span className="block text-xs text-[#64748B]">
                      Publiez gratuitement une annonce avant de la booster.{" "}
                      <Link prefetch={false} href="/publier" className="font-semibold text-[#1877F2] underline">
                        Publier
                      </Link>
                    </span>
                  )}
                </label>
              )}

              <div className="space-y-2">
                <span className="text-sm font-semibold text-[#0F1E3A]">Moyen de paiement</span>
                <div className={`grid grid-cols-1 gap-3 ${mobileMoneyEnabled && cardPaymentsEnabled ? "sm:grid-cols-2" : ""}`}>
                  {mobileMoneyEnabled && (
                  <MethodButton
                    active={props.paymentMethod === "mobile_money"}
                    onClick={() => props.onPaymentMethodChange("mobile_money")}
                    icon={<Smartphone className="h-5 w-5" />}
                    title="Mobile Money"
                    subtitle="M-Pesa · Airtel · Orange"
                  />
                  )}
                  {cardPaymentsEnabled && (
                  <MethodButton
                    active={props.paymentMethod === "card"}
                    onClick={() => props.onPaymentMethodChange("card")}
                    icon={<CreditCard className="h-5 w-5" />}
                    title="Carte bancaire"
                    subtitle="Visa · Mastercard · en USD"
                  />
                  )}
                </div>
              </div>

              {props.paymentMethod === "mobile_money" ? (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0F1E3A]">Devise</span>
                    {props.currencySwitch}
                  </div>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#0F1E3A]">Numéro Mobile Money</span>
                    <div className="flex h-12 overflow-hidden rounded-xl border border-[#E6D8B5] bg-white focus-within:border-[#C5A059] focus-within:ring-4 focus-within:ring-[#C5A059]/15">
                      <span className="flex shrink-0 items-center gap-1.5 border-r border-[#E6D8B5] bg-[#FAF8F5] px-3 text-sm font-semibold text-[#0F1E3A]">
                        <span aria-hidden="true" className="text-base leading-none">🇨🇩</span>+243
                      </span>
                      <input
                        required
                        inputMode="numeric"
                        autoComplete="tel-national"
                        aria-label="Numéro Mobile Money sans l'indicatif"
                        value={props.mobileNational}
                        onChange={(event) =>
                          props.onMobileNationalChange(
                            event.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9)
                          )
                        }
                        className="min-w-0 flex-1 px-3 text-sm tabular-nums outline-none"
                        placeholder="812 345 678"
                      />
                      {props.detectedOperator && (
                        <span className="mr-2 max-w-[42%] shrink-0 animate-scale-in self-center truncate whitespace-nowrap rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 sm:max-w-none sm:px-2.5 sm:text-[11px]">
                          {DRC_OPERATOR_LABELS[props.detectedOperator]}
                        </span>
                      )}
                    </div>
                    <span className="block text-xs text-[#64748B]">
                      {props.mobileNational.length === 9 && !props.detectedOperator
                        ? "Numéro non reconnu : utilisez un numéro Vodacom (M-Pesa), Airtel ou Orange."
                        : "L’opérateur est reconnu automatiquement. Vous validerez le paiement sur votre téléphone."}
                    </span>
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 animate-fade-in sm:grid-cols-2">
                  <label className="space-y-1.5">
                    <span className="text-sm font-semibold text-[#0F1E3A]">Réseau de la carte</span>
                    <select
                      value={props.cardProvider}
                      onChange={(event) => props.onCardProviderChange(event.target.value as "VISA" | "MASTERCARD")}
                      className={inputClass}
                    >
                      <option value="VISA">Visa</option>
                      <option value="MASTERCARD">Mastercard</option>
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-sm font-semibold text-[#0F1E3A]">Téléphone</span>
                    <input
                      required
                      inputMode="tel"
                      value={props.phoneNumber}
                      onChange={(event) => props.onPhoneNumberChange(event.target.value)}
                      className={inputClass}
                      placeholder="+243..."
                    />
                  </label>
                  <label className="space-y-1.5 sm:col-span-2">
                    <span className="text-sm font-semibold text-[#0F1E3A]">Adresse de facturation</span>
                    <input
                      required
                      value={props.billingAddress}
                      onChange={(event) => props.onBillingAddressChange(event.target.value)}
                      className={inputClass}
                    />
                  </label>
                </div>
              )}

              {props.error && (
                <p role="alert" className="animate-fade-in rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
                  {props.error}
                </p>
              )}
              {!props.isLoggedIn && (
                <p className="text-sm text-[#64748B]">Connectez-vous avec un compte vendeur pour continuer.</p>
              )}
              <button
                type="submit"
                disabled={props.isSubmitting || (props.requiresProperty && props.properties.length === 0)}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#10254D] px-5 font-semibold text-white hover:bg-[#173464] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {props.isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Connexion à Getapay…
                  </>
                ) : (
                  <>
                    Payer {formatOfferPrice(offer, effectiveCurrency, pricing)} <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </section>

        {/* RÉCAPITULATIF */}
        <aside className="h-fit min-w-0 rounded-3xl border border-[#E6D8B5] bg-white p-5 shadow-[0_12px_35px_rgba(15,30,58,0.06)] lg:sticky lg:top-24">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#9A762D]">Votre commande</p>
          <div className="mt-3 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FBF4E7] text-[#C5A059]">
              {offer === "badge_blue" ? (
                <BadgeCheck className="h-6 w-6 text-[#1877F2]" />
              ) : offer === "premium" ? (
                <Crown className="h-6 w-6" />
              ) : (
                <Zap className="h-6 w-6" />
              )}
            </span>
            <div>
              <p className="font-serif text-xl font-semibold text-[#0F1E3A]">{details.title}</p>
              <p className="text-xs text-[#64748B]">
                {MONETIZATION_OFFERS[offer].durationDays} jours
              </p>
            </div>
          </div>
          <PerkList perks={details.perks} />
          <div className="flex items-end justify-between border-t border-dashed border-[#E6D8B5] pt-4">
            <span className="text-sm font-semibold text-[#4A5568]">Total</span>
            <span className="text-2xl font-bold tabular-nums text-[#0F1E3A]">
              <OfferPrice offer={offer} currency={effectiveCurrency} />
            </span>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-[#64748B]">
            <BarChart3 className="h-3.5 w-3.5" /> Prix calculé par ActuHome et confirmé par Getapay.
          </p>
        </aside>
      </div>
    </div>
  );
}

function MethodButton({
  active,
  onClick,
  icon,
  title,
  subtitle,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left ${
        active ? "border-[#C5A059] bg-[#FFFBF2] ring-4 ring-[#C5A059]/15" : "border-slate-200 hover:border-[#E6D8B5]"
      }`}
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
          active ? "bg-[#10254D] text-white" : "bg-slate-100 text-[#4A5568]"
        }`}
      >
        {icon}
      </span>
      <span>
        <span className="block text-sm font-bold text-[#0F1E3A]">{title}</span>
        <span className="block text-xs text-[#64748B]">{subtitle}</span>
      </span>
    </button>
  );
}
