"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bath,
  BedDouble,
  Briefcase,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Film,
  Home,
  ImagePlus,
  Info,
  KeyRound,
  LandPlot,
  Loader2,
  MapPin,
  Ruler,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PhoneNumberField } from "@/components/auth/PhoneNumberField";
import { DynamicMap } from "@/components/map/DynamicMap";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { useActuHome } from "@/context/ActuHomeContext";
import { useSiteSettings } from "@/lib/use-site-settings";
import { FeatureClosed } from "@/components/layout/FeatureClosed";
import { compressImageFile } from "@/lib/image-compression";
import { dataUrlToBlob, imageBlobToFile, uploadMediaFile } from "@/lib/media-upload";
import { firstPropertyImage, formatPlace } from "@/lib/media-placeholders";
import { formatPrice } from "@/lib/whatsapp";
import { descriptionLength, priceWarning } from "@/lib/listing-quality";
import {
  DEFAULT_CITY,
  DEFAULT_CURRENCY,
  DRC_CITIES,
  DRC_CURRENCIES,
  getCityCoordinates,
} from "@/lib/rdc";
import { PropertyType, StoryTag, TransactionType } from "@/types/actuhome";

/* ------------------------------------------------------------------ */
/* Constantes                                                          */
/* ------------------------------------------------------------------ */

const MAX_PHOTOS = 10;
const MAX_VIDEO_MB = 100;
const DRAFT_KEY = "actuhome:publish-draft:v2";

type StepId = "type" | "details" | "media" | "place" | "review";

const STEPS: { id: StepId; label: string; hint: string }[] = [
  { id: "type", label: "Type", hint: "Que proposez-vous ?" },
  { id: "details", label: "Détails", hint: "Titre, prix et caractéristiques" },
  { id: "media", label: "Photos & vidéo", hint: "Depuis votre téléphone" },
  { id: "place", label: "Emplacement", hint: "Ville, quartier et carte" },
  { id: "review", label: "Aperçu", hint: "Vérifiez puis publiez" },
];

const TRANSACTIONS: { value: TransactionType; label: string; desc: string; icon: React.ElementType }[] = [
  { value: "vente", label: "Vente", desc: "Vendre un bien", icon: KeyRound },
  { value: "location", label: "Location", desc: "Louer au mois", icon: Home },
  { value: "colocation", label: "Colocation", desc: "Partager un logement", icon: Users },
  { value: "terrain", label: "Terrain", desc: "Parcelle à vendre", icon: LandPlot },
];

const PROPERTY_TYPES: { value: PropertyType; label: string; icon: React.ElementType }[] = [
  { value: "maison", label: "Maison / Villa", icon: Home },
  { value: "appartement", label: "Appartement", icon: Building2 },
  { value: "studio", label: "Studio", icon: BedDouble },
  { value: "bureau", label: "Bureau", icon: Briefcase },
  { value: "terrain", label: "Terrain", icon: LandPlot },
];

const FEATURE_SUGGESTIONS = [
  "Sécurité 24h/24",
  "Titre foncier",
  "Groupe électrogène",
  "Forage / eau courante",
  "Parking",
  "Piscine",
  "Climatisation",
  "Meublé",
  "Jardin",
  "Panneaux solaires",
];

type PhotoItem = {
  id: string;
  preview: string;
  url?: string;
  progress: number;
  status: "uploading" | "done" | "error";
};

type VideoItem = {
  name: string;
  preview: string;
  url?: string;
  progress: number;
  status: "uploading" | "done" | "error";
  sizeMb: number;
};

type Draft = {
  transactionType: TransactionType;
  propertyType: PropertyType;
  title: string;
  price: string;
  currency: string;
  surfaceM2: string;
  rooms: string;
  bedrooms: string;
  bathrooms: string;
  description: string;
  features: string[];
  city: string;
  neighborhood: string;
  addressHint: string;
  coords: { lat: number; lng: number } | null;
  photoUrls: string[];
  videoUrl: string;
};

const EMPTY_DRAFT: Draft = {
  transactionType: "vente",
  propertyType: "maison",
  title: "",
  price: "",
  currency: DEFAULT_CURRENCY,
  surfaceM2: "",
  rooms: "",
  bedrooms: "",
  bathrooms: "",
  description: "",
  features: [],
  city: DEFAULT_CITY,
  neighborhood: "",
  addressHint: "",
  coords: null,
  photoUrls: [],
  videoUrl: "",
};

function randomId() {
  return Math.random().toString(36).slice(2, 10);
}

function readDraft(): Draft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return { ...EMPTY_DRAFT, ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Petits composants d'interface                                       */
/* ------------------------------------------------------------------ */

function Field({
  label,
  optional,
  children,
  htmlFor,
}: {
  label: string;
  optional?: boolean;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-xs font-bold text-[#475569]">
        {label}
        {optional ? (
          <span className="font-medium text-[#94A3B8]">· facultatif</span>
        ) : (
          <span className="text-[#1E3A5F]">*</span>
        )}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full h-12 px-4 rounded-2xl border border-slate-200 bg-white text-[15px] text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10";

function Stepper({
  current,
  onGo,
  doneMap,
}: {
  current: number;
  onGo: (index: number) => void;
  doneMap: Record<StepId, boolean>;
}) {
  const percent = Math.round((current / (STEPS.length - 1)) * 100);
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Sur mobile, la barre d’étapes défile : on garde l’étape en cours visible.
    const list = listRef.current;
    const item = list?.children[current] as HTMLElement | undefined;
    if (!list || !item) return;
    const target = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
    list.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [current]);
  return (
    <div className="space-y-3">
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#1E3A5F] transition-[width] duration-500 ease-out"
          style={{ width: `${Math.max(6, percent)}%` }}
        />
      </div>
      <ol ref={listRef} className="relative flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
        {STEPS.map((s, i) => {
          const active = i === current;
          const done = doneMap[s.id] && !active;
          return (
            <li key={s.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onGo(i)}
                aria-current={active ? "step" : undefined}
                className={`h-9 pl-1.5 pr-3 rounded-full flex items-center gap-2 text-xs font-bold transition-all cursor-pointer border ${
                  active
                    ? "bg-[#1E3A5F] text-white border-[#1E3A5F] shadow-md shadow-[#1E3A5F]/20"
                    : done
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-white text-[#64748B] border-slate-200 hover:border-slate-300"
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] ${
                    active ? "bg-white/20" : done ? "bg-emerald-500 text-white" : "bg-slate-100"
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
                </span>
                {s.label}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  return (
    <div className="absolute inset-0 bg-[#0F172A]/55 flex flex-col items-center justify-center gap-1 text-white">
      <Loader2 className="w-5 h-5 animate-spin" />
      <span className="text-[11px] font-bold tabular-nums">{value}%</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

function PublishPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "story" ? "story" : "property";

  const {
    data,
    currentUser,
    currentUserAgency,
    openAuthModal,
    completeSellerProfile,
    activeAgencyId,
    setActiveAgencyId,
    publishProperty,
    publishStory,
    showToast,
  } = useActuHome();

  const storiesEnabled = useSiteSettings().features.storiesEnabled;
  const [mode, setMode] = useState<"property" | "story">(initialTab);
  useEffect(() => {
    if (!storiesEnabled) setMode("property");
  }, [storiesEnabled]);
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const topRef = useRef<HTMLDivElement>(null);

  // Activation rapide du profil vendeur
  const [quickWa, setQuickWa] = useState("");
  const [quickAgencyName, setQuickAgencyName] = useState("");
  const [activatingSeller, setActivatingSeller] = useState(false);

  // Formulaire bien (brouillon restauré automatiquement)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [featureInput, setFeatureInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const videoAbort = useRef<AbortController | null>(null);

  // Story 24h
  const [storyMedia, setStoryMedia] = useState<
    { preview: string; url?: string; type: "image" | "video"; progress: number; status: "uploading" | "done" | "error" } | null
  >(null);
  const [storyCaption, setStoryCaption] = useState("");
  const [storyTag, setStoryTag] = useState<StoryTag>("Nouveauté");
  const [storyPropertyId, setStoryPropertyId] = useState("");

  const agencies =
    currentUser && currentUserAgency && !currentUserAgency.isSuspended
      ? [currentUserAgency]
      : [];
  const activeAgency = agencies.find((a) => a.id === activeAgencyId) ?? agencies[0];
  const agencyProperties =
    data?.properties.filter((p) => p.agencyId === activeAgency?.id) ?? [];

  const update = useCallback(<K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }, []);

  /* ---------- Brouillon local : rien n'est perdu si la connexion coupe ---------- */
  useEffect(() => {
    const saved = readDraft();
    if (saved) {
      setDraft(saved);
      setPhotos(
        saved.photoUrls.map((url) => ({ id: randomId(), preview: url, url, progress: 100, status: "done" as const }))
      );
      if (saved.videoUrl) {
        setVideo({ name: "Vidéo", preview: saved.videoUrl, url: saved.videoUrl, progress: 100, status: "done", sizeMb: 0 });
      }
    }
    setDraftLoaded(true);
  }, []);

  const photoUrls = useMemo(
    () => photos.filter((p) => p.status === "done" && p.url).map((p) => p.url as string),
    [photos]
  );

  useEffect(() => {
    if (!draftLoaded) return;
    const timer = window.setTimeout(() => {
      try {
        const persisted: Draft = {
          ...draft,
          // Les images de secours en base64 sont trop lourdes pour le brouillon local.
          photoUrls: photoUrls.filter((u) => !u.startsWith("data:")),
          videoUrl: video?.status === "done" && video.url ? video.url : "",
        };
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(persisted));
      } catch {
        // Stockage plein ou indisponible : on ignore, la publication reste possible.
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draft, photoUrls, video, draftLoaded]);

  /* ---------- Navigation entre les étapes ---------- */
  const goTo = useCallback(
    (index: number) => {
      const next = Math.max(0, Math.min(STEPS.length - 1, index));
      setDirection(next >= stepIndex ? "forward" : "back");
      setStepIndex(next);
      requestAnimationFrame(() =>
        topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      );
    },
    [stepIndex]
  );

  const step = STEPS[stepIndex].id;

  const coords = draft.coords ?? getCityCoordinates(draft.city);
  const uploading =
    photos.some((p) => p.status === "uploading") || video?.status === "uploading";

  const missing: { label: string; step: number }[] = [];
  if (!draft.title.trim()) missing.push({ label: "Titre de l’annonce", step: 1 });
  if (!draft.price || Number(draft.price) <= 0) missing.push({ label: "Prix", step: 1 });
  const descLength = descriptionLength(draft.description);
  if (!draft.city) missing.push({ label: "Ville", step: 3 });
  const priceAlert = priceWarning(draft.transactionType, Number(draft.price), draft.currency);

  const doneMap: Record<StepId, boolean> = {
    type: true,
    details: Boolean(draft.title.trim() && Number(draft.price) > 0),
    media: photoUrls.length > 0,
    place: Boolean(draft.city),
    review: false,
  };

  /* ---------- Photos : compression puis envoi direct vers le stockage ---------- */
  const addPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !currentUser) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      showToast(`Maximum ${MAX_PHOTOS} photos par annonce.`, "warning");
      return;
    }
    const files = Array.from(fileList).slice(0, room);
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const id = randomId();
      let dataUrl: string;
      try {
        const compressed = await compressImageFile(file);
        dataUrl = compressed.dataUrl;
      } catch {
        showToast("Une photo n’a pas pu être lue. Essayez une autre image.", "error");
        continue;
      }
      setPhotos((prev) => [...prev, { id, preview: dataUrl, progress: 0, status: "uploading" }]);
      void (async () => {
        try {
          const blob = await dataUrlToBlob(dataUrl);
          const url = await uploadMediaFile(
            imageBlobToFile(blob, `photo-${id}`),
            currentUser.id,
            "properties",
            (percent) =>
              setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, progress: percent } : p)))
          );
          setPhotos((prev) =>
            prev.map((p) => (p.id === id ? { ...p, url, progress: 100, status: "done" } : p))
          );
        } catch {
          // Secours : la photo compressée est envoyée avec l'annonce et stockée par le serveur.
          setPhotos((prev) =>
            prev.map((p) => (p.id === id ? { ...p, url: dataUrl, progress: 100, status: "done" } : p))
          );
        }
      })();
    }
    if (fileList.length > room) {
      showToast(`Seules ${room} photo(s) ont été ajoutées (limite ${MAX_PHOTOS}).`, "info");
    }
  };

  const removePhoto = (id: string) => setPhotos((prev) => prev.filter((p) => p.id !== id));
  const makeCover = (id: string) =>
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      return target ? [target, ...prev.filter((p) => p.id !== id)] : prev;
    });

  /* ---------- Vidéo : envoi depuis le téléphone, en morceaux ---------- */
  const addVideo = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || !currentUser) return;
    if (!file.type.startsWith("video/")) {
      showToast("Choisissez un fichier vidéo (MP4, MOV, WebM ou 3GP).", "warning");
      return;
    }
    const sizeMb = Math.round((file.size / (1024 * 1024)) * 10) / 10;
    if (sizeMb > MAX_VIDEO_MB) {
      showToast(`La vidéo dépasse ${MAX_VIDEO_MB} Mo. Raccourcissez-la ou filmez en 720p.`, "warning");
      return;
    }
    if (video?.preview.startsWith("blob:")) URL.revokeObjectURL(video.preview);
    const preview = URL.createObjectURL(file);
    setVideo({ name: file.name, preview, progress: 0, status: "uploading", sizeMb });
    videoAbort.current?.abort();
    const controller = new AbortController();
    videoAbort.current = controller;
    try {
      const url = await uploadMediaFile(
        file,
        currentUser.id,
        "videos",
        (percent) => setVideo((prev) => (prev ? { ...prev, progress: percent } : prev)),
        controller.signal
      );
      if (controller.signal.aborted) return;
      setVideo((prev) => (prev ? { ...prev, url, progress: 100, status: "done" } : prev));
      showToast("Vidéo envoyée.", "success");
    } catch (error) {
      if (controller.signal.aborted) return;
      setVideo((prev) => (prev ? { ...prev, status: "error" } : prev));
      showToast(
        error instanceof Error && error.message
          ? `Envoi de la vidéo interrompu : ${error.message}`
          : "Envoi de la vidéo interrompu. Vous pouvez réessayer ou publier sans vidéo.",
        "error"
      );
    }
  };

  const removeVideo = () => {
    videoAbort.current?.abort();
    if (video?.preview.startsWith("blob:")) URL.revokeObjectURL(video.preview);
    setVideo(null);
  };

  /* ---------- Équipements ---------- */
  const toggleFeature = (feature: string) =>
    update(
      "features",
      draft.features.includes(feature)
        ? draft.features.filter((f) => f !== feature)
        : [...draft.features, feature].slice(0, 20)
    );
  const addCustomFeature = () => {
    const value = featureInput.trim();
    if (!value) return;
    if (!draft.features.includes(value)) update("features", [...draft.features, value].slice(0, 20));
    setFeatureInput("");
  };

  /* ---------- Publication ---------- */
  const handlePublishProperty = async () => {
    if (!activeAgency) return;
    if (missing.length > 0) {
      showToast(`À compléter : ${missing.map((m) => m.label).join(", ")}.`, "warning");
      goTo(missing[0].step);
      return;
    }
    if (uploading) {
      showToast("Patientez la fin de l’envoi des fichiers…", "info");
      return;
    }
    setSubmitting(true);
    try {
      const pricePeriod =
        draft.transactionType === "location" || draft.transactionType === "colocation" ? "mois" : "total";
      const created = await publishProperty({
        agencyId: activeAgency.id,
        title: draft.title.trim(),
        description: draft.description.trim(),
        transactionType: draft.transactionType,
        propertyType: draft.propertyType,
        price: Number(draft.price),
        currency: draft.currency,
        pricePeriod,
        surfaceM2: Number(draft.surfaceM2) > 0 ? Math.round(Number(draft.surfaceM2)) : 0,
        rooms: Math.max(1, Math.round(Number(draft.rooms) || 1)),
        bedrooms: Math.max(0, Math.round(Number(draft.bedrooms) || 0)),
        bathrooms: Math.max(0, Math.round(Number(draft.bathrooms) || 0)),
        city: draft.city,
        neighborhood: draft.neighborhood.trim(),
        addressHint: draft.addressHint.trim() || undefined,
        latitude: coords.lat,
        longitude: coords.lng,
        images: photoUrls,
        videoUrl: video?.status === "done" && video.url ? video.url : undefined,
        features: draft.features,
      });
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* rien */
      }
      router.push(`/biens/${created.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erreur de publication", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const resetDraft = () => {
    setDraft(EMPTY_DRAFT);
    setPhotos([]);
    removeVideo();
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* rien */
    }
    goTo(0);
  };

  /* ---------- Story ---------- */
  const handleStoryFile = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || !currentUser) return;
    const isVideo = file.type.startsWith("video/");
    if (!isVideo && !file.type.startsWith("image/")) {
      showToast("Choisissez une photo ou une vidéo.", "warning");
      return;
    }
    if (isVideo && file.size > MAX_VIDEO_MB * 1024 * 1024) {
      showToast(`La vidéo dépasse ${MAX_VIDEO_MB} Mo.`, "warning");
      return;
    }
    if (isVideo) {
      const preview = URL.createObjectURL(file);
      setStoryMedia({ preview, type: "video", progress: 0, status: "uploading" });
      try {
        const url = await uploadMediaFile(file, currentUser.id, "stories", (percent) =>
          setStoryMedia((prev) => (prev ? { ...prev, progress: percent } : prev))
        );
        setStoryMedia((prev) => (prev ? { ...prev, url, progress: 100, status: "done" } : prev));
      } catch {
        setStoryMedia((prev) => (prev ? { ...prev, status: "error" } : prev));
        showToast("Envoi de la vidéo interrompu. Réessayez.", "error");
      }
      return;
    }
    try {
      const { dataUrl } = await compressImageFile(file, { maxWidth: 1080, maxHeight: 1920 });
      setStoryMedia({ preview: dataUrl, type: "image", progress: 0, status: "uploading" });
      try {
        const blob = await dataUrlToBlob(dataUrl);
        const url = await uploadMediaFile(
          imageBlobToFile(blob, "story"),
          currentUser.id,
          "stories",
          (percent) => setStoryMedia((prev) => (prev ? { ...prev, progress: percent } : prev))
        );
        setStoryMedia((prev) => (prev ? { ...prev, url, progress: 100, status: "done" } : prev));
      } catch {
        setStoryMedia((prev) => (prev ? { ...prev, url: dataUrl, progress: 100, status: "done" } : prev));
      }
    } catch {
      showToast("Impossible de lire cette image.", "error");
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAgency) return;
    const linked = agencyProperties.find((p) => p.id === storyPropertyId);
    const fallbackImage = linked && linked.images.length > 0 ? firstPropertyImage(linked.images) : "";
    const mediaUrl = storyMedia?.status === "done" && storyMedia.url ? storyMedia.url : fallbackImage;
    if (storyMedia?.status === "uploading") {
      showToast("Patientez la fin de l’envoi…", "info");
      return;
    }
    if (!mediaUrl) {
      showToast("Ajoutez une photo ou une vidéo, ou liez une annonce qui a des photos.", "warning");
      return;
    }
    setSubmitting(true);
    try {
      await publishStory({
        agencyId: activeAgency.id,
        propertyId: storyPropertyId || undefined,
        mediaUrl,
        mediaType: storyMedia?.status === "done" && storyMedia.url ? storyMedia.type : "image",
        caption: storyCaption.trim() || `${storyTag} chez ${activeAgency.name}`,
        tag: storyTag,
      });
      router.push("/");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erreur de publication", "error");
    } finally {
      setSubmitting(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Rendu                                                               */
  /* ------------------------------------------------------------------ */

  const canPublish = Boolean(currentUser && activeAgency);
  const stepAnimation = direction === "forward" ? "animate-slide-in-right" : "animate-slide-in-left";

  return (
    <AppShell>
      <div ref={topRef} className="max-w-3xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-28 space-y-4 scroll-mt-20">
        {/* En-tête */}
        <header className="relative overflow-hidden rounded-3xl bg-[#0F1E3A] text-white p-5 sm:p-7 shadow-xl shadow-[#1E3A5F]/20 animate-fade-up">
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F3E3BF]">
                <Sparkles className="w-3.5 h-3.5" /> Publication gratuite
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">Publier sur ActuHome</h1>
              <p className="text-sm text-white/70 max-w-md">
                Avancez à votre rythme : seuls le titre, le prix et la ville sont nécessaires. Votre brouillon est
                enregistré automatiquement.
              </p>
            </div>
            {activeAgency && (
              <div className="flex items-center gap-2 rounded-2xl bg-white/10 px-3 py-2 backdrop-blur">
                <span className="text-xs text-white/70">Compte</span>
                {agencies.length > 1 ? (
                  <select
                    value={activeAgency.id}
                    onChange={(e) => setActiveAgencyId(e.target.value)}
                    className="bg-transparent text-sm font-bold outline-none"
                  >
                    {agencies.map((ag) => (
                      <option key={ag.id} value={ag.id} className="text-[#0F172A]">
                        {ag.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-sm font-bold truncate max-w-[160px]">{activeAgency.name}</span>
                )}
                {activeAgency.isVerified && <VerifiedBadge size="md" />}
              </div>
            )}
          </div>

          {/* Bien / Story */}
          {storiesEnabled && (
          <div className="relative mt-5 grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white/10 backdrop-blur">
            {(
              [
                { id: "property", label: "Annonce", icon: Home },
                { id: "story", label: "Story 24h", icon: Camera },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`h-11 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  mode === tab.id ? "bg-white text-[#1E3A5F] shadow-lg" : "text-white/80 hover:text-white"
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>
          )}
        </header>

        {/* Connexion / activation du profil vendeur */}
        {!currentUser ? (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-5 flex flex-wrap items-center justify-between gap-3 animate-fade-up">
            <div className="text-sm text-[#0F172A]">
              <strong>Connectez-vous</strong> pour publier vos biens et stories gratuitement.
            </div>
            <button
              type="button"
              onClick={() => openAuthModal("register")}
              className="h-11 px-5 rounded-2xl bg-[#1E3A5F] text-white text-sm font-bold cursor-pointer"
            >
              Se connecter / S&apos;inscrire
            </button>
          </div>
        ) : !currentUserAgency ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setActivatingSeller(true);
              try {
                await completeSellerProfile({
                  accountType: "individual",
                  agencyName: quickAgencyName.trim() || currentUser.fullName,
                  city: draft.city,
                  neighborhood: draft.neighborhood,
                  whatsappNumber: quickWa,
                });
              } catch (err) {
                showToast(err instanceof Error ? err.message : "Activation impossible", "error");
              } finally {
                setActivatingSeller(false);
              }
            }}
            className="rounded-3xl bg-white border border-emerald-200 p-5 space-y-4 animate-fade-up"
          >
            <div>
              <div className="text-base font-extrabold text-[#0F172A]">Activez votre profil vendeur</div>
              <p className="text-sm text-[#64748B]">
                Les clients vous contacteront directement sur ce numéro WhatsApp.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nom affiché" optional htmlFor="quick-name">
                <input
                  id="quick-name"
                  type="text"
                  placeholder={currentUser.fullName}
                  value={quickAgencyName}
                  onChange={(e) => setQuickAgencyName(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <PhoneNumberField id="quick-wa" label="Numéro WhatsApp" value={quickWa} onChange={setQuickWa} />
            </div>
            <button
              type="submit"
              disabled={activatingSeller || !/^243[0-9]{9}$/.test(quickWa)}
              className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-[#25D366] hover:bg-[#1EBE57] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {activatingSeller ? "Activation…" : "Activer mon profil"}
            </button>
          </form>
        ) : null}

        {/* ======================= ANNONCE ======================= */}
        {mode === "property" && (
          <section className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-6 space-y-6 animate-fade-up">
            <Stepper current={stepIndex} onGo={goTo} doneMap={doneMap} />

            <div key={step} className={`${stepAnimation} space-y-5`}>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#C5A059]">
                  Étape {stepIndex + 1} sur {STEPS.length}
                </p>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">{STEPS[stepIndex].hint}</h2>
              </div>

              {/* Étape 1 : type */}
              {step === "type" && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-3 stagger">
                    {TRANSACTIONS.map((t) => {
                      const active = draft.transactionType === t.value;
                      return (
                        <button
                          key={t.value}
                          type="button"
                          onClick={() => {
                            update("transactionType", t.value);
                            if (t.value === "terrain") update("propertyType", "terrain");
                          }}
                          className={`relative text-left rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                            active
                              ? "border-[#1E3A5F] bg-[#1E3A5F]/[0.04] shadow-md"
                              : "border-slate-200 hover:border-slate-300 bg-white"
                          }`}
                        >
                          {active && (
                            <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[#1E3A5F] text-white flex items-center justify-center animate-scale-in">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                          <t.icon className={`w-6 h-6 mb-3 ${active ? "text-[#1E3A5F]" : "text-[#94A3B8]"}`} />
                          <div className="text-sm font-extrabold text-[#0F172A]">{t.label}</div>
                          <div className="text-xs text-[#64748B]">{t.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#475569]">Type de bien</div>
                    <div className="flex flex-wrap gap-2">
                      {PROPERTY_TYPES.map((t) => {
                        const active = draft.propertyType === t.value;
                        return (
                          <button
                            key={t.value}
                            type="button"
                            onClick={() => update("propertyType", t.value)}
                            className={`h-11 px-4 rounded-2xl border text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                              active
                                ? "bg-[#1E3A5F] text-white border-[#1E3A5F]"
                                : "bg-white text-[#475569] border-slate-200 hover:border-slate-300"
                            }`}
                          >
                            <t.icon className="w-4 h-4" />
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Étape 2 : détails */}
              {step === "details" && (
                <div className="space-y-4">
                  <Field label="Titre de l’annonce" htmlFor="title">
                    <input
                      id="title"
                      type="text"
                      maxLength={140}
                      value={draft.title}
                      onChange={(e) => update("title", e.target.value)}
                      placeholder="Ex. Villa 4 chambres avec jardin à Ngaliema"
                      className={inputClass}
                    />
                  </Field>
                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <Field
                      label={`Prix${
                        draft.transactionType === "location" || draft.transactionType === "colocation"
                          ? " par mois"
                          : ""
                      }`}
                      htmlFor="price"
                    >
                      <input
                        id="price"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={draft.price}
                        onChange={(e) => update("price", e.target.value)}
                        placeholder={draft.currency === "USD" ? "Ex. 120000" : "Ex. 300000000"}
                        className={`${inputClass} tabular-nums`}
                        aria-describedby={priceAlert ? "price-alert" : undefined}
                      />
                      {priceAlert && (
                        <p id="price-alert" role="status" className="text-xs font-medium text-amber-700">
                          {priceAlert}
                        </p>
                      )}
                    </Field>
                    <Field label="Devise">
                      <div className="flex h-12 p-1 rounded-2xl bg-slate-100">
                        {DRC_CURRENCIES.map((option) => (
                          <button
                            key={option.code}
                            type="button"
                            onClick={() => update("currency", option.code)}
                            className={`px-4 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                              draft.currency === option.code ? "bg-white text-[#1E3A5F] shadow" : "text-[#64748B]"
                            }`}
                          >
                            {option.code}
                          </button>
                        ))}
                      </div>
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(
                      [
                        { key: "surfaceM2", label: "Surface m²", icon: Ruler },
                        { key: "rooms", label: "Pièces", icon: Home },
                        { key: "bedrooms", label: "Chambres", icon: BedDouble },
                        { key: "bathrooms", label: "Salles de bain", icon: Bath },
                      ] as const
                    ).map((f) => (
                      <Field key={f.key} label={f.label} optional htmlFor={f.key}>
                        <div className="relative">
                          <f.icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
                          <input
                            id={f.key}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={draft[f.key]}
                            onChange={(e) => update(f.key, e.target.value)}
                            className={`${inputClass} pl-10 tabular-nums`}
                          />
                        </div>
                      </Field>
                    ))}
                  </div>
                  <Field label="Description" htmlFor="desc" optional>
                    <textarea
                      id="desc"
                      rows={5}
                      maxLength={5000}
                      value={draft.description}
                      onChange={(e) => update("description", e.target.value)}
                      placeholder="État du bien, pièces, accès, eau et électricité, sécurité, quartier, documents disponibles…"
                      aria-describedby="desc-help"
                      className={`${inputClass} h-auto py-3 resize-y`}
                    />
                    <p id="desc-help" className="text-xs text-[#64748B]">
                      {descLength > 0
                        ? `${descLength} caractère${descLength > 1 ? "s" : ""}. Une annonce bien décrite reçoit plus de contacts.`
                        : "Décrivez votre bien librement (optionnel). Une annonce bien décrite reçoit plus de contacts."}
                    </p>
                  </Field>
                  <Field label="Équipements" optional>
                    <div className="flex flex-wrap gap-2">
                      {[...FEATURE_SUGGESTIONS, ...draft.features.filter((f) => !FEATURE_SUGGESTIONS.includes(f))].map(
                        (feature) => {
                          const active = draft.features.includes(feature);
                          return (
                            <button
                              key={feature}
                              type="button"
                              onClick={() => toggleFeature(feature)}
                              className={`h-9 px-3.5 rounded-full border text-xs font-bold transition-all cursor-pointer ${
                                active
                                  ? "bg-[#1E3A5F] text-white border-[#1E3A5F]"
                                  : "bg-white text-[#475569] border-slate-200 hover:border-slate-300"
                              }`}
                            >
                              {active && <Check className="inline w-3 h-3 mr-1 -mt-0.5" />}
                              {feature}
                            </button>
                          );
                        }
                      )}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={featureInput}
                        onChange={(e) => setFeatureInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addCustomFeature();
                          }
                        }}
                        placeholder="Autre équipement…"
                        className={`${inputClass} h-10`}
                      />
                      <button
                        type="button"
                        onClick={addCustomFeature}
                        className="h-10 px-4 rounded-2xl border border-slate-200 text-sm font-bold text-[#1E3A5F] cursor-pointer"
                      >
                        Ajouter
                      </button>
                    </div>
                  </Field>
                </div>
              )}

              {/* Étape 3 : médias */}
              {step === "media" && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-extrabold text-[#0F172A]">
                        Photos <span className="text-[#94A3B8] font-semibold">({photos.length}/{MAX_PHOTOS})</span>
                      </div>
                      <span className="text-xs text-[#94A3B8]">facultatif</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="group flex flex-col items-center justify-center gap-1.5 p-5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#1E3A5F] bg-[#F8FAFC] cursor-pointer transition-colors text-center">
                        <ImagePlus className="w-7 h-7 text-[#1E3A5F] transition-transform group-hover:scale-110" />
                        <span className="text-sm font-bold text-[#0F172A]">Galerie</span>
                        <span className="text-[11px] text-[#64748B]">Plusieurs photos à la fois</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={!canPublish}
                          onChange={(e) => {
                            void addPhotos(e.target.files);
                            e.target.value = "";
                          }}
                          className="hidden"
                        />
                      </label>
                      <label className="group flex flex-col items-center justify-center gap-1.5 p-5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#1E3A5F] bg-[#F8FAFC] cursor-pointer transition-colors text-center">
                        <Camera className="w-7 h-7 text-[#1E3A5F] transition-transform group-hover:scale-110" />
                        <span className="text-sm font-bold text-[#0F172A]">Appareil photo</span>
                        <span className="text-[11px] text-[#64748B]">Prendre une photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          disabled={!canPublish}
                          onChange={(e) => {
                            void addPhotos(e.target.files);
                            e.target.value = "";
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {photos.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 stagger">
                        {photos.map((photo, i) => (
                          <div
                            key={photo.id}
                            className="relative aspect-square rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 group"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img loading="lazy" src={photo.preview} alt="" className="w-full h-full object-cover" decoding="async" />
                            {photo.status === "uploading" && <ProgressRing value={photo.progress} />}
                            {i === 0 && (
                              <span className="absolute left-1.5 top-1.5 rounded-full bg-[#C5A059] px-2 py-0.5 text-[10px] font-bold text-white shadow">
                                Couverture
                              </span>
                            )}
                            <div className="absolute right-1.5 top-1.5 flex gap-1">
                              {i !== 0 && photo.status === "done" && (
                                <button
                                  type="button"
                                  onClick={() => makeCover(photo.id)}
                                  aria-label="Utiliser comme couverture"
                                  className="w-7 h-7 rounded-full bg-white/90 text-[#C5A059] flex items-center justify-center shadow cursor-pointer"
                                >
                                  <Star className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => removePhoto(photo.id)}
                                aria-label="Retirer la photo"
                                className="w-7 h-7 rounded-full bg-white/90 text-red-600 flex items-center justify-center shadow cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-[#64748B] flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      Les photos sont allégées automatiquement avant l’envoi pour aller vite, même avec une connexion
                      faible.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-extrabold text-[#0F172A] flex items-center gap-1.5">
                        <Film className="w-4 h-4 text-[#1E3A5F]" /> Vidéo de visite
                      </div>
                      <span className="text-xs text-[#94A3B8]">facultatif</span>
                    </div>
                    {!video ? (
                      <div className="grid grid-cols-2 gap-3">
                        <label className="group flex flex-col items-center justify-center gap-1.5 p-5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#1E3A5F] bg-[#F8FAFC] cursor-pointer transition-colors text-center">
                          <Upload className="w-7 h-7 text-[#1E3A5F] transition-transform group-hover:scale-110" />
                          <span className="text-sm font-bold text-[#0F172A]">Choisir une vidéo</span>
                          <span className="text-[11px] text-[#64748B]">Max {MAX_VIDEO_MB} Mo</span>
                          <input
                            type="file"
                            accept="video/*"
                            disabled={!canPublish}
                            onChange={(e) => {
                              void addVideo(e.target.files);
                              e.target.value = "";
                            }}
                            className="hidden"
                          />
                        </label>
                        <label className="group flex flex-col items-center justify-center gap-1.5 p-5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#1E3A5F] bg-[#F8FAFC] cursor-pointer transition-colors text-center">
                          <Video className="w-7 h-7 text-[#1E3A5F] transition-transform group-hover:scale-110" />
                          <span className="text-sm font-bold text-[#0F172A]">Filmer</span>
                          <span className="text-[11px] text-[#64748B]">Avec la caméra</span>
                          <input
                            type="file"
                            accept="video/*"
                            capture="environment"
                            disabled={!canPublish}
                            onChange={(e) => {
                              void addVideo(e.target.files);
                              e.target.value = "";
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-slate-200 overflow-hidden animate-scale-in">
                        <div className="relative bg-black aspect-video">
                          <video
                            src={video.preview}
                            controls={video.status !== "uploading"}
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-contain"
                          />
                          {video.status === "uploading" && <ProgressRing value={video.progress} />}
                        </div>
                        <div className="flex items-center justify-between gap-3 p-3">
                          <div className="min-w-0 text-xs">
                            <div className="font-bold text-[#0F172A] truncate">{video.name}</div>
                            <div
                              className={
                                video.status === "error"
                                  ? "text-red-600"
                                  : video.status === "done"
                                  ? "text-emerald-600"
                                  : "text-[#64748B]"
                              }
                            >
                              {video.status === "uploading"
                                ? `Envoi… ${video.progress}%${video.sizeMb ? ` · ${video.sizeMb} Mo` : ""}`
                                : video.status === "done"
                                ? "Vidéo prête"
                                : "Envoi interrompu"}
                            </div>
                            {video.status === "uploading" && (
                              <div className="mt-1.5 h-1 w-40 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full bg-[#1E3A5F] transition-[width] duration-300"
                                  style={{ width: `${video.progress}%` }}
                                />
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={removeVideo}
                            className="h-9 px-3 rounded-xl border border-slate-200 text-xs font-bold text-red-600 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" /> Retirer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Étape 4 : emplacement */}
              {step === "place" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Ville" htmlFor="city">
                      <select
                        id="city"
                        value={draft.city}
                        onChange={(e) => {
                          update("city", e.target.value);
                          update("coords", null);
                        }}
                        className={inputClass}
                      >
                        {DRC_CITIES.map((item) => (
                          <option key={item.name} value={item.name}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Quartier / commune" optional htmlFor="nb">
                      <input
                        id="nb"
                        type="text"
                        maxLength={120}
                        value={draft.neighborhood}
                        onChange={(e) => update("neighborhood", e.target.value)}
                        placeholder="Ex. Gombe"
                        className={inputClass}
                      />
                    </Field>
                  </div>
                  <Field label="Repère pour trouver le bien" optional htmlFor="hint">
                    <input
                      id="hint"
                      type="text"
                      maxLength={200}
                      value={draft.addressHint}
                      onChange={(e) => update("addressHint", e.target.value)}
                      placeholder="Ex. Près du rond-point, derrière l’école"
                      className={inputClass}
                    />
                  </Field>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#475569] flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#1E3A5F]" /> Touchez la carte pour placer le bien
                      </span>
                      <span className="text-[#94A3B8]">facultatif</span>
                    </div>
                    <div className="rounded-2xl overflow-hidden border border-slate-200">
                      <DynamicMap
                        properties={[]}
                        heightClass="h-[260px] sm:h-[320px]"
                        pickerMode
                        pickedCoords={coords}
                        onPickCoords={(c) => update("coords", c)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Étape 5 : aperçu */}
              {step === "review" && (
                <div className="space-y-5">
                  <article className="rounded-3xl overflow-hidden border border-slate-200 shadow-lg shadow-slate-200/60 animate-scale-in">
                    <div className="relative aspect-[16/10] bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        loading="lazy"
                        decoding="async"
                        src={photos[0]?.preview || firstPropertyImage([])}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[#1E3A5F] capitalize shadow">
                        {draft.transactionType}
                      </span>
                      {video && (
                        <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white inline-flex items-center gap-1">
                          <Film className="w-3.5 h-3.5" /> Vidéo
                        </span>
                      )}
                      {photos.length > 1 && (
                        <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white">
                          {photos.length} photos
                        </span>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <div className="text-xl font-extrabold text-[#1E3A5F] tabular-nums">
                        {Number(draft.price) > 0
                          ? formatPrice(
                              Number(draft.price),
                              draft.transactionType === "location" || draft.transactionType === "colocation"
                                ? "mois"
                                : "total",
                              draft.currency
                            )
                          : "Prix à renseigner"}
                      </div>
                      <div className="text-base font-bold text-[#0F172A]">
                        {draft.title.trim() || "Titre à renseigner"}
                      </div>
                      <div className="text-sm text-[#64748B] flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {formatPlace(draft.neighborhood, draft.city)}
                      </div>
                      <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold text-[#475569]">
                        {Number(draft.surfaceM2) > 0 && <span>{draft.surfaceM2} m²</span>}
                        {Number(draft.bedrooms) > 0 && <span>{draft.bedrooms} ch.</span>}
                        {Number(draft.bathrooms) > 0 && <span>{draft.bathrooms} sdb</span>}
                        {draft.features.slice(0, 3).map((f) => (
                          <span key={f}>· {f}</span>
                        ))}
                      </div>
                    </div>
                  </article>

                  {missing.length > 0 ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                      <div className="text-sm font-bold text-amber-800">Il manque juste :</div>
                      <div className="flex flex-wrap gap-2">
                        {missing.map((m) => (
                          <button
                            key={m.label}
                            type="button"
                            onClick={() => goTo(m.step)}
                            className="h-9 px-3 rounded-xl bg-white border border-amber-200 text-xs font-bold text-amber-800 cursor-pointer"
                          >
                            {m.label} →
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-2.5 animate-fade-in">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div className="text-sm text-emerald-800">
                        <strong>Votre annonce est prête.</strong>
                        {photos.length === 0 || !video ? (
                          <span>
                            {" "}
                            {photos.length === 0 ? "Sans photo" : "Sans vidéo"}, ce n’est pas grave : vous pourrez
                            l’ajouter plus tard depuis votre espace.
                          </span>
                        ) : null}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={resetDraft}
                    className="text-xs font-bold text-[#94A3B8] hover:text-red-600 cursor-pointer"
                  >
                    Effacer le brouillon et recommencer
                  </button>
                </div>
              )}
            </div>

            {/* Barre d'actions */}
            <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] md:bottom-4 z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-white/90 backdrop-blur border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goTo(stepIndex - 1)}
                disabled={stepIndex === 0}
                className="h-12 px-4 sm:px-5 rounded-2xl border border-slate-200 text-sm font-bold text-[#475569] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-0"
              >
                <ArrowLeft className="w-4 h-4" /> Retour
              </button>
              {step !== "review" ? (
                <div className="flex items-center gap-2">
                  {step === "media" && photos.length === 0 && !video && (
                    <button
                      type="button"
                      onClick={() => goTo(stepIndex + 1)}
                      className="hidden sm:inline h-12 px-3 text-sm font-bold text-[#64748B] cursor-pointer"
                    >
                      Passer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => goTo(stepIndex + 1)}
                    className="h-12 px-5 sm:px-6 whitespace-nowrap rounded-2xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-[#1E3A5F]/20 cursor-pointer"
                  >
                    Continuer <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting || !canPublish}
                  onClick={() => void handlePublishProperty()}
                  className="h-12 px-4 sm:px-6 whitespace-nowrap rounded-2xl bg-[#25D366] hover:bg-[#1EBE57] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-emerald-500/25 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Publication…
                    </>
                  ) : uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Envoi des fichiers…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Publier l’annonce
                    </>
                  )}
                </button>
              )}
            </div>
          </section>
        )}

        {/* ======================= STORY ======================= */}
        {mode === "story" && (
          <form
            onSubmit={handlePublishStory}
            className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-6 animate-fade-up"
          >
            <div className="grid grid-cols-1 sm:grid-cols-[240px_1fr] gap-6 items-start">
              <div className="space-y-3">
                <div className="relative mx-auto w-full max-w-[240px] aspect-[9/16] rounded-3xl overflow-hidden bg-[#0F1E3A] shadow-xl">
                  {storyMedia ? (
                    storyMedia.type === "video" ? (
                      <video
                        src={storyMedia.preview}
                        muted
                        loop
                        autoPlay
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={storyMedia.preview} alt="Aperçu Story" className="w-full h-full object-cover" />
                    )
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/70 p-6 text-center">
                      <Camera className="w-10 h-10" />
                      <span className="text-sm font-semibold">Ajoutez une photo ou une vidéo</span>
                    </div>
                  )}
                  {storyMedia?.status === "uploading" && <ProgressRing value={storyMedia.progress} />}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/55 text-white text-xs font-bold">
                    {storyTag}
                  </span>
                  {storyCaption && (
                    <p className="absolute bottom-0 inset-x-0 p-4 pt-10 bg-gradient-to-t from-black/75 to-transparent text-white text-sm font-semibold">
                      {storyCaption}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="h-11 rounded-2xl border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-xs font-bold text-[#1E3A5F] flex items-center justify-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-4 h-4" /> Galerie
                    <input
                      type="file"
                      accept="image/*,video/*"
                      disabled={!canPublish}
                      onChange={(e) => {
                        void handleStoryFile(e.target.files);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                  <label className="h-11 rounded-2xl border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-xs font-bold text-[#1E3A5F] flex items-center justify-center gap-1.5 cursor-pointer">
                    <Video className="w-4 h-4" /> Filmer
                    <input
                      type="file"
                      accept="video/*"
                      capture="environment"
                      disabled={!canPublish}
                      onChange={(e) => {
                        void handleStoryFile(e.target.files);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0F172A]">Nouvelle Story 24h</h2>
                  <p className="text-sm text-[#64748B]">
                    Visible en haut du fil pendant 24 h, avec un bouton WhatsApp direct.
                  </p>
                </div>
                <Field label="Thème">
                  <div className="flex flex-wrap gap-2">
                    {(["Nouveauté", "Visite rapide", "Baisse de prix", "Exclusivité"] as StoryTag[]).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setStoryTag(tag)}
                        className={`h-9 px-3.5 rounded-full border text-xs font-bold transition-all cursor-pointer ${
                          storyTag === tag
                            ? "bg-[#1E3A5F] text-white border-[#1E3A5F]"
                            : "bg-white text-[#475569] border-slate-200"
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="Texte court" optional htmlFor="story-caption">
                  <textarea
                    id="story-caption"
                    rows={3}
                    maxLength={200}
                    value={storyCaption}
                    onChange={(e) => setStoryCaption(e.target.value)}
                    placeholder="Ex. Visite cet après-midi à Gombe ! Écrivez-nous sur WhatsApp."
                    className={`${inputClass} h-auto py-3`}
                  />
                </Field>
                <Field label="Annonce liée" optional htmlFor="story-prop">
                  <select
                    id="story-prop"
                    value={storyPropertyId}
                    onChange={(e) => setStoryPropertyId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Aucune (renvoi vers votre WhatsApp)</option>
                    {agencyProperties.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.refCode} — {p.title}
                      </option>
                    ))}
                  </select>
                </Field>
                <button
                  type="submit"
                  disabled={submitting || !canPublish || storyMedia?.status === "uploading"}
                  className="w-full h-12 rounded-2xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-[#1E3A5F]/20 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Publication…
                    </>
                  ) : storyMedia?.status === "uploading" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Envoi {storyMedia.progress}%
                    </>
                  ) : (
                    "Publier la Story"
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}

export default function PublierPage() {
  const settings = useSiteSettings();
  const { currentUser } = useActuHome();
  if (!settings.features.publishingOpen && currentUser?.role !== "admin") {
    return <FeatureClosed title="Publication momentanément fermée" text="La publication de nouvelles annonces est suspendue pour le moment. Revenez un peu plus tard." />;
  }
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="max-w-3xl mx-auto p-6 space-y-4">
            <div className="h-40 rounded-3xl skeleton" />
            <div className="h-96 rounded-3xl skeleton" />
          </div>
        </AppShell>
      }
    >
      <PublishPageContent />
    </Suspense>
  );
}
