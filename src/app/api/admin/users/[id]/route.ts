import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import {
  getAdminUser,
  getAdminUserDetail,
  grantBoost,
  grantPlan,
  recordAdminAction,
  revokeBoost,
  revokePlans,
  setMarketingOptOut,
  suspendUser,
  unsuspendUser,
} from "@/lib/admin-repo";
import { formatDateFr, sendAccountNotice } from "@/lib/app-emails";
import { pgRepo } from "@/lib/postgres-db";
import { withPublicRefresh } from "@/lib/seo/refresh-public-pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const MAX_DAYS = 3650;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Échéance : soit un nombre de jours, soit une date précise (dans le futur, 10 ans max). */
function resolveEndDate(body: Record<string, unknown>): Date | null {
  if (typeof body.until === "string" && body.until) {
    const date = new Date(body.until);
    const time = date.getTime();
    if (!Number.isFinite(time) || time <= Date.now() + 60_000) return null;
    if (time > Date.now() + MAX_DAYS * 86_400_000) return null;
    return date;
  }
  const days = Number(body.days);
  if (!Number.isFinite(days) || days < 1 || days > MAX_DAYS) return null;
  return new Date(Date.now() + Math.round(days) * 86_400_000);
}

export async function GET(_req: Request, { params }: Params) {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const detail = await getAdminUserDetail(id);
  if (!detail) return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
  return NextResponse.json(detail, { headers: NO_STORE });
}

async function handlePOST(req: Request, { params }: Params) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const admin = auth.admin;
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = text(body.action, 40);
  const notify = body.notify !== false;

  const target = await getAdminUser(id);
  if (!target) return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
  if (target.isOwnerAdmin && action !== "message") {
    return NextResponse.json({ error: "Le compte administrateur ne peut pas être modifié ici." }, { status: 400 });
  }
  const recipient = { email: target.email, fullName: target.fullName };
  const label = `${target.fullName} <${target.email}>`;
  const audit = (details: Record<string, unknown>) =>
    recordAdminAction({ adminId: admin.id, action, targetUserId: target.id, targetLabel: label, details });

  try {
    switch (action) {
      case "suspend": {
        const until = resolveEndDate(body);
        if (!until) return NextResponse.json({ error: "Durée de suspension invalide (1 jour à 10 ans)." }, { status: 400 });
        const reason = text(body.reason, 500);
        if (!reason) return NextResponse.json({ error: "Indiquez le motif de la suspension." }, { status: 400 });
        await suspendUser(target.id, until, reason);
        const emailed = notify && (await sendAccountNotice(recipient, { kind: "suspended", until, reason }));
        await audit({ until: until.toISOString(), reason, emailed });
        return NextResponse.json({ ok: true, emailed, message: `Compte suspendu jusqu'au ${formatDateFr(until)}.` });
      }
      case "unsuspend": {
        await unsuspendUser(target.id);
        const emailed = notify && (await sendAccountNotice(recipient, { kind: "reactivated" }));
        await audit({ emailed });
        return NextResponse.json({ ok: true, emailed, message: "Compte réactivé." });
      }
      case "delete": {
        if (text(body.confirm, 254).toLowerCase() !== target.email.toLowerCase()) {
          return NextResponse.json({ error: "Saisissez l'adresse e-mail du compte pour confirmer." }, { status: 400 });
        }
        const reason = text(body.reason, 500);
        // L'e-mail part avant la suppression : ensuite, l'adresse n'existe plus chez nous.
        const emailed = notify && (await sendAccountNotice(recipient, { kind: "deleted", reason }));
        await pgRepo.deleteUserById(target.id);
        await audit({ reason, emailed });
        return NextResponse.json({ ok: true, emailed, deleted: true, message: "Compte supprimé définitivement." });
      }
      case "grant_badge":
      case "grant_premium": {
        if (!target.agencyId) {
          return NextResponse.json(
            { error: "Ce compte n'a pas encore de profil vendeur : le badge s'affiche sur un profil vendeur." },
            { status: 400 }
          );
        }
        const until = resolveEndDate(body);
        if (!until) return NextResponse.json({ error: "Date d'expiration invalide (1 jour à 10 ans)." }, { status: 400 });
        const plan = action === "grant_premium" ? "premium" : "badge";
        await grantPlan({ adminId: admin.id, userId: target.id, agencyId: target.agencyId, plan, endsAt: until });
        const emailed = notify && (await sendAccountNotice(recipient, { kind: "badge_granted", plan, until }));
        await audit({ plan, until: until.toISOString(), emailed });
        return NextResponse.json({
          ok: true,
          emailed,
          message: `${plan === "premium" ? "Premium" : "Badge Bleu"} offert jusqu'au ${formatDateFr(until)}.`,
        });
      }
      case "revoke_badge": {
        if (!target.agencyId) return NextResponse.json({ error: "Aucun profil vendeur." }, { status: 400 });
        const plan = body.plan === "premium" ? "premium" : body.plan === "badge" ? "badge" : "all";
        const reason = text(body.reason, 500);
        await revokePlans(target.agencyId, plan);
        const emailed = notify && (await sendAccountNotice(recipient, { kind: "badge_revoked", plan, reason }));
        await audit({ plan, reason, emailed });
        return NextResponse.json({ ok: true, emailed, message: "Badge retiré." });
      }
      case "grant_boost": {
        if (!target.agencyId) return NextResponse.json({ error: "Aucun profil vendeur." }, { status: 400 });
        const propertyId = text(body.propertyId, 100);
        const until = resolveEndDate(body);
        if (!propertyId) return NextResponse.json({ error: "Choisissez l'annonce à booster." }, { status: 400 });
        if (!until) return NextResponse.json({ error: "Durée du boost invalide (1 jour à 10 ans)." }, { status: 400 });
        const { title } = await grantBoost({
          adminId: admin.id,
          userId: target.id,
          agencyId: target.agencyId,
          propertyId,
          endsAt: until,
        });
        const emailed = notify && (await sendAccountNotice(recipient, { kind: "boost_granted", propertyTitle: title, until }));
        await audit({ propertyId, title, until: until.toISOString(), emailed });
        return NextResponse.json({ ok: true, emailed, message: `Boost offert jusqu'au ${formatDateFr(until)}.` });
      }
      case "revoke_boost": {
        if (!target.agencyId) return NextResponse.json({ error: "Aucun profil vendeur." }, { status: 400 });
        const result = await revokeBoost(target.agencyId, text(body.promotionId, 100));
        if (!result) return NextResponse.json({ error: "Boost introuvable ou déjà terminé." }, { status: 404 });
        const emailed = notify && (await sendAccountNotice(recipient, { kind: "boost_revoked", propertyTitle: result.title }));
        await audit({ title: result.title, emailed });
        return NextResponse.json({ ok: true, emailed, message: "Boost arrêté." });
      }
      case "message": {
        const subject = text(body.subject, 150);
        const message = text(body.body, 5000);
        if (!subject || !message) {
          return NextResponse.json({ error: "Objet et message sont obligatoires." }, { status: 400 });
        }
        const emailed = await sendAccountNotice(recipient, { kind: "message", subject, body: message });
        await audit({ subject, emailed });
        if (!emailed) {
          return NextResponse.json({ error: "Le message n'a pas pu être envoyé. Vérifiez la configuration e-mail." }, { status: 502 });
        }
        return NextResponse.json({ ok: true, emailed, message: "Message envoyé." });
      }
      case "marketing_optout":
      case "marketing_optin": {
        await setMarketingOptOut(target.id, action === "marketing_optout");
        await audit({});
        return NextResponse.json({
          ok: true,
          emailed: false,
          message: action === "marketing_optout" ? "Ne recevra plus les campagnes." : "Recevra à nouveau les campagnes.",
        });
      }
      default:
        return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    }
  } catch (error) {
    console.error(`Action administrateur « ${action} » impossible.`, error);
    const message = error instanceof Error && /annonce/.test(error.message) ? error.message : "L'action a échoué. Réessayez.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Pages publiques (annonces, profils, accueil, plan du site) régénérées après chaque modification réussie.
export const POST = withPublicRefresh(handlePOST);
