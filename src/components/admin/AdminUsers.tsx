"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Ban,
  ChevronLeft,
  ChevronRight,
  Crown,
  Mail,
  MailX,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UserRound,
  Zap,
} from "lucide-react";
import {
  AdminButton,
  AdminCard,
  AdminModal,
  DurationPicker,
  Field,
  StatusPill,
  adminFetch,
  durationPayload,
  formatDateTime,
  formatDay,
  inputClass,
  textareaClass,
} from "@/components/admin/admin-ui";

type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  role: string;
  city: string;
  phone: string;
  authProvider: string;
  createdAt: string | null;
  lastLoginAt: string | null;
  suspendedUntil: string | null;
  suspensionReason: string;
  marketingOptOut: boolean;
  agencyId: string | null;
  agencyName: string | null;
  agencySlug: string | null;
  isVerified: boolean;
  listings: number;
  isOwnerAdmin: boolean;
};

type UserDetail = {
  user: AdminUser;
  properties: Array<{ id: string; title: string; status: string; city: string; boosted: boolean }>;
  subscriptions: Array<{ id: string; plan: string; startsAt: string | null; endsAt: string | null; granted: boolean }>;
  promotions: Array<{ id: string; propertyId: string; title: string; endsAt: string | null; granted: boolean }>;
  payments: Array<{ reference: string; offer: string; amountCents: number; currency: string; status: string; method: string; createdAt: string | null }>;
};

const FILTERS = [
  { id: "all", label: "Tous" },
  { id: "client", label: "Clients" },
  { id: "seller", label: "Particuliers" },
  { id: "agency", label: "Agences" },
  { id: "badge", label: "Badge Bleu" },
  { id: "suspended", label: "Suspendus" },
  { id: "optout", label: "Désabonnés" },
] as const;

const ROLE_LABELS: Record<string, string> = {
  client: "Client",
  seller: "Particulier",
  agency: "Agence",
  admin: "Administrateur",
};

const OFFER_LABELS: Record<string, string> = {
  badge_blue: "Badge Bleu",
  premium: "Premium",
  boost_3d: "Boost 3 jours",
  boost_7d: "Boost 7 jours",
  boost_14d: "Boost 14 jours",
  admin_boost: "Boost offert",
};

const PAYMENT_STATUS: Record<string, { label: string; tone: "green" | "red" | "amber" | "slate" }> = {
  paid: { label: "Payé", tone: "green" },
  pending: { label: "En attente", tone: "amber" },
  failed: { label: "Échoué", tone: "red" },
  cancelled: { label: "Annulé", tone: "slate" },
};

type ActionKind = "suspend" | "badge" | "premium" | "boost" | "message" | "delete" | null;

function Avatar({ user }: { user: Pick<AdminUser, "avatarUrl" | "fullName"> }) {
  const initials = user.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return user.avatarUrl && !user.avatarUrl.includes("ui-avatars.com") ? (
    <img src={user.avatarUrl} alt="" loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1E3A5F] text-xs font-bold text-white">
      {initials || <UserRound className="h-4 w-4" />}
    </span>
  );
}

function UserStatus({ user }: { user: AdminUser }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <StatusPill tone={user.role === "admin" ? "gold" : user.role === "client" ? "slate" : "blue"}>
        {ROLE_LABELS[user.role] ?? user.role}
      </StatusPill>
      {user.isVerified && (
        <StatusPill tone="blue">
          <BadgeCheck className="h-3 w-3" /> Badge
        </StatusPill>
      )}
      {user.suspendedUntil && <StatusPill tone="red">Suspendu</StatusPill>}
      {user.marketingOptOut && <StatusPill tone="slate">Désabonné</StatusPill>}
    </div>
  );
}

export function AdminUsers({ initialFilter = "all" }: { initialFilter?: string }) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState(initialFilter);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ total: number; pageSize: number; users: AdminUser[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => setFilter(initialFilter), [initialFilter]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => setPage(0), [debounced, filter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ q: debounced, filter, page: String(page), pageSize: "20" });
      setResult(await adminFetch(`/api/admin/users?${params.toString()}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Liste indisponible.");
    } finally {
      setLoading(false);
    }
  }, [debounced, filter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <AdminCard
        title="Utilisateurs"
        description={result ? `${result.total.toLocaleString("fr-FR")} compte(s) correspondant(s)` : "Chargement…"}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nom, e-mail, téléphone ou agence…"
              className={`${inputClass} pl-9`}
            />
          </div>
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`h-9 shrink-0 whitespace-nowrap rounded-xl px-3 text-xs font-bold ${
                  filter === item.id ? "bg-[#1E3A5F] text-white" : "border border-slate-200 bg-white text-[#475569]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-rose-700">{error}</p>}

        <ul className={`mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 ${loading ? "opacity-60" : ""}`}>
          {!result && loading
            ? Array.from({ length: 5 }).map((_, i) => <li key={i} className="h-16 animate-pulse bg-slate-50" />)
            : result?.users.length === 0
            ? [<li key="empty" className="p-6 text-center text-sm text-[#64748B]">Aucun utilisateur trouvé.</li>]
            : result?.users.map((user) => (
                <li key={user.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(user.id)}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-[#F8FAFC]"
                  >
                    <Avatar user={user} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate text-sm font-bold text-[#0F172A]">{user.fullName}</span>
                        <UserStatus user={user} />
                      </div>
                      <p className="truncate text-xs text-[#64748B]">
                        {user.email}
                        {user.agencyName ? ` · ${user.agencyName}` : ""}
                      </p>
                    </div>
                    <div className="hidden shrink-0 text-right text-[11px] text-[#64748B] sm:block">
                      <div>Inscrit le {formatDay(user.createdAt)}</div>
                      <div>{user.listings} annonce(s)</div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8]" />
                  </button>
                </li>
              ))}
        </ul>

        {pages > 1 && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <AdminButton tone="secondary" className="h-9 px-3" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" /> Précédent
            </AdminButton>
            <span className="text-xs font-semibold text-[#64748B]">
              Page {page + 1} / {pages}
            </span>
            <AdminButton tone="secondary" className="h-9 px-3" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
              Suivant <ChevronRight className="h-4 w-4" />
            </AdminButton>
          </div>
        )}
      </AdminCard>

      {selectedId && (
        <UserDetailModal
          userId={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={() => void load()}
          onDeleted={() => {
            setSelectedId(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

function UserDetailModal({
  userId,
  onClose,
  onChanged,
  onDeleted,
}: {
  userId: string;
  onClose: () => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [action, setAction] = useState<ActionKind>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await adminFetch<UserDetail>(`/api/admin/users/${encodeURIComponent(userId)}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Utilisateur introuvable.");
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      setNotice(null);
      try {
        const result = await adminFetch<{ message?: string; emailed?: boolean; deleted?: boolean }>(
          `/api/admin/users/${encodeURIComponent(userId)}`,
          { body }
        );
        const mailNote =
          result.emailed === true
            ? " L'utilisateur a été prévenu par e-mail."
            : result.emailed === false && body.action !== "marketing_optout" && body.action !== "marketing_optin"
            ? " (E-mail non envoyé : vérifiez la configuration.)"
            : "";
        setAction(null);
        if (result.deleted) {
          onDeleted();
          return;
        }
        setNotice({ tone: "ok", text: `${result.message ?? "Action effectuée."}${mailNote}` });
        await load();
        onChanged();
      } catch (err) {
        setNotice({ tone: "error", text: err instanceof Error ? err.message : "Action impossible." });
      } finally {
        setBusy(false);
      }
    },
    [userId, load, onChanged, onDeleted]
  );

  const user = detail?.user;
  const badgeSub = detail?.subscriptions.find((s) => s.plan === "badge" || s.plan === "premium");

  return (
    <>
    <AdminModal
      open
      wide
      onClose={onClose}
      title={user ? user.fullName : "Utilisateur"}
      description={user ? user.email : undefined}
    >
      {error ? (
        <p className="text-sm text-rose-700">{error}</p>
      ) : !detail || !user ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
      ) : (
        <div className="space-y-5">
          {notice && (
            <div
              className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                notice.tone === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"
              }`}
            >
              {notice.text}
            </div>
          )}

          <div className="flex items-start gap-3">
            <Avatar user={user} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <UserStatus user={user} />
              <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-[#475569] sm:grid-cols-2">
                <div>
                  <dt className="inline text-[#94A3B8]">Inscription : </dt>
                  <dd className="inline">{formatDateTime(user.createdAt)}</dd>
                </div>
                <div>
                  <dt className="inline text-[#94A3B8]">Dernière connexion : </dt>
                  <dd className="inline">{formatDateTime(user.lastLoginAt)}</dd>
                </div>
                {user.phone && (
                  <div>
                    <dt className="inline text-[#94A3B8]">WhatsApp : </dt>
                    <dd className="inline">+{user.phone}</dd>
                  </div>
                )}
                <div>
                  <dt className="inline text-[#94A3B8]">Ville : </dt>
                  <dd className="inline">{user.city || "—"}</dd>
                </div>
                {user.agencyName && (
                  <div className="sm:col-span-2">
                    <dt className="inline text-[#94A3B8]">Profil vendeur : </dt>
                    <dd className="inline font-semibold text-[#0F172A]">
                      {user.agencySlug ? (
                        <a href={`/agences/${user.agencySlug}`} target="_blank" rel="noreferrer" className="underline">
                          {user.agencyName}
                        </a>
                      ) : (
                        user.agencyName
                      )}{" "}
                      · {user.listings} annonce(s)
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {user.suspendedUntil && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              Suspendu jusqu&apos;au <strong>{formatDateTime(user.suspendedUntil)}</strong>
              {user.suspensionReason && <> · Motif : {user.suspensionReason}</>}
            </div>
          )}

          {user.isOwnerAdmin ? (
            <p className="rounded-xl bg-[#FFF7E6] p-3 text-sm text-[#7A5A1C]">
              C&apos;est le compte administrateur : il ne peut pas être suspendu ni supprimé.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {user.suspendedUntil ? (
                <AdminButton tone="success" loading={busy} onClick={() => void run({ action: "unsuspend" })}>
                  <RotateCcw className="h-4 w-4" /> Réactiver
                </AdminButton>
              ) : (
                <AdminButton tone="secondary" onClick={() => setAction("suspend")}>
                  <Ban className="h-4 w-4 text-rose-600" /> Suspendre
                </AdminButton>
              )}
              <AdminButton tone="secondary" onClick={() => setAction("badge")} disabled={!user.agencyId}>
                <BadgeCheck className="h-4 w-4 text-[#1877F2]" /> Offrir badge
              </AdminButton>
              <AdminButton tone="secondary" onClick={() => setAction("premium")} disabled={!user.agencyId}>
                <Crown className="h-4 w-4 text-[#C5A059]" /> Offrir Premium
              </AdminButton>
              <AdminButton tone="secondary" onClick={() => setAction("boost")} disabled={!detail.properties.length}>
                <Zap className="h-4 w-4 text-[#F59E0B]" /> Offrir un boost
              </AdminButton>
              <AdminButton tone="secondary" onClick={() => setAction("message")}>
                <Send className="h-4 w-4 text-[#1E3A5F]" /> Écrire
              </AdminButton>
              <AdminButton tone="secondary" className="text-rose-600" onClick={() => setAction("delete")}>
                <Trash2 className="h-4 w-4" /> Supprimer
              </AdminButton>
            </div>
          )}
          {!user.agencyId && !user.isOwnerAdmin && (
            <p className="text-[11px] text-[#64748B]">
              Badge, Premium et boost s&apos;appliquent à un profil vendeur : ce compte n&apos;en a pas encore.
            </p>
          )}

          {(detail.subscriptions.length > 0 || detail.promotions.length > 0) && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Avantages actifs</h4>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {detail.subscriptions.map((sub) => (
                  <li key={sub.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                    <span className="font-semibold text-[#0F172A]">
                      {sub.plan === "premium" ? "Premium" : "Badge Bleu"}{" "}
                      {sub.granted && <StatusPill tone="gold">Offert</StatusPill>}
                    </span>
                    <span className="text-xs text-[#64748B]">
                      {sub.endsAt && new Date(sub.endsAt).getUTCFullYear() >= 2099 ? "permanent" : <>jusqu&apos;au {formatDateTime(sub.endsAt)}</>}
                    </span>
                  </li>
                ))}
                {detail.promotions.map((promo) => (
                  <li key={promo.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                    <span className="min-w-0 truncate font-semibold text-[#0F172A]">
                      Boost · {promo.title} {promo.granted && <StatusPill tone="gold">Offert</StatusPill>}
                    </span>
                    <span className="flex items-center gap-2 text-xs text-[#64748B]">
                      jusqu&apos;au {formatDay(promo.endsAt)}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void run({ action: "revoke_boost", promotionId: promo.id })}
                        className="font-bold text-rose-600 underline"
                      >
                        Arrêter
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
              {badgeSub && (
                <AdminButton
                  tone="secondary"
                  className="h-9 text-rose-600"
                  loading={busy}
                  onClick={() => void run({ action: "revoke_badge", plan: "all" })}
                >
                  Retirer Badge / Premium
                </AdminButton>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {user.marketingOptOut ? (
              <AdminButton tone="ghost" className="h-9 px-2 text-xs" loading={busy} onClick={() => void run({ action: "marketing_optin" })}>
                <Mail className="h-4 w-4" /> Réabonner aux campagnes
              </AdminButton>
            ) : (
              !user.isOwnerAdmin && (
                <AdminButton tone="ghost" className="h-9 px-2 text-xs" loading={busy} onClick={() => void run({ action: "marketing_optout" })}>
                  <MailX className="h-4 w-4" /> Exclure des campagnes
                </AdminButton>
              )
            )}
          </div>

          {detail.payments.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Derniers paiements</h4>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
                {detail.payments.map((p) => (
                  <li key={p.reference} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="min-w-0 truncate">
                      <span className="font-semibold text-[#0F172A]">{OFFER_LABELS[p.offer] ?? p.offer}</span> · {formatDay(p.createdAt)}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 font-bold">
                      {p.method === "admin_grant"
                        ? "Offert"
                        : `${(p.amountCents / 100).toLocaleString("fr-FR")} ${p.currency === "CDF" ? "FC" : "$"}`}
                      <StatusPill tone={PAYMENT_STATUS[p.status]?.tone ?? "slate"}>{PAYMENT_STATUS[p.status]?.label ?? p.status}</StatusPill>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </AdminModal>
      {user && detail && (
        <ActionDialog
          kind={action}
          user={user}
          properties={detail.properties.filter((p) => p.status === "active")}
          busy={busy}
          onClose={() => setAction(null)}
          onSubmit={(body) => void run(body)}
        />
      )}
    </>
  );
}

function ActionDialog({
  kind,
  user,
  properties,
  busy,
  onClose,
  onSubmit,
}: {
  kind: ActionKind;
  user: AdminUser;
  properties: Array<{ id: string; title: string; city: string; boosted: boolean }>;
  busy: boolean;
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
}) {
  const [duration, setDuration] = useState<{ days: number | null; until: string }>({ days: 7, until: "" });
  const [reason, setReason] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState("");

  useEffect(() => {
    if (!kind) return;
    setDuration({ days: kind === "suspend" ? 7 : kind === "boost" ? 7 : 30, until: "" });
    setReason("");
    setPropertyId(properties[0]?.id ?? "");
    setSubject("");
    setMessage("");
    setConfirm("");
  }, [kind, properties]);

  const durationOk = duration.days !== null || Boolean(duration.until);

  const config = useMemo(() => {
    switch (kind) {
      case "suspend":
        return {
          title: "Suspendre le compte",
          description: "La personne est déconnectée, ne peut plus se connecter et ses annonces sont masquées jusqu'à la date choisie.",
          submit: "Suspendre",
          tone: "danger" as const,
          valid: durationOk && reason.trim().length > 2,
          body: () => ({ action: "suspend", reason, ...durationPayload(duration) }),
          presets: [
            { days: 1, label: "24 h" },
            { days: 3, label: "3 jours" },
            { days: 7, label: "7 jours" },
            { days: 30, label: "30 jours" },
            { days: 90, label: "90 jours" },
          ],
        };
      case "badge":
      case "premium":
        return {
          title: kind === "premium" ? "Offrir Premium" : "Offrir le Badge Bleu",
          description:
            kind === "premium"
              ? "Premium inclut le Badge Bleu et les statistiques détaillées. Gratuit pour l'utilisateur."
              : "Le badge apparaît immédiatement sur le profil, les annonces et les Stories. Gratuit pour l'utilisateur.",
          submit: "Offrir",
          tone: "primary" as const,
          valid: durationOk,
          body: () => ({ action: kind === "premium" ? "grant_premium" : "grant_badge", ...durationPayload(duration) }),
          presets: [
            { days: 7, label: "7 jours" },
            { days: 30, label: "1 mois" },
            { days: 90, label: "3 mois" },
            { days: 180, label: "6 mois" },
            { days: 365, label: "1 an" },
          ],
        };
      case "boost":
        return {
          title: "Offrir un boost",
          description: "L'annonce passe en position sponsorisée, gratuitement, jusqu'à la date choisie.",
          submit: "Offrir le boost",
          tone: "gold" as const,
          valid: durationOk && Boolean(propertyId),
          body: () => ({ action: "grant_boost", propertyId, ...durationPayload(duration) }),
          presets: [
            { days: 3, label: "3 jours" },
            { days: 7, label: "7 jours" },
            { days: 14, label: "14 jours" },
            { days: 30, label: "30 jours" },
          ],
        };
      case "message":
        return {
          title: "Écrire à l'utilisateur",
          description: `Un e-mail aux couleurs d'ActuHome est envoyé à ${user.email}.`,
          submit: "Envoyer",
          tone: "primary" as const,
          valid: subject.trim().length > 2 && message.trim().length > 5,
          body: () => ({ action: "message", subject, body: message }),
          presets: [],
        };
      case "delete":
        return {
          title: "Supprimer définitivement",
          description: "Le compte, ses annonces, ses Stories et ses médias sont supprimés. Cette action est irréversible.",
          submit: "Supprimer définitivement",
          tone: "danger" as const,
          valid: confirm.trim().toLowerCase() === user.email.toLowerCase(),
          body: () => ({ action: "delete", reason, confirm }),
          presets: [],
        };
      default:
        return null;
    }
  }, [kind, durationOk, reason, duration, propertyId, subject, message, confirm, user.email]);

  if (!kind || !config) return null;

  return (
    <AdminModal
      open
      onClose={onClose}
      title={config.title}
      description={config.description}
      footer={
        <>
          <AdminButton tone="secondary" onClick={onClose}>
            Annuler
          </AdminButton>
          <AdminButton tone={config.tone} loading={busy} disabled={!config.valid} onClick={() => onSubmit(config.body())}>
            {config.submit}
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        {kind === "boost" && (
          <Field label="Annonce à booster">
            <select value={propertyId} onChange={(event) => setPropertyId(event.target.value)} className={inputClass}>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} · {p.city}
                  {p.boosted ? " (déjà boostée)" : ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        {config.presets.length > 0 && (
          <Field label={kind === "suspend" ? "Durée de la suspension" : "Durée"}>
            <DurationPicker presets={config.presets} value={duration} onChange={setDuration} />
          </Field>
        )}
        {(kind === "suspend" || kind === "delete") && (
          <Field
            label={kind === "suspend" ? "Motif (communiqué à l'utilisateur)" : "Motif (facultatif, communiqué à l'utilisateur)"}
          >
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className={textareaClass}
              placeholder={kind === "suspend" ? "Ex. : annonces frauduleuses signalées à plusieurs reprises" : "Ex. : demande de l'utilisateur"}
            />
          </Field>
        )}
        {kind === "message" && (
          <>
            <Field label="Objet">
              <input value={subject} maxLength={150} onChange={(event) => setSubject(event.target.value)} className={inputClass} />
            </Field>
            <Field label="Message" hint="Astuce : **texte** pour mettre en gras.">
              <textarea rows={7} maxLength={5000} value={message} onChange={(event) => setMessage(event.target.value)} className={textareaClass} />
            </Field>
          </>
        )}
        {kind === "delete" && (
          <Field label={<>Pour confirmer, saisissez <strong>{user.email}</strong></>}>
            <input value={confirm} onChange={(event) => setConfirm(event.target.value)} className={inputClass} autoComplete="off" />
          </Field>
        )}
        <p className="flex items-center gap-1.5 rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
          <Mail className="h-4 w-4 shrink-0 text-[#1E3A5F]" />
          Un e-mail est envoyé automatiquement à l&apos;utilisateur.
        </p>
      </div>
    </AdminModal>
  );
}
