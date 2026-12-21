import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { getUserStats, listAdminActions } from "@/lib/admin-repo";
import { isEmailDeliveryConfigured } from "@/lib/auth-delivery";
import { countMarketingEmailsSentToday } from "@/lib/marketing-repo";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  try {
    const [stats, actions, sentToday] = await Promise.all([
      getUserStats(),
      listAdminActions(40),
      countMarketingEmailsSentToday(),
    ]);
    return NextResponse.json(
      { stats, actions, emailConfigured: isEmailDeliveryConfigured(), marketingSentToday: sentToday },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Tableau de bord administrateur indisponible.", error);
    return NextResponse.json({ error: "Statistiques indisponibles." }, { status: 500 });
  }
}
