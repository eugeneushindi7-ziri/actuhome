"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Save, Undo2 } from "lucide-react";
import { AdminButton, AdminCard, Field, Toggle, adminFetch, inputClass, textareaClass } from "@/components/admin/admin-ui";
import { useActuHome } from "@/context/ActuHomeContext";
import { formatOfferPrice, getPromotionPercent, MONETIZATION_OFFERS } from "@/lib/monetization";
import { PRICED_OFFERS, type SiteSettings } from "@/lib/site-settings";

const SECTIONS = [
  { id: "announcement", label: "Bandeau d'annonce" },
  { id: "home", label: "Page d'accueil" },
  { id: "pricing", label: "Tarifs & promotion" },
  { id: "features", label: "Fonctionnalités" },
  { id: "maintenance", label: "Maintenance" },
  { id: "contact", label: "Contact & réseaux" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

function toLocalInput(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function AdminSettings() {
  const { refresh } = useActuHome();
  const [saved, setSaved] = useState<SiteSettings | null>(null);
  const [draft, setDraft] = useState<SiteSettings | null>(null);
  const [section, setSection] = useState<SectionId>("announcement");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await adminFetch<{ settings: SiteSettings }>("/api/admin/settings");
      setSaved(result.settings);
      setDraft(result.settings);
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Réglages indisponibles." });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (!draft) return;
    setSaving(true);
    setNotice(null);
    try {
      const result = await adminFetch<{ settings: SiteSettings }>("/api/admin/settings", {
        method: "PUT",
        body: { settings: draft, section: SECTIONS.find((s) => s.id === section)?.label },
      });
      setSaved(result.settings);
      setDraft(result.settings);
      setNotice({ tone: "ok", text: "Modifications publiées : elles sont visibles par tous dans les secondes qui suivent." });
      void refresh();
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Enregistrement impossible." });
    } finally {
      setSaving(false);
    }
  }

  if (!draft) {
    return notice ? (
      <AdminCard>
        <p className="text-sm text-rose-700">{notice.text}</p>
      </AdminCard>
    ) : (
      <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
    );
  }

  const update = <K extends keyof SiteSettings>(key: K, value: Partial<SiteSettings[K]>) =>
    setDraft((d) => (d ? { ...d, [key]: { ...d[key], ...value } } : d));

  const promoPercent = getPromotionPercent(draft.pricing);

  return (
    <div className="space-y-4 pb-24">
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`h-9 shrink-0 whitespace-nowrap rounded-xl px-3 text-xs font-bold sm:text-sm ${
              section === item.id ? "bg-[#1E3A5F] text-white" : "border border-slate-200 bg-white text-[#475569]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${
            notice.tone === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"
          }`}
        >
          {notice.tone === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          {notice.text}
        </div>
      )}

      {section === "announcement" && (
        <AdminCard
          title="Bandeau d'annonce"
          description="Un message affiché en haut de toutes les pages : nouveauté, réduction, information importante."
        >
          <Toggle
            checked={draft.announcement.enabled}
            onChange={(enabled) => update("announcement", { enabled })}
            label="Afficher le bandeau"
          />
          <div className="mt-2 space-y-3">
            <Field label="Message" hint={`${draft.announcement.text.length}/220 caractères`}>
              <textarea
                rows={2}
                maxLength={220}
                value={draft.announcement.text}
                onChange={(e) => update("announcement", { text: e.target.value })}
                className={textareaClass}
                placeholder="Ex. : -30 % sur tous les boosts jusqu'à dimanche !"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Texte du lien">
                <input
                  value={draft.announcement.linkLabel}
                  maxLength={40}
                  onChange={(e) => update("announcement", { linkLabel: e.target.value })}
                  className={inputClass}
                  placeholder="J'en profite"
                />
              </Field>
              <Field label="Lien" hint="/tarifs, /publier… ou https://">
                <input
                  value={draft.announcement.linkUrl}
                  onChange={(e) => update("announcement", { linkUrl: e.target.value })}
                  className={inputClass}
                  placeholder="/tarifs"
                />
              </Field>
            </div>
            <Field label="Style">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["info", "Information", "bg-[#1E3A5F] text-white"],
                    ["promo", "Promotion", "bg-[#C5A059] text-[#0F1E3A]"],
                    ["warning", "Alerte", "bg-amber-500 text-[#0F172A]"],
                  ] as const
                ).map(([tone, label, cls]) => (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => update("announcement", { tone })}
                    className={`h-9 rounded-xl px-3 text-xs font-bold ${cls} ${
                      draft.announcement.tone === tone ? "ring-4 ring-[#1E3A5F]/25" : "opacity-70"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>
          </div>
        </AdminCard>
      )}

      {section === "home" && (
        <AdminCard title="Page d'accueil" description="Texte de bienvenue affiché aux visiteurs non connectés (mobile).">
          <div className="space-y-3">
            <Field label="Titre principal">
              <input
                value={draft.home.heroTitle}
                maxLength={120}
                onChange={(e) => update("home", { heroTitle: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Sous-titre (facultatif)">
              <textarea
                rows={2}
                maxLength={300}
                value={draft.home.heroSubtitle}
                onChange={(e) => update("home", { heroSubtitle: e.target.value })}
                className={textareaClass}
              />
            </Field>
          </div>
        </AdminCard>
      )}

      {section === "pricing" && (
        <>
          <AdminCard
            title="Prix des offres"
            description="En dollars. Les prix en francs congolais sont calculés automatiquement avec le taux ci-dessous."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {PRICED_OFFERS.map((offer) => (
                <Field
                  key={offer}
                  label={MONETIZATION_OFFERS[offer].label}
                  hint={`= ${formatOfferPrice(offer, "CDF", { ...draft.pricing, promotion: { ...draft.pricing.promotion, enabled: false } })}`}
                >
                  <div className="relative">
                    <input
                      type="number"
                      min={0.5}
                      max={1000}
                      step={0.5}
                      value={draft.pricing.pricesUsdCents[offer] / 100}
                      onChange={(e) =>
                        update("pricing", {
                          pricesUsdCents: {
                            ...draft.pricing.pricesUsdCents,
                            [offer]: Math.round(Number(e.target.value || 0) * 100),
                          },
                        })
                      }
                      className={`${inputClass} pr-8 tabular-nums`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#64748B]">$</span>
                  </div>
                </Field>
              ))}
              <Field label="Taux de change" hint="Nombre de francs congolais pour 1 $">
                <div className="relative">
                  <input
                    type="number"
                    min={100}
                    max={100000}
                    value={draft.pricing.cdfPerUsd}
                    onChange={(e) => update("pricing", { cdfPerUsd: Number(e.target.value || 0) })}
                    className={`${inputClass} pr-10 tabular-nums`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#64748B]">FC</span>
                </div>
              </Field>
            </div>
            <p className="mt-3 text-[11px] text-[#64748B]">
              Minimum 0,50 $ par offre. Les commandes déjà créées gardent le prix affiché au moment de la commande.
            </p>
          </AdminCard>

          <AdminCard
            title="Promotion"
            description="Une réduction appliquée à toutes les offres : prix barré sur la page Tarifs et montant réduit au paiement."
          >
            <Toggle
              checked={draft.pricing.promotion.enabled}
              onChange={(enabled) => update("pricing", { promotion: { ...draft.pricing.promotion, enabled } })}
              label="Activer la promotion"
              description={promoPercent ? `Active : -${promoPercent} % en ce moment.` : "Aucune réduction appliquée."}
            />
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <Field label="Réduction (%)">
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={draft.pricing.promotion.percent}
                  onChange={(e) =>
                    update("pricing", { promotion: { ...draft.pricing.promotion, percent: Number(e.target.value || 0) } })
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </Field>
              <Field label="Nom de la promotion">
                <input
                  value={draft.pricing.promotion.label}
                  maxLength={60}
                  onChange={(e) => update("pricing", { promotion: { ...draft.pricing.promotion, label: e.target.value } })}
                  placeholder="Offre de fin d'année"
                  className={inputClass}
                />
              </Field>
              <Field label="Fin (facultatif)">
                <input
                  type="datetime-local"
                  value={toLocalInput(draft.pricing.promotion.endsAt)}
                  onChange={(e) =>
                    update("pricing", {
                      promotion: {
                        ...draft.pricing.promotion,
                        endsAt: e.target.value ? new Date(e.target.value).toISOString() : "",
                      },
                    })
                  }
                  className={inputClass}
                />
              </Field>
            </div>
            {promoPercent > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {PRICED_OFFERS.map((offer) => (
                  <div key={offer} className="rounded-xl bg-[#FFF7E6] p-2.5 text-center">
                    <p className="truncate text-[11px] font-semibold text-[#9A6B12]">{MONETIZATION_OFFERS[offer].label}</p>
                    <p className="text-sm font-extrabold text-[#0F1E3A]">{formatOfferPrice(offer, "USD", draft.pricing)}</p>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        </>
      )}

      {section === "features" && (
        <AdminCard title="Fonctionnalités" description="Activez ou coupez une partie de l'application instantanément.">
          <div className="divide-y divide-slate-100">
            <Toggle
              checked={draft.features.registrationsOpen}
              onChange={(registrationsOpen) => update("features", { registrationsOpen })}
              label="Inscriptions ouvertes"
              description="Fermez-les temporairement en cas d'abus ou de maintenance."
            />
            <Toggle
              checked={draft.features.publishingOpen}
              onChange={(publishingOpen) => update("features", { publishingOpen })}
              label="Publication d'annonces"
              description="Autorise les vendeurs à publier de nouvelles annonces."
            />
            <Toggle
              checked={draft.features.storiesEnabled}
              onChange={(storiesEnabled) => update("features", { storiesEnabled })}
              label="Stories 24 h"
              description="Barre de Stories sur l'accueil et publication de Stories."
            />
            <Toggle
              checked={draft.features.reelsEnabled}
              onChange={(reelsEnabled) => update("features", { reelsEnabled })}
              label="Vidéos (Reels)"
              description="Onglet Vidéos dans la navigation."
            />
            <Toggle
              checked={draft.features.mobileMoneyEnabled}
              onChange={(mobileMoneyEnabled) => update("features", { mobileMoneyEnabled })}
              label="Paiement Mobile Money"
              description="M-Pesa, Airtel Money, Orange Money."
            />
            <Toggle
              checked={draft.features.cardPaymentsEnabled}
              onChange={(cardPaymentsEnabled) => update("features", { cardPaymentsEnabled })}
              label="Paiement par carte"
              description="Visa et Mastercard. Au moins un moyen de paiement reste toujours actif."
            />
          </div>
        </AdminCard>
      )}

      {section === "maintenance" && (
        <AdminCard
          title="Mode maintenance"
          description="Les visiteurs voient un écran de maintenance. Vous gardez l'accès complet à l'application et à l'administration."
        >
          <Toggle
            checked={draft.maintenance.enabled}
            onChange={(enabled) => update("maintenance", { enabled })}
            label="Activer la maintenance"
          />
          <Field label="Message affiché" className="mt-2">
            <textarea
              rows={3}
              maxLength={300}
              value={draft.maintenance.message}
              onChange={(e) => update("maintenance", { message: e.target.value })}
              className={textareaClass}
            />
          </Field>
        </AdminCard>
      )}

      {section === "contact" && (
        <AdminCard title="Contact & réseaux sociaux" description="Affichés dans le menu de l'application et en bas de tous les e-mails.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="E-mail du support">
              <input
                type="email"
                value={draft.contact.supportEmail}
                onChange={(e) => update("contact", { supportEmail: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="WhatsApp du support" hint="Format international sans +, ex. 243812345678">
              <input
                inputMode="numeric"
                value={draft.contact.supportWhatsapp}
                onChange={(e) => update("contact", { supportWhatsapp: e.target.value.replace(/\D/g, "") })}
                className={inputClass}
              />
            </Field>
            <Field label="Facebook">
              <input value={draft.contact.facebookUrl} onChange={(e) => update("contact", { facebookUrl: e.target.value })} placeholder="https://facebook.com/…" className={inputClass} />
            </Field>
            <Field label="Instagram">
              <input value={draft.contact.instagramUrl} onChange={(e) => update("contact", { instagramUrl: e.target.value })} placeholder="https://instagram.com/…" className={inputClass} />
            </Field>
            <Field label="TikTok">
              <input value={draft.contact.tiktokUrl} onChange={(e) => update("contact", { tiktokUrl: e.target.value })} placeholder="https://tiktok.com/@…" className={inputClass} />
            </Field>
          </div>
        </AdminCard>
      )}

      <div
        className={`fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 px-3 transition-all duration-300 md:bottom-4 ${
          dirty ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
        }`}
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-2xl bg-[#0F172A] px-4 py-3 text-white shadow-2xl">
          <span className="text-sm font-semibold">Modifications non publiées</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDraft(saved)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-white/80 hover:bg-white/10"
            >
              <Undo2 className="h-4 w-4" /> <span className="hidden sm:inline">Annuler</span>
            </button>
            <AdminButton tone="gold" className="h-9" onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Publier
            </AdminButton>
          </div>
        </div>
      </div>
    </div>
  );
}
