import {
  MONETIZATION_OFFERS,
  type MonetizationOffer,
  type PaymentCurrency,
} from "./monetization";
import { detectDrcOperator } from "./drc-operators";
import {
  normalizeDrcMobileNumber,
  normalizeInternationalPhone,
  type GetapayMobileMoneyProvider,
} from "./getapay";

type PaymentRequest = {
  offer: MonetizationOffer;
  propertyId?: string;
  paymentMethod: "mobile_money" | "card";
  currency: PaymentCurrency;
  mobileMoneyProvider?: GetapayMobileMoneyProvider;
  phoneNumber?: string;
  cardProvider?: "VISA" | "MASTERCARD";
  billingAddress?: string;
  idempotencyKey: string;
};

type ValidationResult =
  | { ok: true; value: PaymentRequest }
  | { ok: false; error: string };

function isRecord(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === "object" && !Array.isArray(input);
}

function isOffer(value: unknown): value is MonetizationOffer {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(MONETIZATION_OFFERS, value)
  );
}

export function validatePaymentRequest(input: unknown): ValidationResult {
  if (!isRecord(input)) {
    return { ok: false, error: "Données de paiement invalides." };
  }
  if (!isOffer(input.offer)) {
    return { ok: false, error: "L’offre sélectionnée est invalide." };
  }
  if (
    input.paymentMethod !== "mobile_money" &&
    input.paymentMethod !== "card"
  ) {
    return { ok: false, error: "Le moyen de paiement est invalide." };
  }
  const idempotencyKey =
    typeof input.idempotencyKey === "string" ? input.idempotencyKey.trim() : "";
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      idempotencyKey
    )
  ) {
    return { ok: false, error: "Identifiant de commande invalide." };
  }

  const propertyId =
    input.propertyId === undefined
      ? undefined
      : typeof input.propertyId === "string"
      ? input.propertyId.trim()
      : null;
  if (propertyId === null || (propertyId !== undefined && (!propertyId || propertyId.length > 128))) {
    return { ok: false, error: "L’annonce à promouvoir est invalide." };
  }
  const requiresProperty =
    input.offer === "boost_3d" ||
    input.offer === "boost_7d" ||
    input.offer === "boost_14d";
  if (requiresProperty && !propertyId) {
    return { ok: false, error: "Choisissez l’annonce à promouvoir." };
  }

  const currency = input.currency === undefined ? "USD" : input.currency;
  if (currency !== "USD" && currency !== "CDF") {
    return { ok: false, error: "La devise doit être USD ou CDF." };
  }

  if (input.paymentMethod === "mobile_money") {
    const phoneNumber =
      typeof input.phoneNumber === "string"
        ? normalizeDrcMobileNumber(input.phoneNumber)
        : null;
    if (!phoneNumber) {
      return {
        ok: false,
        error: "Saisissez un numéro Mobile Money congolais valide (ex. 0812345678).",
      };
    }
    // L'opérateur est déduit du numéro : l'utilisateur n'a rien à choisir.
    const provider = detectDrcOperator(phoneNumber);
    if (!provider) {
      return {
        ok: false,
        error:
          "Ce numéro n’est pas reconnu comme M-Pesa, Airtel Money ou Orange Money. Utilisez un numéro Vodacom, Airtel ou Orange.",
      };
    }
    return {
      ok: true,
      value: {
        offer: input.offer,
        propertyId,
        paymentMethod: input.paymentMethod,
        currency,
        mobileMoneyProvider: provider,
        phoneNumber,
        idempotencyKey,
      },
    };
  }

  if (currency !== "USD") {
    return { ok: false, error: "Le paiement par carte se fait uniquement en dollars (USD)." };
  }
  if (input.cardProvider !== "VISA" && input.cardProvider !== "MASTERCARD") {
    return { ok: false, error: "Le réseau de carte sélectionné est invalide." };
  }
  const billingAddress =
    typeof input.billingAddress === "string" ? input.billingAddress.trim() : "";
  const phoneNumber =
    typeof input.phoneNumber === "string"
      ? normalizeInternationalPhone(input.phoneNumber)
      : null;
  if (!billingAddress || billingAddress.length > 160) {
    return { ok: false, error: "Saisissez une adresse de facturation valide." };
  }
  if (!phoneNumber) {
    return { ok: false, error: "Saisissez un numéro de téléphone valide." };
  }
  return {
    ok: true,
    value: {
      offer: input.offer,
      propertyId,
      paymentMethod: input.paymentMethod,
      currency: "USD",
      cardProvider: input.cardProvider,
      phoneNumber,
      billingAddress,
      idempotencyKey,
    },
  };
}
