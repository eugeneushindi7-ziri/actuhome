import { NextResponse } from "next/server";
import {
  getGetapayConfig,
  verifyGetapayWebhookSignature,
} from "@/lib/getapay";
import { pgRepo } from "@/lib/postgres-db";
import { sendPurchaseReceipt } from "@/lib/payment-reconcile";

const MAX_WEBHOOK_BYTES = 64 * 1024;

export async function POST(req: Request) {
  const config = getGetapayConfig();
  if (!config) {
    return NextResponse.json(
      { error: "Configurez GETAPAY_API_KEY et GETAPAY_WEBHOOK_SECRET côté serveur." },
      { status: 503 }
    );
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ error: "Corps webhook invalide." }, { status: 400 });
  }
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Webhook trop volumineux." }, { status: 413 });
  }

  const timestamp = req.headers.get("X-Getapay-Timestamp");
  const signature = req.headers.get("X-Getapay-Signature");
  if (
    !verifyGetapayWebhookSignature({
      rawBody,
      timestamp,
      signature,
      secret: config.webhookSecret,
    })
  ) {
    return NextResponse.json({ error: "Signature webhook invalide." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Payload webhook invalide." }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ error: "Payload webhook invalide." }, { status: 400 });
  }
  const event = payload as Record<string, unknown>;
  const headerEvent = req.headers.get("X-Getapay-Event");
  const eventType = event.event;
  if (
    (eventType !== "payment.completed" && eventType !== "payment.failed") ||
    headerEvent !== eventType ||
    typeof event.reference !== "string" ||
    !event.reference ||
    event.reference.length > 128 ||
    event.type !== "deposit"
  ) {
    return NextResponse.json({ error: "Événement Getapay non pris en charge." }, { status: 400 });
  }
  if (
    (eventType === "payment.completed" && event.status !== "completed") ||
    (eventType === "payment.failed" &&
      event.status !== "failed" &&
      event.status !== "cancelled")
  ) {
    return NextResponse.json({ error: "Statut Getapay invalide." }, { status: 400 });
  }
  if (
    eventType === "payment.completed" &&
    (typeof event.id !== "string" ||
      typeof event.amount !== "number" ||
      !Number.isFinite(event.amount) ||
      event.amount <= 0 ||
      typeof event.currency !== "string" ||
      !["USD", "CDF"].includes(event.currency.toUpperCase()))
  ) {
    return NextResponse.json(
      { error: "Montant, devise ou identifiant de transaction manquant." },
      { status: 400 }
    );
  }

  try {
    const settled = await pgRepo.settleGetapayPayment({
      reference: event.reference,
      eventType,
      eventId: `${event.reference}:${eventType}:${typeof event.id === "string" ? event.id : "no-transaction-id"}`,
      providerTransactionId: typeof event.id === "string" ? event.id : undefined,
      amount: typeof event.amount === "number" ? event.amount : undefined,
      currency: typeof event.currency === "string" ? event.currency : undefined,
      cancelled: event.status === "cancelled",
    });
    if (settled === "not_found") {
      return NextResponse.json({ error: "Commande ActuHome introuvable." }, { status: 404 });
    }
    if (settled === "amount_mismatch") {
      console.error("Webhook Getapay : montant ou devise différent de la commande.", {
        reference: event.reference,
      });
      return NextResponse.json({ received: true, activated: false });
    }
    if (settled === "paid") {
      // Reçu par e-mail à l'acheteur (son échec n'affecte jamais l'activation).
      await sendPurchaseReceipt(event.reference);
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Échec du traitement du webhook Getapay.", error);
    return NextResponse.json({ error: "Échec de traitement du webhook." }, { status: 500 });
  }
}
