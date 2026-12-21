"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileText,
  ImagePlus,
  Loader2,
  Megaphone,
  Monitor,
  Pause,
  MailCheck,
  Pencil,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Users,
} from "lucide-react";
import {
  AdminButton,
  AdminCard,
  AdminModal,
  Field,
  StatusPill,
  adminFetch,
  formatDateTime,
  inputClass,
  textareaClass,
} from "@/components/admin/admin-ui";
import { useActuHome } from "@/context/ActuHomeContext";
import { compressImageFile } from "@/lib/image-compression";
import { dataUrlToBlob, uploadMediaFile } from "@/lib/media-upload";
import { analyzeDeliverability, type DeliverabilityReport } from "@/lib/email-deliverability";

type DeliveryInfo = {
  configured: boolean;
  provider: "gmail" | "smtp" | "resend" | null;
  senderDomain: string;
  freeMailbox: boolean;
  sandboxDomain: boolean;
};

/** Gmail gratuit : environ 500 destinataires par jour. */
const DAILY_SEND_LIMIT = 500;

const AUDIENCES = {
  all: "Tous les utilisateurs",
  clients: "Clients (acheteurs et locataires)",
  sellers: "Vendeurs et agences",
  sellers_without_badge: "Vendeurs sans Badge Bleu",
  verified: "Comptes avec Badge Bleu",
  inactive_30d: "Inactifs depuis 30 jours",
  new_30d: "Inscrits ces 30 derniers jours",
} as const;
type Audience = keyof typeof AUDIENCES;

const KINDS = { news: "Nouveauté", promo: "Promotion", info: "Information" } as const;
type Kind = keyof typeof KINDS;

type Campaign = {
  id: string;
  name: string;
  subject: string;
  preheader: string;
  kind: Kind;
  headline: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  promoCode: string;
  promoDetail: string;
  audience: Audience;
  status: "draft" | "sending" | "sent" | "cancelled";
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  pendingCount: number;
  createdAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
};

type Draft = Omit<Campaign, "status" | "totalRecipients" | "sentCount" | "failedCount" | "pendingCount" | "createdAt" | "startedAt" | "completedAt" | "id"> & {
  id?: string;
};

const EMPTY_DRAFT: Draft = {
  name: "",
  subject: "",
  preheader: "",
  kind: "news",
  headline: "",
  body: "",
  imageUrl: "",
  ctaLabel: "",
  ctaUrl: "",
  promoCode: "",
  promoDetail: "",
  audience: "all",
};

const TEMPLATES: Array<{ label: string; icon: React.ReactNode; draft: Partial<Draft> }> = [
  {
    label: "Nouvelle fonctionnalité",
    icon: <Sparkles className="h-4 w-4" />,
    draft: {
      kind: "news",
      name: "Nouvelle fonctionnalité",
      subject: "Nouveau sur ActuHome : découvrez ce qui change",
      preheader: "Une nouveauté pensée pour vous faire gagner du temps.",
      headline: "Bonjour {prenom}, ActuHome s'améliore !",
      body:
        "Nous venons de lancer une nouvelle fonctionnalité pour vous aider à trouver ou vendre un bien plus vite.\n\n**Ce qui change pour vous :**\n- …\n- …\n\nMerci de faire confiance à ActuHome.",
      ctaLabel: "Découvrir",
      ctaUrl: "/",
      audience: "all",
    },
  },
  {
    label: "Promotion Badge Bleu",
    icon: <Tag className="h-4 w-4" />,
    draft: {
      kind: "promo",
      name: "Promotion Badge Bleu",
      subject: "{prenom}, votre Badge Bleu à prix réduit",
      preheader: "Inspirez confiance à vos acheteurs dès aujourd'hui.",
      headline: "Le Badge Bleu à prix réduit",
      body:
        "Bonjour {prenom},\n\nLes annonces avec le **Badge Bleu** inspirent davantage confiance et reçoivent plus de contacts WhatsApp : les acheteurs savent que votre identité a été vérifiée par notre équipe.\n\nJusqu'à la fin du mois, le badge est proposé à un prix réduit. La vérification se fait directement depuis votre espace vendeur.\n\nÀ bientôt sur ActuHome.",
      ctaLabel: "Voir le Badge Bleu",
      ctaUrl: "/tarifs?offer=badge_blue",
      audience: "sellers_without_badge",
    },
  },
  {
    label: "Réduction sur les boosts",
    icon: <Megaphone className="h-4 w-4" />,
    draft: {
      kind: "promo",
      name: "Réduction boosts",
      subject: "{prenom}, mettez vos annonces en avant",
      preheader: "Vos biens en tête des résultats de votre ville, à prix réduit.",
      headline: "Vos annonces en tête des résultats",
      body: "Bonjour {prenom},\n\nUne annonce mise en avant apparaît en premier auprès des acheteurs et locataires de votre ville, et reçoit en moyenne beaucoup plus de visites.\n\nCe mois-ci, la mise en avant est proposée à un prix réduit. Vous choisissez l'annonce et la durée depuis votre espace vendeur.\n\nÀ bientôt sur ActuHome.",
      ctaLabel: "Booster une annonce",
      ctaUrl: "/tarifs",
      audience: "sellers",
    },
  },
  {
    label: "Message libre",
    icon: <FileText className="h-4 w-4" />,
    draft: { kind: "info", name: "", subject: "", headline: "", body: "", ctaLabel: "", ctaUrl: "", audience: "all" },
  },
];

function statusPill(campaign: Campaign) {
  switch (campaign.status) {
    case "draft":
      return <StatusPill tone="slate">Brouillon</StatusPill>;
    case "sending":
      return <StatusPill tone="amber">Envoi en cours</StatusPill>;
    case "sent":
      return <StatusPill tone="green">Envoyée</StatusPill>;
    default:
      return <StatusPill tone="red">Arrêtée</StatusPill>;
  }
}

function Progress({ campaign }: { campaign: Campaign }) {
  const total = Math.max(1, campaign.totalRecipients);
  const sent = (campaign.sentCount / total) * 100;
  const failed = (campaign.failedCount / total) * 100;
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${sent}%` }} />
        <div className="h-full bg-rose-400 transition-[width] duration-500" style={{ width: `${failed}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-[#64748B]">
        <strong className="text-emerald-700">{campaign.sentCount}</strong> envoyé(s)
        {campaign.failedCount > 0 && (
          <>
            {" · "}
            <strong className="text-rose-600">{campaign.failedCount}</strong> échec(s)
          </>
        )}
        {campaign.pendingCount > 0 && <> · {campaign.pendingCount} en attente</>} · {campaign.totalRecipients} destinataire(s)
      </p>
    </div>
  );
}

export function AdminMarketing() {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [audiences, setAudiences] = useState<Record<Audience, number> | null>(null);
  const [sentToday, setSentToday] = useState(0);
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [delivery, setDelivery] = useState<DeliveryInfo | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Draft | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await adminFetch<{
        campaigns: Campaign[];
        audiences: Record<Audience, number>;
        sentToday: number;
        emailConfigured: boolean;
        delivery?: DeliveryInfo;
      }>("/api/admin/marketing");
      setCampaigns(data.campaigns);
      setAudiences(data.audiences);
      setSentToday(data.sentToday);
      setEmailConfigured(data.emailConfigured);
      setDelivery(data.delivery ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Campagnes indisponibles.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updateCampaign = useCallback((campaign: Campaign) => {
    setCampaigns((current) => {
      if (!current) return [campaign];
      const exists = current.some((c) => c.id === campaign.id);
      return exists ? current.map((c) => (c.id === campaign.id ? campaign : c)) : [campaign, ...current];
    });
  }, []);

  if (editing) {
    return (
      <CampaignEditor
        initial={editing}
        audiences={audiences}
        sentToday={sentToday}
        onBack={() => {
          setEditing(null);
          void load();
        }}
        onLaunched={(campaign) => {
          setEditing(null);
          updateCampaign(campaign);
          setSendingId(campaign.id);
        }}
      />
    );
  }

  const remainingToday = Math.max(0, DAILY_SEND_LIMIT - sentToday);

  return (
    <div className="space-y-5">
      {!emailConfigured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          L&apos;envoi d&apos;e-mails n&apos;est pas configuré sur le serveur.
        </div>
      )}

      {delivery?.configured && <DeliveryStatus info={delivery} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#64748B]">Destinataires joignables</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#0F172A]">{audiences?.all ?? "—"}</p>
          <p className="text-[11px] text-[#64748B]">Comptes actifs et abonnés aux actualités</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#64748B]">Envoyés aujourd&apos;hui</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#0F172A]">
            {sentToday} <span className="text-sm font-semibold text-[#94A3B8]">/ {DAILY_SEND_LIMIT}</span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-[#1E3A5F]" style={{ width: `${Math.min(100, (sentToday / DAILY_SEND_LIMIT) * 100)}%` }} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#64748B]">Campagnes envoyées</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#0F172A]">
            {campaigns?.filter((c) => c.status === "sent").length ?? "—"}
          </p>
          <p className="text-[11px] text-[#64748B]">{remainingToday} envoi(s) encore possible(s) aujourd&apos;hui</p>
        </div>
      </div>

      <AdminCard
        title="Nouvelle campagne"
        description="Annoncez une nouveauté ou une réduction à vos utilisateurs, en un seul envoi."
      >
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {TEMPLATES.map((template) => (
            <button
              key={template.label}
              type="button"
              onClick={() => setEditing({ ...EMPTY_DRAFT, ...template.draft })}
              className="flex min-h-[72px] flex-col items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 text-left hover:border-[#1E3A5F] hover:bg-white"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#1E3A5F] shadow-sm">
                {template.icon}
              </span>
              <span className="text-sm font-bold text-[#0F172A]">{template.label}</span>
            </button>
          ))}
        </div>
      </AdminCard>

      <AdminCard title="Historique des campagnes">
        {error && <p className="text-sm text-rose-700">{error}</p>}
        {!campaigns ? (
          <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
        ) : campaigns.length === 0 ? (
          <p className="text-sm text-[#64748B]">Aucune campagne pour le moment. Choisissez un modèle ci-dessus pour commencer.</p>
        ) : (
          <ul className="space-y-3">
            {campaigns.map((campaign) => (
              <CampaignRow
                key={campaign.id}
                campaign={campaign}
                onEdit={() => setEditing({ ...campaign })}
                onChanged={(updated) => (updated ? updateCampaign(updated) : void load())}
                onResume={() => setSendingId(campaign.id)}
              />
            ))}
          </ul>
        )}
      </AdminCard>

      {sendingId && (
        <SendProgress
          campaignId={sendingId}
          onUpdate={updateCampaign}
          onClose={() => {
            setSendingId(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

function CampaignRow({
  campaign,
  onEdit,
  onChanged,
  onResume,
}: {
  campaign: Campaign;
  onEdit: () => void;
  onChanged: (campaign?: Campaign) => void;
  onResume: () => void;
}) {
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  async function act(action: string) {
    setBusy(action);
    setMessage("");
    try {
      const result = await adminFetch<{ campaign?: Campaign; message?: string; deleted?: boolean }>(
        `/api/admin/marketing/${campaign.id}`,
        { body: { action } }
      );
      setMessage(result.message ?? "");
      onChanged(result.deleted ? undefined : action === "duplicate" ? undefined : result.campaign);
      if (action === "retry") onResume();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Action impossible.");
    } finally {
      setBusy("");
    }
  }

  return (
    <li className="rounded-2xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-bold text-[#0F172A]">{campaign.name}</span>
            {statusPill(campaign)}
            <StatusPill tone="gold">{KINDS[campaign.kind]}</StatusPill>
          </div>
          <p className="mt-0.5 truncate text-xs text-[#475569]">Objet : {campaign.subject}</p>
          <p className="text-[11px] text-[#94A3B8]">
            <Users className="mr-1 inline h-3 w-3" />
            {AUDIENCES[campaign.audience]} ·{" "}
            {campaign.startedAt ? `envoyée le ${formatDateTime(campaign.startedAt)}` : `créée le ${formatDateTime(campaign.createdAt)}`}
          </p>
        </div>
      </div>
      {campaign.status !== "draft" && (
        <div className="mt-3">
          <Progress campaign={campaign} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {campaign.status === "draft" && (
          <>
            <AdminButton className="h-9 px-3" onClick={onEdit}>
              <Pencil className="h-4 w-4" /> Modifier et envoyer
            </AdminButton>
            <AdminButton tone="secondary" className="h-9 px-3 text-rose-600" loading={busy === "delete"} onClick={() => void act("delete")}>
              <Trash2 className="h-4 w-4" /> Supprimer
            </AdminButton>
          </>
        )}
        {campaign.status === "sending" && (
          <>
            <AdminButton className="h-9 px-3" onClick={onResume}>
              <Play className="h-4 w-4" /> Poursuivre l&apos;envoi
            </AdminButton>
            <AdminButton tone="secondary" className="h-9 px-3" loading={busy === "cancel"} onClick={() => void act("cancel")}>
              <Pause className="h-4 w-4" /> Arrêter
            </AdminButton>
          </>
        )}
        {campaign.failedCount > 0 && campaign.status !== "cancelled" && (
          <AdminButton tone="secondary" className="h-9 px-3" loading={busy === "retry"} onClick={() => void act("retry")}>
            <RotateCcw className="h-4 w-4" /> Relancer les échecs
          </AdminButton>
        )}
        <AdminButton tone="ghost" className="h-9 px-3" loading={busy === "duplicate"} onClick={() => void act("duplicate")}>
          <Copy className="h-4 w-4" /> Dupliquer
        </AdminButton>
      </div>
      {message && <p className="mt-2 text-xs font-semibold text-[#1E3A5F]">{message}</p>}
    </li>
  );
}

/** Envoie les lots un par un tant que la fenêtre reste ouverte. */
function SendProgress({
  campaignId,
  onUpdate,
  onClose,
}: {
  campaignId: string;
  onUpdate: (campaign: Campaign) => void;
  onClose: () => void;
}) {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [state, setState] = useState<"running" | "done" | "paused" | "quota" | "error">("running");
  const [error, setError] = useState("");
  const stopRef = useRef(false);

  useEffect(() => {
    stopRef.current = false;
    let cancelled = false;
    (async () => {
      try {
        const initial = await adminFetch<{ campaign: Campaign }>(`/api/admin/marketing/${campaignId}`);
        if (cancelled) return;
        setCampaign(initial.campaign);
        let current = initial.campaign;
        let failures = 0;
        while (!cancelled && !stopRef.current && current.status === "sending") {
          try {
            const result = await adminFetch<{ campaign: Campaign; quotaHit: boolean; processed: number }>(
              `/api/admin/marketing/${campaignId}`,
              { body: { action: "process" } }
            );
            failures = 0;
            current = result.campaign;
            setCampaign(current);
            onUpdate(current);
            if (result.quotaHit) {
              setState("quota");
              return;
            }
            if (result.processed === 0 && current.status === "sending") {
              // Un autre onglet traite le lot en cours : on patiente un instant.
              await new Promise((resolve) => setTimeout(resolve, 4000));
            }
          } catch (err) {
            failures += 1;
            if (failures >= 3) throw err;
            await new Promise((resolve) => setTimeout(resolve, 2500));
          }
        }
        if (!cancelled) setState(stopRef.current ? "paused" : "done");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Envoi interrompu.");
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaignId, onUpdate]);

  const running = state === "running";
  return (
    <AdminModal
      open
      onClose={() => {
        stopRef.current = true;
        onClose();
      }}
      title={running ? "Envoi en cours…" : state === "done" ? "Campagne envoyée" : "Envoi interrompu"}
      description={campaign?.name}
      footer={
        running ? (
          <AdminButton
            tone="secondary"
            onClick={() => {
              stopRef.current = true;
            }}
          >
            <Pause className="h-4 w-4" /> Mettre en pause
          </AdminButton>
        ) : (
          <AdminButton onClick={onClose}>Fermer</AdminButton>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          {running ? (
            <Loader2 className="h-8 w-8 shrink-0 animate-spin text-[#1E3A5F]" />
          ) : state === "done" ? (
            <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-500" />
          ) : (
            <Pause className="h-8 w-8 shrink-0 text-amber-500" />
          )}
          <p className="text-sm leading-6 text-[#334155]">
            {running
              ? "Les e-mails partent par petits lots pour préserver votre réputation d'expéditeur. Gardez cette page ouverte jusqu'à la fin."
              : state === "done"
              ? "Tous les e-mails ont été traités."
              : state === "quota"
              ? "La limite quotidienne d'envoi de votre messagerie est atteinte. Les destinataires restants sont conservés : reprenez l'envoi demain avec « Poursuivre l'envoi »."
              : state === "paused"
              ? "Envoi en pause. Vous pourrez le reprendre à tout moment avec « Poursuivre l'envoi »."
              : error}
          </p>
        </div>
        {campaign && <Progress campaign={campaign} />}
      </div>
    </AdminModal>
  );
}

function CampaignEditor({
  initial,
  audiences,
  sentToday,
  onBack,
  onLaunched,
}: {
  initial: Draft;
  audiences: Record<Audience, number> | null;
  sentToday: number;
  onBack: () => void;
  onLaunched: (campaign: Campaign) => void;
}) {
  const { currentUser } = useActuHome();
  const [draft, setDraft] = useState<Draft>(initial);
  const [previewHtml, setPreviewHtml] = useState("");
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const recipients = audiences?.[draft.audience] ?? 0;

  // Aperçu exact (même rendu que l'e-mail envoyé), rafraîchi pendant la saisie.
  const previewKey = useMemo(() => JSON.stringify({ ...draft, id: undefined, name: undefined }), [draft]);
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const result = await adminFetch<{ html: string }>("/api/admin/marketing/preview", { body: JSON.parse(previewKey) });
        setPreviewHtml(result.html);
      } catch {
        // l'aperçu se mettra à jour à la prochaine saisie valide
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [previewKey]);

  async function save(): Promise<Campaign | null> {
    setBusy("save");
    setNotice(null);
    try {
      const result = await adminFetch<{ campaign: Campaign }>("/api/admin/marketing", { body: draft });
      setDraft((d) => ({ ...d, id: result.campaign.id }));
      return result.campaign;
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Enregistrement impossible." });
      return null;
    } finally {
      setBusy("");
    }
  }

  async function sendTest() {
    const campaign = await save();
    if (!campaign) return;
    setBusy("test");
    try {
      const result = await adminFetch<{ message: string }>(`/api/admin/marketing/${campaign.id}`, { body: { action: "test" } });
      setNotice({ tone: "ok", text: result.message });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Test impossible." });
    } finally {
      setBusy("");
    }
  }

  async function launch() {
    const campaign = await save();
    if (!campaign) return;
    setBusy("launch");
    try {
      const result = await adminFetch<{ campaign: Campaign }>(`/api/admin/marketing/${campaign.id}`, { body: { action: "launch" } });
      setConfirmOpen(false);
      onLaunched(result.campaign);
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Lancement impossible." });
      setConfirmOpen(false);
    } finally {
      setBusy("");
    }
  }

  async function uploadImage(file: File | undefined) {
    if (!file || !currentUser) return;
    setUploading(true);
    setNotice(null);
    try {
      const { dataUrl } = await compressImageFile(file, { maxWidth: 1200, maxHeight: 800, quality: 0.82, format: "jpeg" });
      const url = await uploadMediaFile(await dataUrlToBlob(dataUrl), currentUser.id, "profiles");
      set("imageUrl", url);
    } catch {
      setNotice({ tone: "error", text: "Image non envoyée. Collez plutôt un lien https vers l'image." });
    } finally {
      setUploading(false);
    }
  }

  const ready = draft.subject.trim() && draft.headline.trim() && draft.body.trim();
  const report = useMemo(() => analyzeDeliverability(draft), [draft]);
  const overQuota = recipients > Math.max(0, DAILY_SEND_LIMIT - sentToday);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AdminButton tone="secondary" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> Campagnes
        </AdminButton>
        <div className="flex flex-wrap gap-2">
          <AdminButton tone="secondary" loading={busy === "save"} onClick={() => void save().then((c) => c && setNotice({ tone: "ok", text: "Brouillon enregistré." }))}>
            Enregistrer
          </AdminButton>
          <AdminButton tone="secondary" loading={busy === "test"} disabled={!ready} onClick={() => void sendTest()}>
            <Send className="h-4 w-4" /> M&apos;envoyer un test
          </AdminButton>
          <AdminButton tone="gold" disabled={!ready || recipients === 0} onClick={() => setConfirmOpen(true)}>
            <Megaphone className="h-4 w-4" /> Envoyer à {recipients}
          </AdminButton>
        </div>
      </div>

      {notice && (
        <div className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${notice.tone === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
          {notice.text}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <AdminCard title="Destinataires">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Public visé">
                <select value={draft.audience} onChange={(e) => set("audience", e.target.value as Audience)} className={inputClass}>
                  {(Object.keys(AUDIENCES) as Audience[]).map((key) => (
                    <option key={key} value={key}>
                      {AUDIENCES[key]} ({audiences?.[key] ?? "…"})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Type de message">
                <select value={draft.kind} onChange={(e) => set("kind", e.target.value as Kind)} className={inputClass}>
                  {(Object.keys(KINDS) as Kind[]).map((key) => (
                    <option key={key} value={key}>
                      {KINDS[key]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <p className="mt-2 text-[11px] text-[#64748B]">
              Les comptes désabonnés et suspendus sont automatiquement exclus.
            </p>
          </AdminCard>

          <AdminCard title="Boîte de réception" description="Ce que la personne voit avant d'ouvrir l'e-mail.">
            <div className="space-y-3">
              <Field label="Objet de l'e-mail *" hint="Court et précis (moins de 60 caractères idéalement). {prenom} est remplacé par le prénom.">
                <input value={draft.subject} maxLength={150} onChange={(e) => set("subject", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Texte d'aperçu" hint="Affiché après l'objet dans Gmail.">
                <input value={draft.preheader} maxLength={150} onChange={(e) => set("preheader", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Nom interne de la campagne" hint="Visible uniquement par vous.">
                <input value={draft.name} maxLength={120} onChange={(e) => set("name", e.target.value)} className={inputClass} />
              </Field>
            </div>
          </AdminCard>

          <AdminCard title="Contenu">
            <div className="space-y-3">
              <Field label="Titre *">
                <input value={draft.headline} maxLength={150} onChange={(e) => set("headline", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Message *" hint="Laissez une ligne vide entre les paragraphes. **texte** = gras. {prenom} = prénom.">
                <textarea rows={8} maxLength={8000} value={draft.body} onChange={(e) => set("body", e.target.value)} className={textareaClass} />
              </Field>
              <Field label="Image (facultative)" hint="Format paysage conseillé (1200 × 600).">
                <div className="flex gap-2">
                  <input
                    value={draft.imageUrl}
                    onChange={(e) => set("imageUrl", e.target.value)}
                    placeholder="https://…"
                    className={`${inputClass} min-w-0 flex-1`}
                  />
                  <label className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-[#1E3A5F] hover:bg-slate-50">
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                    <span className="hidden sm:inline">Importer</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => void uploadImage(e.target.files?.[0])} />
                  </label>
                </div>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Texte du bouton">
                  <input value={draft.ctaLabel} maxLength={40} onChange={(e) => set("ctaLabel", e.target.value)} placeholder="Découvrir" className={inputClass} />
                </Field>
                <Field label="Lien du bouton" hint="/tarifs, /publier… ou https://">
                  <input value={draft.ctaUrl} onChange={(e) => set("ctaUrl", e.target.value)} placeholder="/tarifs" className={inputClass} />
                </Field>
              </div>
            </div>
          </AdminCard>

          <DeliverabilityCard report={report} ready={Boolean(ready)} />

          <AdminCard title="Code promo (facultatif)" description="Met en valeur un code de réduction dans l'e-mail.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code">
                <input
                  value={draft.promoCode}
                  maxLength={30}
                  onChange={(e) => set("promoCode", e.target.value.toUpperCase())}
                  placeholder="BIENVENUE20"
                  className={`${inputClass} font-mono tracking-wider`}
                />
              </Field>
              <Field label="Précision">
                <input
                  value={draft.promoDetail}
                  maxLength={120}
                  onChange={(e) => set("promoDetail", e.target.value)}
                  placeholder="-20 % jusqu'au 31 décembre"
                  className={inputClass}
                />
              </Field>
            </div>
            <p className="mt-2 text-[11px] text-[#64748B]">
              Pour appliquer réellement une réduction sur les prix, activez la promotion dans « Personnalisation › Tarifs ».
            </p>
          </AdminCard>
        </div>

        <div className="xl:sticky xl:top-20 xl:self-start">
          <AdminCard
            title="Aperçu réel"
            description="Exemple pour un destinataire nommé Marie."
            action={
              <div className="flex rounded-xl bg-slate-100 p-1">
                {(["mobile", "desktop"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDevice(d)}
                    className={`flex h-8 w-9 items-center justify-center rounded-lg ${device === d ? "bg-white text-[#1E3A5F] shadow-sm" : "text-[#64748B]"}`}
                    aria-label={d === "mobile" ? "Aperçu mobile" : "Aperçu ordinateur"}
                  >
                    {d === "mobile" ? <Smartphone className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
                  </button>
                ))}
              </div>
            }
          >
            <div className="flex justify-center rounded-2xl bg-slate-100 p-2 sm:p-3">
              {previewHtml ? (
                <iframe
                  title="Aperçu de l'e-mail"
                  srcDoc={previewHtml}
                  sandbox=""
                  className="h-[640px] rounded-xl border border-slate-200 bg-white transition-[width] duration-300"
                  style={{ width: device === "mobile" ? 375 : "100%", maxWidth: "100%" }}
                />
              ) : (
                <div className="flex h-[640px] w-full items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#94A3B8]" />
                </div>
              )}
            </div>
          </AdminCard>
        </div>
      </div>

      <AdminModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirmer l'envoi"
        description="Une fois lancé, l'e-mail part vers tout le public choisi."
        footer={
          <>
            <AdminButton tone="secondary" onClick={() => setConfirmOpen(false)}>
              Annuler
            </AdminButton>
            <AdminButton tone="gold" loading={busy === "launch" || busy === "save"} onClick={() => void launch()}>
              <Megaphone className="h-4 w-4" /> Envoyer maintenant
            </AdminButton>
          </>
        }
      >
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-[#64748B]">Public</dt>
            <dd className="text-right font-semibold">{AUDIENCES[draft.audience]}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[#64748B]">Destinataires</dt>
            <dd className="font-semibold tabular-nums">{recipients}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[#64748B]">Objet</dt>
            <dd className="min-w-0 text-right font-semibold">{draft.subject}</dd>
          </div>
        </dl>
        {report.grade === "risky" && (
          <p className="mt-4 rounded-xl bg-rose-50 p-3 text-xs leading-5 text-rose-800">
            <strong>Risque de spam élevé ({report.score}/100).</strong> Corrigez les points signalés dans « Arrivée en boîte de
            réception » avant d&apos;envoyer : sinon une partie des e-mails risque d&apos;arriver dans les spams.
          </p>
        )}
        {overQuota && (
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            Votre messagerie Gmail permet environ {DAILY_SEND_LIMIT} envois par jour. Les destinataires au-delà de la limite
            seront servis automatiquement quand vous reprendrez l&apos;envoi le lendemain.
          </p>
        )}
        <p className="mt-4 text-xs text-[#64748B]">Conseil : envoyez-vous d&apos;abord un test pour vérifier le rendu.</p>
      </AdminModal>
    </div>
  );
}

const GRADE_STYLE = {
  excellent: { label: "Excellent", bar: "bg-emerald-500", text: "text-emerald-700", pill: "bg-emerald-50 text-emerald-700" },
  good: { label: "Correct", bar: "bg-amber-400", text: "text-amber-700", pill: "bg-amber-50 text-amber-800" },
  risky: { label: "Risqué", bar: "bg-rose-500", text: "text-rose-700", pill: "bg-rose-50 text-rose-700" },
} as const;

const LEVEL_DOT = { high: "bg-rose-500", medium: "bg-amber-400", low: "bg-slate-300" } as const;

function DeliverabilityCard({ report, ready }: { report: DeliverabilityReport; ready: boolean }) {
  const style = GRADE_STYLE[report.grade];
  return (
    <AdminCard
      title="Arrivée en boîte de réception"
      description="Analyse anti-spam du contenu, mise à jour pendant la saisie."
      action={
        ready ? (
          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${style.pill}`}>
            {style.label} · {report.score}/100
          </span>
        ) : null
      }
    >
      {!ready ? (
        <p className="text-sm text-[#64748B]">Renseignez l&apos;objet, le titre et le message pour lancer l&apos;analyse.</p>
      ) : (
        <>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full transition-[width] duration-300 ${style.bar}`} style={{ width: `${report.score}%` }} />
          </div>
          {report.issues.length === 0 ? (
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Aucun signal de spam détecté dans le contenu.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {report.issues.map((issue) => (
                <li key={issue.id} className="flex gap-2.5 text-[13px] leading-5 text-[#334155]">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${LEVEL_DOT[issue.level]}`} aria-hidden />
                  <span>{issue.message}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] leading-4 text-[#64748B]">
            Le contenu compte, mais l&apos;adresse d&apos;envoi compte encore plus : voir l&apos;encadré « Adresse d&apos;envoi » de
            l&apos;onglet Campagnes.
          </p>
        </>
      )}
    </AdminCard>
  );
}

function DeliveryStatus({ info }: { info: DeliveryInfo }) {
  const [open, setOpen] = useState(false);
  const weak = info.freeMailbox || info.sandboxDomain;
  const providerLabel = info.provider === "gmail" ? "Gmail" : info.provider === "resend" ? "Resend" : "SMTP";
  return (
    <div className={`rounded-2xl border p-4 ${weak ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white ${weak ? "text-amber-600" : "text-emerald-600"}`}>
          {weak ? <ShieldAlert className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-bold ${weak ? "text-amber-900" : "text-emerald-900"}`}>
            Adresse d&apos;envoi : {providerLabel}
            {info.senderDomain ? ` · @${info.senderDomain}` : ""}
          </p>
          <p className={`mt-0.5 text-xs leading-5 ${weak ? "text-amber-900/80" : "text-emerald-900/80"}`}>
            {info.sandboxDomain
              ? "Domaine de test Resend : les e-mails ne peuvent partir que vers votre propre adresse."
              : weak
                ? "Une adresse gratuite (gmail.com…) n'est pas faite pour les envois groupés : Gmail, Yahoo et Outlook classent souvent ces campagnes en spam, même si le contenu est bon."
                : "Envoi depuis votre propre domaine : la meilleure configuration pour arriver en boîte de réception."}
          </p>
        </div>
        {weak && (
          <AdminButton tone="secondary" onClick={() => setOpen((v) => !v)}>
            <MailCheck className="h-4 w-4" /> {open ? "Masquer" : "Comment corriger"}
          </AdminButton>
        )}
      </div>
      {weak && open && (
        <ol className="mt-4 list-decimal space-y-2 rounded-xl bg-white p-4 pl-8 text-[13px] leading-5 text-[#334155]">
          <li>
            Achetez un nom de domaine pour ActuHome (par exemple <strong>actuhome.cd</strong> ou <strong>actuhome.com</strong>, environ
            10 à 30 $ par an) et reliez-le au site dans Vercel.
          </li>
          <li>
            Ajoutez ce domaine dans <strong>Resend</strong> (gratuit jusqu&apos;à 3 000 e-mails par mois) : Resend donne 3
            enregistrements DNS (SPF, DKIM, DMARC) à copier chez le fournisseur du domaine.
          </li>
          <li>
            Dans Vercel, définissez <strong>AUTH_EMAIL_FROM</strong> = « ActuHome &lt;actualites@votre-domaine&gt; » et{" "}
            <strong>EMAIL_PROVIDER</strong> = « resend », puis redéployez.
          </li>
          <li>En attendant : demandez à vos utilisateurs d&apos;ajouter l&apos;adresse à leurs contacts et de cliquer « Non spam ».</li>
        </ol>
      )}
    </div>
  );
}
