"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bot, ExternalLink, Play, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import {
  AdminButton,
  AdminCard,
  AdminModal,
  Field,
  StatusPill,
  Toggle,
  adminFetch,
  formatDateTime,
  inputClass,
  textareaClass,
} from "@/components/admin/admin-ui";
import type { FetchLog, NewsArticle, NewsSource, NewsStats, NewsStatus } from "@/lib/news/repo";

type Overview = {
  stats: NewsStats;
  sources: NewsSource[];
  ai: { configured: boolean; provider: "anthropic" | "groq" | null; model: string | null };
  categories: Array<{ slug: string; label: string }>;
  settings: { aiAutoValidate: boolean };
};

type View = "pending" | "published" | "set-aside" | "sources" | "logs";

const VIEWS: Array<{ id: View; label: string }> = [
  { id: "pending", label: "À valider" },
  { id: "published", label: "Publiés" },
  { id: "set-aside", label: "Écartés et refusés" },
  { id: "sources", label: "Sources" },
  { id: "logs", label: "Journal" },
];

const STATUS_LABEL: Record<NewsStatus, { label: string; tone: "green" | "red" | "amber" | "slate" | "blue" }> = {
  pending: { label: "À valider", tone: "amber" },
  published: { label: "Publié", tone: "green" },
  unpublished: { label: "Dépublié", tone: "slate" },
  rejected: { label: "Refusé", tone: "red" },
  discarded: { label: "Écarté automatiquement", tone: "slate" },
};

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#0F172A]">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-[#94A3B8]">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Articles                                                            */
/* ------------------------------------------------------------------ */

function ArticleEditor({
  article,
  categories,
  onDone,
}: {
  article: NewsArticle;
  categories: Overview["categories"];
  onDone: (message: string) => void;
}) {
  const [title, setTitle] = useState(article.title);
  const [summary, setSummary] = useState(article.summary);
  const [category, setCategory] = useState(article.categorySlug ?? "");
  const [city, setCity] = useState(article.city ?? "");
  const [province, setProvince] = useState(article.province ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const changed =
    title !== article.title ||
    summary !== article.summary ||
    category !== (article.categorySlug ?? "") ||
    city !== (article.city ?? "") ||
    province !== (article.province ?? "");

  const send = async (action?: string) => {
    setBusy(action ?? "save");
    setError("");
    try {
      const body: Record<string, unknown> = {};
      if (title !== article.title) body.title = title;
      if (summary !== article.summary) body.summary = summary;
      if (category !== (article.categorySlug ?? "")) body.categorySlug = category || null;
      if (city !== (article.city ?? "")) body.city = city;
      if (province !== (article.province ?? "")) body.province = province;
      if (action) body.action = action;
      await adminFetch(`/api/admin/news/articles/${article.id}`, { method: "PATCH", body });
      onDone(
        action === "publish"
          ? "Article publié."
          : action === "unpublish"
            ? "Article dépublié."
            : action === "reject"
              ? "Article refusé."
              : action === "restore"
                ? "Article remis à valider."
                : "Modifications enregistrées."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setBusy(null);
    }
  };

  const status = STATUS_LABEL[article.status];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
        {article.autoPublished && <StatusPill tone="blue">Publication automatique</StatusPill>}
        <StatusPill tone={article.summaryOrigin === "ai" ? "gold" : "slate"}>
          {article.summaryOrigin === "ai" ? "Résumé IA" : article.summaryOrigin === "admin" ? "Résumé modifié" : "Extrait de la source"}
        </StatusPill>
        <span className="text-xs text-[#64748B]">Pertinence : {Math.round(article.relevanceScore * 100)} %</span>
      </div>

      {article.discardReason && <p className="rounded-xl bg-slate-50 p-3 text-xs text-[#475569]">Motif : {article.discardReason}</p>}
      {article.qualityWarnings.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          {article.qualityWarnings.map((w) => (
            <li key={w} className="flex gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
            </li>
          ))}
        </ul>
      )}
      {article.aiError && <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">Erreur de l&apos;IA : {article.aiError}</p>}

      <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs leading-5 text-[#475569]">
        <p className="font-bold text-[#0F172A]">Original · {article.sourceName}</p>
        <p className="mt-1 font-semibold">{article.originalTitle}</p>
        {article.originalExcerpt && <p className="mt-1">{article.originalExcerpt}</p>}
        <a href={article.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-bold text-[#1E3A5F] underline">
          Ouvrir l&apos;article d&apos;origine <ExternalLink className="h-3 w-3" />
        </a>
        {article.relevanceReason && <p className="mt-2 italic">{article.relevanceReason}</p>}
      </div>

      <Field label="Titre affiché">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={220} className={inputClass} />
      </Field>
      <Field label="Résumé" hint="Vérifiez chaque chiffre et chaque nom dans l'article d'origine avant de publier.">
        <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={6} maxLength={1200} className={textareaClass} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Catégorie">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            <option value="">—</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ville">
          <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} className={inputClass} />
        </Field>
        <Field label="Province">
          <input value={province} onChange={(e) => setProvince(e.target.value)} maxLength={80} className={inputClass} />
        </Field>
      </div>

      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {changed && (
          <AdminButton tone="secondary" loading={busy === "save"} onClick={() => void send()}>
            Enregistrer
          </AdminButton>
        )}
        {(article.status === "pending" || article.status === "published") && article.status !== "published" && (
          <AdminButton tone="danger" loading={busy === "reject"} onClick={() => void send("reject")}>
            Refuser
          </AdminButton>
        )}
        {article.status === "published" ? (
          <AdminButton tone="secondary" loading={busy === "unpublish"} onClick={() => void send("unpublish")}>
            Dépublier
          </AdminButton>
        ) : article.status === "pending" ? (
          <AdminButton tone="success" loading={busy === "publish"} onClick={() => void send("publish")}>
            Publier
          </AdminButton>
        ) : (
          <AdminButton tone="secondary" loading={busy === "restore"} onClick={() => void send("restore")}>
            Remettre à valider
          </AdminButton>
        )}
      </div>
    </div>
  );
}

function ArticlesView({ view, overview, notify }: { view: "pending" | "published" | "set-aside"; overview: Overview; notify: (m: string) => void }) {
  const [subStatus, setSubStatus] = useState<NewsStatus>("discarded");
  const status: NewsStatus = view === "set-aside" ? subStatus : view;
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: NewsArticle[]; total: number } | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<NewsArticle | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const params = new URLSearchParams({ status, page: String(page) });
      if (query) params.set("q", query);
      setData(await adminFetch(`/api/admin/news/articles?${params}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    }
  }, [status, page, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 20));
  return (
    <AdminCard
      title={VIEWS.find((v) => v.id === view)?.label}
      description={
        view === "pending"
          ? "Relisez le résumé, comparez-le à l'article d'origine, puis publiez ou refusez."
          : view === "published"
            ? "Articles visibles sur le site. Vous pouvez les corriger ou les dépublier à tout moment."
            : "Articles écartés automatiquement (hors sujet, doublons) ou refusés : vous pouvez les remettre à valider."
      }
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {view === "set-aside" &&
          (["discarded", "rejected", "unpublished"] as NewsStatus[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSubStatus(s);
                setPage(1);
              }}
              className={`h-9 rounded-full px-3 text-xs font-bold ${subStatus === s ? "bg-[#1E3A5F] text-white" : "bg-slate-100 text-[#475569]"}`}
            >
              {STATUS_LABEL[s].label}
            </button>
          ))}
        <form
          className="flex min-w-[220px] flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(q);
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un titre…" className={inputClass} />
          <AdminButton tone="secondary" type="submit" aria-label="Rechercher">
            <Search className="h-4 w-4" />
          </AdminButton>
        </form>
      </div>

      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {!data ? (
        <p className="text-sm text-[#64748B]">Chargement…</p>
      ) : data.items.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-[#64748B]">Aucun article ici pour le moment.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.items.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => setOpen(a)} className="flex w-full flex-col gap-1 py-3 text-left hover:bg-slate-50/60 sm:px-2">
                <span className="text-sm font-bold text-[#0F172A]">{a.title}</span>
                <span className="line-clamp-2 text-xs text-[#64748B]">{a.discardReason || a.summary || a.originalExcerpt}</span>
                <span className="flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
                  <span>{a.sourceName}</span>·<span>{formatDateTime(a.publishedAt ?? a.collectedAt)}</span>·
                  <span>pertinence {Math.round(a.relevanceScore * 100)} %</span>
                  {a.summaryOrigin === "ai" && <StatusPill tone="gold">IA</StatusPill>}
                  {a.qualityWarnings.length > 0 && <StatusPill tone="amber">à vérifier</StatusPill>}
                  {a.autoPublished && <StatusPill tone="blue">auto</StatusPill>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between text-sm">
          <AdminButton tone="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            ← Précédent
          </AdminButton>
          <span className="text-[#64748B]">
            Page {page} / {pages} · {data?.total} articles
          </span>
          <AdminButton tone="secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Suivant →
          </AdminButton>
        </div>
      )}

      <AdminModal open={Boolean(open)} title="Article collecté" onClose={() => setOpen(null)} wide>
        {open && (
          <ArticleEditor
            article={open}
            categories={overview.categories}
            onDone={(m) => {
              notify(m);
              setOpen(null);
              void load();
            }}
          />
        )}
      </AdminModal>
    </AdminCard>
  );
}

/* ------------------------------------------------------------------ */
/* Sources                                                             */
/* ------------------------------------------------------------------ */

type SourceForm = {
  name: string;
  kind: "rss" | "html";
  url: string;
  siteUrl: string;
  linkPattern: string;
  trusted: boolean;
  autoPublish: boolean;
  useImages: boolean;
  drcFocused: boolean;
  fetchIntervalMinutes: number;
  notes: string;
};

const EMPTY_SOURCE: SourceForm = {
  name: "",
  kind: "rss",
  url: "",
  siteUrl: "",
  linkPattern: "",
  trusted: false,
  autoPublish: false,
  useImages: true,
  drcFocused: true,
  fetchIntervalMinutes: 120,
  notes: "",
};

function SourceEditor({ initial, sourceId, onDone }: { initial: SourceForm; sourceId?: string; onDone: (m: string) => void }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Array<{ title: string; link: string; score: number; category: string | null }> | null>(null);
  const set = <K extends keyof SourceForm>(key: K, value: SourceForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const test = async () => {
    setBusy("test");
    setError("");
    setPreview(null);
    try {
      const res = await adminFetch<{ items: Array<{ title: string; link: string; score: number; category: string | null }> }>(
        "/api/admin/news/sources/test",
        { body: form }
      );
      setPreview(res.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    setBusy("save");
    setError("");
    try {
      await adminFetch(sourceId ? `/api/admin/news/sources/${sourceId}` : "/api/admin/news/sources", {
        method: sourceId ? "PATCH" : "POST",
        body: form,
      });
      onDone(sourceId ? "Source modifiée." : "Source ajoutée.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nom">
          <input value={form.name} onChange={(e) => set("name", e.target.value)} className={inputClass} placeholder="Ex. Radio Okapi" />
        </Field>
        <Field label="Méthode de collecte">
          <select value={form.kind} onChange={(e) => set("kind", e.target.value as "rss" | "html")} className={inputClass}>
            <option value="rss">Flux RSS / Atom (recommandé)</option>
            <option value="html">Page de liste HTML (site sans flux)</option>
          </select>
        </Field>
      </div>
      <Field
        label={form.kind === "rss" ? "Adresse du flux" : "Adresse de la page qui liste les articles"}
        hint="Le robot ActuHomeBot respecte le fichier robots.txt du site : si le site l'interdit, rien n'est collecté."
      >
        <input value={form.url} onChange={(e) => set("url", e.target.value)} className={inputClass} placeholder="https://…" />
      </Field>
      {form.kind === "html" && (
        <Field label="Motif des liens d'articles" hint="Expression régulière sur le chemin des liens, ex. ^/actualites/ ou ^/[0-9]{4}/">
          <input value={form.linkPattern} onChange={(e) => set("linkPattern", e.target.value)} className={inputClass} />
        </Field>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Site (facultatif)">
          <input value={form.siteUrl} onChange={(e) => set("siteUrl", e.target.value)} className={inputClass} placeholder="https://…" />
        </Field>
        <Field label="Fréquence (minutes)" hint="De 30 minutes à 7 jours ; 120 = toutes les 2 heures.">
          <input
            type="number"
            min={30}
            max={10080}
            value={form.fetchIntervalMinutes}
            onChange={(e) => set("fetchIntervalMinutes", Number(e.target.value))}
            className={inputClass}
          />
        </Field>
      </div>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3">
        <Toggle
          checked={form.drcFocused}
          onChange={(v) => set("drcFocused", v)}
          label="Média consacré à la RDC"
          description="Désactivez pour un média international : seuls ses articles qui citent la RDC seront gardés."
        />
        <Toggle
          checked={form.trusted}
          onChange={(v) => setForm((f) => ({ ...f, trusted: v, autoPublish: v ? f.autoPublish : false }))}
          label="Source fiable"
          description="Média ou institution reconnu, dont les informations sont vérifiées."
        />
        <Toggle
          checked={form.autoPublish}
          onChange={(v) => setForm((f) => ({ ...f, autoPublish: v, trusted: v ? true : f.trusted }))}
          label="Publication automatique"
          description="Uniquement si l'IA juge l'article très pertinent (80 % et plus), sans aucun avertissement et avec un résumé complet. Sinon, l'article attend votre validation."
        />
        <Toggle
          checked={form.useImages}
          onChange={(v) => set("useImages", v)}
          label="Afficher les images de la source"
          description="La photo de l'article d'origine est copiée et affichée avec le nom du média. Désactivez-la si un média le demande (droits d'auteur)."
        />
      </div>
      <Field label="Notes (facultatif)">
        <input value={form.notes} onChange={(e) => set("notes", e.target.value)} maxLength={500} className={inputClass} />
      </Field>

      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {preview && (
        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs">
          <p className="mb-2 font-bold text-[#0F172A]">{preview.length} article(s) lus — rien n&apos;a été enregistré :</p>
          <ul className="space-y-1.5">
            {preview.map((p) => (
              <li key={p.link}>
                <a href={p.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1E3A5F] underline">
                  {p.title}
                </a>{" "}
                <span className="text-[#94A3B8]">· pertinence (règles) {Math.round(p.score * 100)} %</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <AdminButton tone="secondary" loading={busy === "test"} onClick={() => void test()}>
          Tester la source
        </AdminButton>
        <AdminButton loading={busy === "save"} onClick={() => void save()}>
          {sourceId ? "Enregistrer" : "Ajouter la source"}
        </AdminButton>
      </div>
    </div>
  );
}

function SourcesView({ overview, reload, notify }: { overview: Overview; reload: () => void; notify: (m: string) => void }) {
  const [editing, setEditing] = useState<NewsSource | "new" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const patch = async (s: NewsSource, body: Record<string, unknown>, message: string) => {
    setBusy(s.id);
    try {
      await adminFetch(`/api/admin/news/sources/${s.id}`, { method: "PATCH", body });
      notify(message);
      reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setBusy(null);
    }
  };
  const run = async (s: NewsSource) => {
    setBusy(`run-${s.id}`);
    try {
      const r = await adminFetch<{ skipped?: string; sources: Array<{ added: number; published: number; status: string; message: string }> }>(
        "/api/admin/news/run",
        { body: { sourceId: s.id } }
      );
      const one = r.sources[0];
      notify(
        r.skipped
          ? "Une collecte est déjà en cours : réessayez dans quelques minutes."
          : one
            ? `${s.name} : ${one.added} nouvel(s) article(s), ${one.published} publié(s)${one.message ? ` · ${one.message}` : ""}`
            : "Rien à collecter."
      );
      reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setBusy(null);
    }
  };
  const remove = async (s: NewsSource) => {
    if (!window.confirm(`Supprimer la source « ${s.name} » ? Les articles déjà collectés sont conservés.`)) return;
    setBusy(s.id);
    try {
      await adminFetch(`/api/admin/news/sources/${s.id}`, { method: "DELETE" });
      notify("Source supprimée.");
      reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <AdminCard
      title="Sources"
      description="Flux RSS et sites suivis. Chaque source est relue selon sa fréquence ; après 10 échecs d'affilée elle est mise en pause."
      action={
        <AdminButton onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> Ajouter une source
        </AdminButton>
      }
    >
      <ul className="divide-y divide-slate-100">
        {overview.sources.map((s) => (
          <li key={s.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0F172A]">
                {s.name}
                <StatusPill tone={s.enabled ? "green" : "slate"}>{s.enabled ? "active" : "en pause"}</StatusPill>
                <StatusPill tone="slate">{s.kind === "rss" ? "RSS" : "HTML"}</StatusPill>
                {s.trusted && <StatusPill tone="blue">fiable</StatusPill>}
                {s.autoPublish && <StatusPill tone="gold">publication auto</StatusPill>}
                {!s.drcFocused && <StatusPill tone="slate">international</StatusPill>}
              </p>
              <p className="truncate text-xs text-[#64748B]">{s.url}</p>
              <p className="text-[11px] text-[#94A3B8]">
                Dernière lecture : {s.lastFetchedAt ? formatDateTime(s.lastFetchedAt) : "jamais"} · toutes les {s.fetchIntervalMinutes} min
              </p>
              {s.lastError && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {s.consecutiveFailures} échec(s) : {s.lastError}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <AdminButton tone="secondary" loading={busy === `run-${s.id}`} onClick={() => void run(s)} title="Collecter maintenant">
                <Play className="h-4 w-4" />
              </AdminButton>
              <AdminButton
                tone="secondary"
                loading={busy === s.id}
                onClick={() => void patch(s, { enabled: !s.enabled }, s.enabled ? "Source mise en pause." : "Source réactivée.")}
              >
                {s.enabled ? "Pause" : "Activer"}
              </AdminButton>
              <AdminButton tone="secondary" onClick={() => setEditing(s)}>
                Modifier
              </AdminButton>
              <AdminButton tone="ghost" onClick={() => void remove(s)} aria-label="Supprimer">
                <Trash2 className="h-4 w-4 text-rose-600" />
              </AdminButton>
            </div>
          </li>
        ))}
      </ul>
      <AdminModal
        open={editing !== null}
        title={editing === "new" ? "Nouvelle source" : "Modifier la source"}
        onClose={() => setEditing(null)}
        wide
      >
        {editing && (
          <SourceEditor
            sourceId={editing === "new" ? undefined : editing.id}
            initial={
              editing === "new"
                ? EMPTY_SOURCE
                : {
                    name: editing.name,
                    kind: editing.kind,
                    url: editing.url,
                    siteUrl: editing.siteUrl,
                    linkPattern: editing.linkPattern,
                    trusted: editing.trusted,
                    autoPublish: editing.autoPublish,
                    useImages: editing.useImages,
                    drcFocused: editing.drcFocused,
                    fetchIntervalMinutes: editing.fetchIntervalMinutes,
                    notes: editing.notes,
                  }
            }
            onDone={(m) => {
              notify(m);
              setEditing(null);
              reload();
            }}
          />
        )}
      </AdminModal>
    </AdminCard>
  );
}

function LogsView() {
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [logs, setLogs] = useState<FetchLog[] | null>(null);
  useEffect(() => {
    setLogs(null);
    adminFetch<{ logs: FetchLog[] }>(`/api/admin/news/logs${onlyErrors ? "?errors=1" : ""}`)
      .then((r) => setLogs(r.logs))
      .catch(() => setLogs([]));
  }, [onlyErrors]);
  const tone = { success: "green", partial: "amber", error: "red", skipped: "slate" } as const;
  return (
    <AdminCard
      title="Journal de collecte"
      description="Chaque lecture de source, avec son résultat. Conservé 90 jours."
      action={
        <AdminButton tone="secondary" onClick={() => setOnlyErrors((v) => !v)}>
          {onlyErrors ? "Tout afficher" : "Erreurs seulement"}
        </AdminButton>
      }
    >
      {!logs ? (
        <p className="text-sm text-[#64748B]">Chargement…</p>
      ) : logs.length === 0 ? (
        <p className="text-sm text-[#64748B]">Aucune collecte enregistrée pour le moment.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-[11px] uppercase tracking-wide text-[#64748B]">
              <tr>
                <th className="py-2 pr-2">Date</th>
                <th className="pr-2">Source</th>
                <th className="pr-2">État</th>
                <th className="pr-2 text-right">Lus</th>
                <th className="pr-2 text-right">Nouveaux</th>
                <th className="pr-2 text-right">Publiés</th>
                <th className="pr-2 text-right">IA</th>
                <th>Détail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="whitespace-nowrap py-2 pr-2 text-[#475569]">{formatDateTime(l.startedAt)}</td>
                  <td className="pr-2 font-semibold text-[#0F172A]">
                    {l.sourceName}
                    <span className="block text-[10px] font-normal text-[#94A3B8]">{l.trigger}</span>
                  </td>
                  <td className="pr-2">
                    <StatusPill tone={tone[l.status]}>{l.status}</StatusPill>
                  </td>
                  <td className="pr-2 text-right tabular-nums">{l.itemsFound}</td>
                  <td className="pr-2 text-right tabular-nums">{l.itemsNew}</td>
                  <td className="pr-2 text-right tabular-nums">{l.itemsPublished}</td>
                  <td className="pr-2 text-right tabular-nums">{l.aiCalls}</td>
                  <td className="max-w-[320px] text-[#64748B]">{l.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminCard>
  );
}

/* ------------------------------------------------------------------ */
/* Panneau                                                             */
/* ------------------------------------------------------------------ */

export function AdminNews() {
  const [view, setView] = useState<View>("pending");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    try {
      setOverview(await adminFetch<Overview>("/api/admin/news"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 5000);
    void load();
  };

  const [savingAuto, setSavingAuto] = useState(false);
  const toggleAutoValidate = async (value: boolean) => {
    setSavingAuto(true);
    try {
      await adminFetch("/api/admin/news/settings", { method: "PATCH", body: { aiAutoValidate: value } });
      notify(value ? "Validation par l'IA activée : elle publiera elle-même les articles qui respectent toutes les règles." : "Validation par l'IA désactivée : chaque article attend votre validation.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setSavingAuto(false);
    }
  };

  const runAll = async () => {
    setRunning(true);
    try {
      const r = await adminFetch<{ skipped?: string; sources: Array<{ added: number; published: number }>; aiCalls: number }>(
        "/api/admin/news/run",
        { body: {} }
      );
      if (r.skipped) notify("Une collecte est déjà en cours : réessayez dans quelques minutes.");
      else {
        const added = r.sources.reduce((s, x) => s + x.added, 0);
        const published = r.sources.reduce((s, x) => s + x.published, 0);
        notify(`Collecte terminée : ${r.sources.length} source(s) lue(s), ${added} nouvel(s) article(s), ${published} publié(s), ${r.aiCalls} analyse(s) IA.`);
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setRunning(false);
    }
  };

  if (error) return <AdminCard title="Actualités">{<p className="text-sm text-rose-700">{error}</p>}</AdminCard>;
  if (!overview) return <AdminCard title="Actualités">{<p className="text-sm text-[#64748B]">Chargement…</p>}</AdminCard>;
  const s = overview.stats;

  return (
    <div className="space-y-4">
      {toast && (
        <p role="status" className="rounded-xl bg-[#0F172A] px-4 py-3 text-sm font-semibold text-white">
          {toast}
        </p>
      )}
      <div
        className={`flex flex-wrap items-start gap-3 rounded-2xl border p-4 text-sm ${
          overview.ai.configured ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"
        }`}
      >
        <Bot className="mt-0.5 h-5 w-5 shrink-0" />
        <p className="min-w-0 flex-1">
          {overview.ai.configured ? (
            <>
              IA active ({overview.ai.provider === "groq" ? "Groq" : "Claude"} · {overview.ai.model}) : tri, catégories, lieux et résumés automatiques. {s.aiCallsLast30Days} analyse(s) sur
              30 jours.
            </>
          ) : (
            <>
              IA non configurée : les articles sont triés par mots-clés et proposés avec l&apos;extrait de la source ; aucune
              publication automatique. Pour l&apos;activer, ajoutez GROQ_API_KEY (ou ANTHROPIC_API_KEY) dans les variables Vercel.
            </>
          )}
        </p>
        <AdminButton loading={running} onClick={() => void runAll()}>
          <RefreshCw className="h-4 w-4" /> Collecter maintenant
        </AdminButton>
      </div>

      <AdminCard>
        <div className={savingAuto ? "pointer-events-none opacity-60" : ""}>
          <Toggle
            checked={overview.settings.aiAutoValidate}
            onChange={(v) => {
              if (v && !overview.ai.configured) {
                notify("Configurez d'abord une IA (GROQ_API_KEY ou ANTHROPIC_API_KEY).");
                return;
              }
              void toggleAutoValidate(v);
            }}
            label="Validation automatique par l'IA (toutes les sources)"
            description="L'IA publie elle-même, sans votre intervention, les articles qu'elle juge très pertinents (80 % et plus) quand aucun garde-fou ne s'est déclenché : aucun chiffre ni lieu absent de la source, aucune phrase inventée, résumé complet. Les autres restent « À valider ». Vous pouvez dépublier à tout moment."
          />
        </div>
      </AdminCard>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="À valider" value={s.byStatus.pending} />
        <Stat label="Publiés" value={s.byStatus.published} hint={`${s.publishedLast7Days} sur 7 jours`} />
        <Stat label="Auto-publiés" value={s.autoPublishedLast30Days} hint="30 derniers jours" />
        <Stat label="Collectés" value={s.collectedLast7Days} hint="7 derniers jours" />
        <Stat label="Erreurs" value={s.errorsLast24h} hint={`${s.runsLast24h} collecte(s) en 24 h`} />
        <Stat label="Dernière collecte" value={<span className="text-sm">{s.lastRunAt ? formatDateTime(s.lastRunAt) : "—"}</span>} />
      </div>

      {s.bySource.length > 0 && (
        <AdminCard title="Par source (30 jours)">
          <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {s.bySource.map((b) => (
              <li key={b.name} className="flex justify-between rounded-xl bg-slate-50 px-3 py-2">
                <span className="truncate font-semibold text-[#0F172A]">{b.name}</span>
                <span className="tabular-nums text-[#64748B]">
                  {b.published} publié(s) / {b.collected}
                </span>
              </li>
            ))}
          </ul>
        </AdminCard>
      )}

      <nav className="flex flex-wrap gap-2" aria-label="Sections des actualités">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            className={`h-10 rounded-xl px-4 text-sm font-bold ${view === v.id ? "bg-[#1E3A5F] text-white" : "border border-slate-200 bg-white text-[#0F172A]"}`}
          >
            {v.label}
            {v.id === "pending" && s.byStatus.pending > 0 && (
              <span className="ml-1.5 rounded-full bg-[#F59E0B] px-1.5 text-[10px] text-white">{s.byStatus.pending}</span>
            )}
          </button>
        ))}
      </nav>

      {(view === "pending" || view === "published" || view === "set-aside") && (
        <ArticlesView key={view} view={view} overview={overview} notify={notify} />
      )}
      {view === "sources" && <SourcesView overview={overview} reload={() => void load()} notify={notify} />}
      {view === "logs" && <LogsView />}
    </div>
  );
}
