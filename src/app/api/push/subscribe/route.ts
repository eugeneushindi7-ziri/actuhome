import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  removePushSubscription,
  savePushSubscription,
  type PushSubscriptionInput,
} from "@/lib/push-notifications";

export async function GET() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? null;
  return NextResponse.json({ publicKey });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as Partial<PushSubscriptionInput> | null;
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
    const p256dh = typeof body?.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
    const auth = typeof body?.keys?.auth === "string" ? body.keys.auth.trim() : "";

    if (!endpoint || !p256dh || !auth || endpoint.length > 2048) {
      return NextResponse.json({ error: "Abonnement push invalide." }, { status: 400 });
    }

    const user = await getSessionUser().catch(() => null);
    await savePushSubscription({ endpoint, keys: { p256dh, auth } }, user?.id ?? null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erreur lors de l'enregistrement de l'abonnement push.", error);
    return NextResponse.json({ error: "Impossible d'enregistrer l'abonnement." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
    if (!endpoint) {
      return NextResponse.json({ error: "Endpoint requis." }, { status: 400 });
    }
    await removePushSubscription(endpoint);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erreur lors de la suppression de l'abonnement push.", error);
    return NextResponse.json({ error: "Impossible de supprimer l'abonnement." }, { status: 500 });
  }
}
