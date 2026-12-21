import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import {
  createGetapayCharge,
  getGetapayConfig,
  getGetapayReturnOrigin,
  isTrustedGetapayCheckoutUrl,
} from "@/lib/getapay";
import { getOfferAmountMinor } from "@/lib/monetization";
import { trustedSiteOrigin } from "@/lib/site-url";
import { getSiteSettings } from "@/lib/admin-repo";
import { pgRepo } from "@/lib/postgres-db";
import { validatePaymentRequest } from "@/lib/payment-validation";
import { classifyGetapayStatus, fetchGetapayCharge } from "@/lib/getapay";
import { reconcilePaymentWithGetapay } from "@/lib/payment-reconcile";

const MAX_BODY_BYTES = 8 * 1024;

function paymentResponse(row: Record<string, unknown>) {
  return {
    reference: String(row.reference),
    offer: String(row.offer_code),
    amountCents: Number(row.amount_cents),
    currency: String(row.currency),
    status: String(row.status),
    paymentMethod: String(row.payment_method),
    checkoutUrl:
      typeof row.checkout_url === "string" ? row.checkout_url : undefined,
    providerTransactionId:
      typeof row.provider_transaction_id === "string"
        ? row.provider_transaction_id
        : undefined,
    paidAt: row.paid_at ? new Date(String(row.paid_at)).toISOString() : undefined,
  };
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour consulter le paiement." }, { status: 401 });
  }
  const reference = new URL(req.url).searchParams.get("reference")?.trim();
  if (reference === undefined) {
    // Historique : paiements, abonnements et boosts actifs de l'utilisateur.
    const history = await pgRepo.listMonetizationForUser(user.id);
    const iso = (value: unknown) =>
      value ? new Date(String(value)).toISOString() : undefined;
    return NextResponse.json({
      payments: history.payments.map((row) => ({
        ...paymentResponse(row),
        createdAt: iso(row.created_at),
        propertyTitle:
          typeof row.property_title === "string" ? row.property_title : undefined,
      })),
      subscriptions: history.subscriptions.map((row) => ({
        plan: String(row.plan),
        startsAt: iso(row.starts_at),
        endsAt: iso(row.ends_at),
      })),
      promotions: history.promotions.map((row) => ({
        propertyId: String(row.property_id),
        propertyTitle:
          typeof row.property_title === "string" ? row.property_title : undefined,
        durationDays: Number(row.duration_days),
        startsAt: iso(row.starts_at),
        endsAt: iso(row.ends_at),
      })),
    });
  }
  if (!reference || reference.length > 128) {
    return NextResponse.json({ error: "Référence de paiement invalide." }, { status: 400 });
  }
  let payment = await pgRepo.getMonetizationPaymentForUser(reference, user.id);
  if (!payment) {
    return NextResponse.json({ error: "Paiement introuvable." }, { status: 404 });
  }
  if (payment.status === "pending") {
    // Statut réel chez Getapay : échec, annulation ou succès visibles sans attendre le webhook.
    const changed = await reconcilePaymentWithGetapay(reference);
    if (changed) {
      payment = (await pgRepo.getMonetizationPaymentForUser(reference, user.id)) ?? payment;
    }
  }
  return NextResponse.json({ payment: paymentResponse(payment) });
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour acheter une offre." }, { status: 401 });
  }
  if (user.role !== "seller" && user.role !== "agency") {
    return NextResponse.json({ error: "Un compte vendeur est requis." }, { status: 403 });
  }
  const agency = await pgRepo.findAgencyByOwnerId(user.id);
  if (!agency || agency.isSuspended) {
    return NextResponse.json({ error: "Profil vendeur actif introuvable." }, { status: 403 });
  }
  const config = getGetapayConfig();
  if (!config) {
    console.error(
      "Getapay non configuré : GETAPAY_API_KEY (gp_sk_...) ou GETAPAY_WEBHOOK_SECRET manquant ou invalide."
    );
    return NextResponse.json(
      {
        error:
          "Le paiement en ligne est momentanément indisponible. Réessayez plus tard.",
      },
      { status: 503 }
    );
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ error: "Corps de paiement invalide." }, { status: 400 });
  }
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Demande de paiement trop volumineuse." }, { status: 413 });
  }
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }
  const validation = validatePaymentRequest(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const input = validation.value;
  // Prix, taux et moyens de paiement définis par l’administrateur.
  const siteSettings = await getSiteSettings();
  if (
    (input.paymentMethod === "card" && !siteSettings.features.cardPaymentsEnabled) ||
    (input.paymentMethod === "mobile_money" && !siteSettings.features.mobileMoneyEnabled)
  ) {
    return NextResponse.json(
      { error: "Ce moyen de paiement est momentanément indisponible. Choisissez-en un autre." },
      { status: 400 }
    );
  }
  if (input.paymentMethod === "card" && !user.city.trim()) {
    return NextResponse.json(
      { error: "Ajoutez votre ville au profil avant un paiement par carte." },
      { status: 400 }
    );
  }

  if (input.propertyId) {
    const property = await pgRepo.findPropertyById(input.propertyId);
    if (!property || property.agencyId !== agency.id || property.status !== "active") {
      return NextResponse.json(
        { error: "Choisissez une annonce active de votre profil vendeur." },
        { status: 400 }
      );
    }
  }

  // Retour du paiement sur l'adresse où l'utilisateur est connecté (actuhome.com ou actuhome.vercel.app).
  const appOrigin =
    trustedSiteOrigin(req.url) ??
    getGetapayReturnOrigin(
      process.env.NEXT_PUBLIC_APP_URL,
      process.env.NODE_ENV === "production"
    );
  if (!appOrigin) {
    return NextResponse.json(
      {
        error:
          "Configurez NEXT_PUBLIC_APP_URL avec l’origine HTTPS publique avant d’activer les paiements Getapay.",
      },
      { status: 503 }
    );
  }
  const returnConfig =
    input.paymentMethod === "card"
      ? { method: "card" as const, origin: appOrigin }
      : { method: "mobile_money" as const };

  const providerRequestHash = crypto
    .createHmac("sha256", config.webhookSecret)
    .update(
      JSON.stringify({
        offer: input.offer,
        propertyId: input.propertyId ?? null,
        paymentMethod: input.paymentMethod,
        currency: input.currency,
        mobileMoneyProvider: input.mobileMoneyProvider ?? null,
        phoneNumber: input.phoneNumber,
        cardProvider: input.cardProvider ?? null,
        billingAddress: input.billingAddress ?? null,
        customerName: user.fullName,
        customerEmail: user.email,
        customerCity: user.city,
      })
    )
    .digest("hex");
  const payment = await pgRepo.createOrGetMonetizationPayment({
    id: crypto.randomUUID(),
    userId: user.id,
    agencyId: agency.id,
    propertyId: input.propertyId,
    offerCode: input.offer,
    amountCents: getOfferAmountMinor(input.offer, input.currency, siteSettings.pricing),
    currency: input.currency,
    reference: `AH-${crypto.randomUUID()}`,
    idempotencyKey: input.idempotencyKey,
    paymentMethod: input.paymentMethod,
    providerRequestHash,
  });
  if (
    String(payment.offer_code) !== input.offer ||
    (payment.property_id ? String(payment.property_id) : undefined) !== input.propertyId ||
    String(payment.payment_method) !== input.paymentMethod ||
    String(payment.currency) !== input.currency ||
    (payment.provider_request_hash &&
      String(payment.provider_request_hash) !== providerRequestHash)
  ) {
    return NextResponse.json(
      { error: "Cette clé de commande a déjà été utilisée pour une autre offre." },
      { status: 409 }
    );
  }
  if (payment.status === "paid") {
    return NextResponse.json({ payment: paymentResponse(payment) });
  }
  if (payment.status === "failed" || payment.status === "cancelled") {
    return NextResponse.json(
      {
        error:
          payment.status === "cancelled"
            ? "Ce paiement a été annulé. Créez une nouvelle commande pour réessayer."
            : "Ce paiement a échoué. Créez une nouvelle commande pour réessayer.",
      },
      { status: 409 }
    );
  }
  if (payment.checkout_url && isTrustedGetapayCheckoutUrl(payment.checkout_url)) {
    return NextResponse.json({ payment: paymentResponse(payment) });
  }

  const amount = Number(payment.amount_cents) / 100;
  const customerName = user.fullName.slice(0, 100);
  let providerRequest;
  if (returnConfig.method === "mobile_money") {
    providerRequest = {
      amount,
      currency: input.currency,
      country: "COD" as const,
      provider: input.mobileMoneyProvider!,
      phone_number: input.phoneNumber!,
      reference: String(payment.reference),
      customer_name: customerName,
      customer_email: user.email,
      customer_message: `ActuHome ${input.offer}`,
    };
  } else {
    const returnUrl = new URL("/paiement/retour", returnConfig.origin);
    returnUrl.searchParams.set("reference", String(payment.reference));
    providerRequest = {
      amount,
      currency: "USD" as const,
      card_provider: input.cardProvider!,
      customer_name: customerName,
      customer_email: user.email,
      customer_phone: input.phoneNumber!,
      customer_address: input.billingAddress!,
      customer_city: user.city,
      reference: String(payment.reference),
      return_url: returnUrl.toString(),
    };
  }

  try {
    const result = await createGetapayCharge(config.apiKey, providerRequest);
    if (!result.ok) {
      console.error("Getapay a refusé la création du paiement.", {
        status: result.status,
        reference: payment.reference,
      });
      if (result.status >= 400 && result.status < 500) {
        await pgRepo.failMonetizationPayment(String(payment.reference));
      }
      return NextResponse.json(
        {
          error:
            result.status >= 400 && result.status < 500
              ? "Getapay n’a pas accepté ce paiement. Vérifiez vos informations."
              : "Le statut du paiement est en attente de confirmation du prestataire.",
          reference: payment.reference,
        },
        { status: result.status >= 400 && result.status < 500 ? 502 : 503 }
      );
    }
    if (result.response.error?.message) {
      console.error("Getapay a retourné une erreur métier lors de la création du paiement.", {
        reference: payment.reference,
      });
      await pgRepo.failMonetizationPayment(String(payment.reference));
      return NextResponse.json(
        { error: "Getapay n’a pas accepté ce paiement. Vérifiez vos informations." },
        { status: 502 }
      );
    }
    if (
      result.response.reference &&
      result.response.reference !== payment.reference
    ) {
      console.error("La référence retournée par Getapay ne correspond pas à la commande.", {
        reference: payment.reference,
      });
      return NextResponse.json(
        { error: "Réponse Getapay incohérente. Le paiement reste en attente.", reference: payment.reference },
        { status: 502 }
      );
    }
    const checkoutUrl = isTrustedGetapayCheckoutUrl(result.response.payment_url)
      ? result.response.payment_url
      : undefined;
    if (input.paymentMethod === "card" && !checkoutUrl) {
      console.error("Getapay n’a pas retourné une URL carte sécurisée.", {
        reference: payment.reference,
      });
      await pgRepo.updateMonetizationPaymentProvider({
        reference: String(payment.reference),
        providerTransactionId: result.response.id,
        provider: "getapay",
      });
      return NextResponse.json(
        {
          error: "Getapay n’a pas fourni de lien carte sécurisé. La commande reste en attente; réessayez avec la même commande.",
          reference: payment.reference,
        },
        { status: 502 }
      );
    }
    await pgRepo.updateMonetizationPaymentProvider({
      reference: String(payment.reference),
      providerTransactionId: result.response.id,
      checkoutUrl,
      provider: "getapay",
    });
    return NextResponse.json({
      payment: {
        ...paymentResponse({
          ...payment,
          checkout_url: checkoutUrl,
          provider_transaction_id: result.response.id,
        }),
        providerStatus: result.response.status ?? "pending",
      },
    });
  } catch (error) {
    console.error("Impossible de confirmer la création de la commande Getapay.", {
      reference: payment.reference,
      error,
    });
    return NextResponse.json(
      {
        error: "Getapay ne répond pas. Le paiement reste en attente; réessayez avec la même commande.",
        reference: payment.reference,
      },
      { status: 503 }
    );
  }
}

/** Annulation par l'utilisateur d'une commande encore en attente. */
export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour gérer ce paiement." }, { status: 401 });
  }
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }
  const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
  if (!reference || reference.length > 128 || body.action !== "cancel") {
    return NextResponse.json({ error: "Demande invalide." }, { status: 400 });
  }
  // Si Getapay a déjà encaissé (code PIN validé), on active l'offre au lieu d'annuler.
  const config = getGetapayConfig();
  if (config) {
    const charge = await fetchGetapayCharge(config.apiKey, reference);
    if (classifyGetapayStatus(charge?.status)) {
      await reconcilePaymentWithGetapay(reference);
      const current = await pgRepo.getMonetizationPaymentForUser(reference, user.id);
      if (current && current.status !== "pending") {
        return NextResponse.json({ payment: paymentResponse(current) });
      }
    }
  }
  const cancelled = await pgRepo.cancelMonetizationPayment(reference, user.id);
  if (cancelled) {
    return NextResponse.json({ payment: paymentResponse(cancelled) });
  }
  // Déjà payée, échouée ou annulée : on renvoie l'état réel.
  const payment = await pgRepo.getMonetizationPaymentForUser(reference, user.id);
  if (!payment) {
    return NextResponse.json({ error: "Paiement introuvable." }, { status: 404 });
  }
  return NextResponse.json({ payment: paymentResponse(payment) });
}
