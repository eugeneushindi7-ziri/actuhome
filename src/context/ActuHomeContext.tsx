"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { ActuHomeDatabase } from "@/lib/seed-data";
import type { NewPropertyInput } from "@/lib/property-validation";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  buildAgencyWhatsAppUrl,
  buildWhatsAppUrl,
  formatPrice,
} from "@/lib/whatsapp";
import {
  AdCampaign,
  Agency,
  AnalyticsEvent,
  CampaignObjective,
  PaymentMethod,
  Property,
  PropertyStatus,
  PropertyType,
  ReportReason,
  Story,
  StoryTag,
  TransactionType,
  UserProfile,
} from "@/types/actuhome";
import { formatPlace } from "@/lib/media-placeholders";
import type { SiteSettings } from "@/lib/site-settings";
import { gaEvent } from "@/lib/google-analytics";

interface ToastState {
  id: number;
  message: string;
  tone: "success" | "info" | "warning" | "error";
}

interface ActuHomeContextValue {
  data: (ActuHomeDatabase & {
    currentUser?: UserProfile | null;
    currentUserAgency?: Agency | null;
    googleOAuthDirect?: boolean;
    whatsappOtpRequired?: boolean;
    settings?: SiteSettings;
  }) | null;
  currentUser: UserProfile | null;
  currentUserAgency: Agency | null;
  authModalOpen: boolean;
  authModalTab: "login" | "register";
  openAuthModal: (tab?: "login" | "register") => void;
  closeAuthModal: () => void;
  loginWithEmail: (
    identifier: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ user: UserProfile; agency: Agency | null }>;
  continueWithGoogle: (payload: {
    email: string;
    fullName: string;
    avatarUrl?: string;
    intentRole?: "client" | "seller";
  }) => Promise<{ needsSellerOnboarding: boolean }>;
  completeSellerProfile: (payload: {
    accountType: "individual" | "agency";
    agencyName: string;
    city: string;
    neighborhood: string;
    whatsappNumber: string;
    bio?: string;
  }) => Promise<Agency>;
  updateAccountProfile: (payload: {
    fullName?: string;
    city?: string;
    phoneWhatsapp?: string;
    newPassword?: string;
    currentPassword?: string;
  }) => Promise<void>;
  updateProfileMedia: (target: "avatar" | "cover", url: string | null) => Promise<void>;
  updateAgencyProfile: (
    payload: Pick<
      Agency,
      "name" | "city" | "neighborhood" | "whatsappNumber" | "bio"
    >
  ) => Promise<void>;
  loginDemoAccount: (
    userId: string
  ) => Promise<{ user: UserProfile; agency: Agency | null }>;
  logout: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
  viewedStoryIds: string[];
  activeAgencyId: string;
  setActiveAgencyId: (id: string) => void;
  toast: ToastState | null;
  showToast: (message: string, tone?: ToastState["tone"]) => void;
  refresh: () => Promise<void>;
  getAgencyById: (id: string) => Agency | undefined;
  getPropertyById: (id: string) => Property | undefined;
  openWhatsAppForProperty: (
    property: Property,
    source?: "feed" | "story" | "reel" | "map" | "detail" | "profile"
  ) => void;
  openWhatsAppForStory: (story: Story) => void;
  openWhatsAppForAgency: (agency: Agency) => void;
  toggleFavorite: (propertyId: string) => Promise<void>;
  markStoryViewed: (storyId: string) => void;
  trackDetailClick: (propertyId: string) => void;
  trackReelView: (propertyId: string) => void;
  trackAdImpression: (target: {
    propertyId?: string;
    storyId?: string;
  }) => void;
  publishProperty: (payload: {
    agencyId: string;
    title: string;
    description: string;
    transactionType: TransactionType;
    propertyType: PropertyType;
    price: number;
    currency: string;
    pricePeriod?: "total" | "mois" | "jour";
    surfaceM2: number;
    rooms: number;
    bedrooms: number;
    bathrooms: number;
    city: string;
    neighborhood: string;
    addressHint?: string;
    latitude: number;
    longitude: number;
    images: string[];
    videoUrl?: string;
    reelCaption?: string;
    features: string[];
  }) => Promise<Property>;
  publishStory: (payload: {
    agencyId: string;
    propertyId?: string;
    mediaUrl: string;
    mediaType?: "image" | "video";
    caption: string;
    tag: StoryTag;
  }) => Promise<Story>;
  createCampaign: (payload: {
    agencyId: string;
    targetType: "property" | "story";
    propertyId?: string;
    storyId?: string;
    objective: CampaignObjective;
    targetCity: string;
    targetPropertyType: PropertyType | "all";
    budgetTier: string;
    durationDays: 3 | 7 | 14;
    budgetAmount: number;
    paymentMethod: PaymentMethod;
    paymentOperator?: string;
  }) => Promise<AdCampaign>;
  submitVerification: (payload: {
    subjectType: "individual" | "agency";
    legalName?: string;
    registrationNumber?: string;
    notes?: string;
    identityDocument: File;
    registryDocument?: File;
  }) => Promise<void>;
  submitReport: (payload: {
    propertyId: string;
    agencyId: string;
    reporterName?: string;
    reason: ReportReason;
    details: string;
  }) => Promise<void>;
  submitReview: (payload: {
    agencyId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  registerAgency: (payload: {
    name: string;
    accountType: "agency" | "individual";
    city: string;
    neighborhood: string;
    whatsappNumber: string;
    bio: string;
    email?: string;
  }) => Promise<Agency>;
  moderateVerification: (
    id: string,
    decision: "approved" | "rejected",
    rejectionReason?: string
  ) => Promise<void>;
  moderateReport: (
    id: string,
    action: "dismiss" | "suspend_property" | "suspend_agency" | "revoke_badge"
  ) => Promise<void>;
  toggleAgencyVerification: (id: string, isVerified: boolean) => Promise<void>;
  toggleAgencySuspension: (id: string, isSuspended: boolean) => Promise<void>;
  updatePropertyStatus: (id: string, status: PropertyStatus) => Promise<void>;
  updatePropertyDetails: (id: string, details: PropertyDetailsInput) => Promise<boolean>;
  deleteProperty: (id: string) => Promise<boolean>;
  deleteStory: (id: string) => Promise<boolean>;
  updateStory: (id: string, patch: { caption: string; tag: StoryTag; propertyId: string | null }) => Promise<boolean>;
  updateReview: (id: string, patch: { rating: number; comment: string }) => Promise<boolean>;
  deleteReview: (id: string) => Promise<boolean>;
  resetDemoData: () => Promise<void>;
}

export type PropertyDetailsInput = Omit<NewPropertyInput, "agencyId">;

const ActuHomeContext = createContext<ActuHomeContextValue | undefined>(undefined);

const LEGACY_VIEWED_STORIES_KEY = "actuhome_viewed_stories_v1";
const VIEWED_STORIES_KEY = "actuhome_viewed_stories_v2";
const BOOTSTRAP_CACHE_KEY = "actuhome:bootstrap-cache:v1";
const BOOTSTRAP_CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export function ActuHomeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<
    (ActuHomeDatabase & {
      currentUser?: UserProfile | null;
      currentUserAgency?: Agency | null;
      googleOAuthDirect?: boolean;
      settings?: SiteSettings;
    }) | null
  >(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewedStories, setViewedStories] = useState<{
    accountKey: string;
    storyIds: string[];
  }>({ accountKey: "", storyIds: [] });
  const [activeAgencyId, setActiveAgencyIdState] = useState<string>("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"login" | "register">("register");

  const showToast = useCallback(
    (message: string, tone: ToastState["tone"] = "success") => {
      const id = Date.now();
      setToast({ id, message, tone });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3600);
    },
    []
  );

  const viewerAccountKey = data?.currentUser?.id ?? "guest";
  const viewedStoriesKey = `${VIEWED_STORIES_KEY}:${viewerAccountKey}`;
  const viewedStoryIds = useMemo(
    () => (viewedStories.accountKey === viewerAccountKey ? viewedStories.storyIds : []),
    [viewedStories, viewerAccountKey]
  );

  useEffect(() => {
    try {
      const savedStories =
        localStorage.getItem(viewedStoriesKey) ??
        (viewerAccountKey === "guest"
          ? localStorage.getItem(LEGACY_VIEWED_STORIES_KEY)
          : null);
      const parsed: unknown = savedStories ? JSON.parse(savedStories) : [];
      setViewedStories({
        accountKey: viewerAccountKey,
        storyIds:
          Array.isArray(parsed) &&
          parsed.every((id) => typeof id === "string")
            ? parsed
            : [],
      });
    } catch {
      setViewedStories({ accountKey: viewerAccountKey, storyIds: [] });
    }
  }, [viewerAccountKey, viewedStoriesKey]);

  const setActiveAgencyId = useCallback((id: string) => {
    setActiveAgencyIdState(id);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) throw new Error("Impossible de charger les données ActuHome.");
      const json = (await res.json()) as ActuHomeDatabase & {
        currentUser?: UserProfile | null;
        currentUserAgency?: Agency | null;
      };
      setData(json);
      setActiveAgencyIdState(json.currentUserAgency?.id ?? "");
      // Copie locale : réaffichage instantané au prochain chargement, même hors connexion.
      try {
        localStorage.setItem(BOOTSTRAP_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: json }));
      } catch {
        // Stockage plein : on ignore, l'application reste fonctionnelle.
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur réseau lors du chargement."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const openAuthModal = useCallback((tab: "login" | "register" = "register") => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const loginWithEmail = useCallback(
    async (identifier: string, password: string, rememberMe = false) => {
      const guestFavorites = !data?.currentUser ? data?.favorites ?? [] : [];
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier,
          password,
          remember: rememberMe,
          guestFavorites,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          json.error || "Identifiant ou mot de passe incorrect. Veuillez réessayer."
        );
      }
      await refresh();
      setAuthModalOpen(false);
      showToast(`Ravi de vous revoir, ${json.user.fullName} !`, "success");
      return json;
    },
    [data?.currentUser, data?.favorites, refresh, showToast]
  );

  const continueWithGoogle: ActuHomeContextValue["continueWithGoogle"] =
    useCallback(
      async (payload) => {
        if (isSupabaseConfigured && supabase) {
          const next = new URLSearchParams(window.location.search).get("redirectTo");
          const callback = new URL("/auth/callback", window.location.origin);
          if (next?.startsWith("/") && !next.startsWith("//")) {
            callback.searchParams.set("next", next);
          }
          const { error: oauthErr } = await supabase.auth.signInWithOAuth({
            provider: "google",
            options: {
              redirectTo: callback.toString(),
              queryParams: { prompt: "select_account" },
            },
          });
          if (oauthErr) throw new Error(oauthErr.message);
          return { needsSellerOnboarding: false };
        }

        if (data?.googleOAuthDirect && !payload.email) {
          const next = new URLSearchParams(window.location.search).get("redirectTo");
          const target = new URL("/api/auth/google/oauth", window.location.origin);
          if (next?.startsWith("/") && !next.startsWith("//")) {
            target.searchParams.set("next", next);
          }
          window.location.href = target.toString();
          return { needsSellerOnboarding: false };
        }

        throw new Error("La connexion Google n'est pas encore configurée.");
      },
      [data?.googleOAuthDirect]
    );

  const updateAccountProfile: ActuHomeContextValue["updateAccountProfile"] =
    useCallback(
      async (payload) => {
        const res = await fetch("/api/auth/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Erreur lors de la mise à jour.");
        }
        await refresh();
        showToast("Profil mis à jour avec succès.", "success");
      },
      [refresh, showToast]
    );

  const updateProfileMedia: ActuHomeContextValue["updateProfileMedia"] = useCallback(
    async (target, url) => {
      const res = await fetch("/api/auth/profile/media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, url }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Impossible d’enregistrer la photo.");
      }
      await refresh();
      showToast(
        url
          ? target === "avatar"
            ? "Photo de profil mise à jour."
            : "Photo de couverture mise à jour."
          : "Photo retirée.",
        "success"
      );
    },
    [refresh, showToast]
  );

  const updateAgencyProfile: ActuHomeContextValue["updateAgencyProfile"] =
    useCallback(
      async (payload) => {
        const res = await fetch("/api/agencies/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Erreur lors de la mise à jour.");
        }
        await refresh();
        showToast("Profil professionnel mis à jour.", "success");
      },
      [refresh, showToast]
    );

  const completeSellerProfile: ActuHomeContextValue["completeSellerProfile"] =
    useCallback(
      async (payload) => {
        const res = await fetch("/api/auth/complete-seller", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(
            json.error || "Erreur lors de l'activation du profil vendeur."
          );
        }
        setActiveAgencyId(json.agency.id);
        await refresh();
        setAuthModalOpen(false);
        showToast(
          json.agency?.accountType === "agency"
            ? "Profil agence activé. Bienvenue dans votre tableau de bord !"
            : "Profil vendeur activé. Bienvenue dans votre tableau de bord !",
          "success"
        );
        return json.agency;
      },
      [refresh, setActiveAgencyId, showToast]
    );

  const loginDemoAccount = useCallback(
    async (userId: string) => {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demoUserId: userId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur connexion démo");
      await refresh();
      setAuthModalOpen(false);
      showToast(`Connecté en tant que ${json.user.fullName}`, "info");
      return json;
    },
    [refresh, showToast]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await refresh();
    showToast("Vous êtes déconnecté.", "info");
  }, [refresh, showToast]);

  useEffect(() => {
    // 1) Affichage immédiat de la dernière copie connue ; 2) actualisation en arrière-plan.
    try {
      const raw = localStorage.getItem(BOOTSTRAP_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as { savedAt: number; data: NonNullable<typeof data> };
        if (cached?.data && Date.now() - cached.savedAt < BOOTSTRAP_CACHE_MAX_AGE) {
          setData((current) => current ?? cached.data);
          setActiveAgencyIdState((current) => current || cached.data.currentUserAgency?.id || "");
          setIsLoading(false);
        }
      }
    } catch {
      // Copie illisible : on attend simplement le réseau.
    }
    void refresh();
    // Retour du réseau ou de l'application au premier plan : données fraîches.
    const onOnline = () => void refresh();
    let lastFocusRefresh = Date.now();
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFocusRefresh > 60_000) {
        lastFocusRefresh = Date.now();
        void refresh();
      }
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const onboardingIncomplete =
    !isLoading &&
    data?.currentUser?.onboardingCompleted === false &&
    pathname !== "/onboarding";

  useEffect(() => {
    if (!onboardingIncomplete) return;
    const requestedPath =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : pathname;
    router.replace(
      `/onboarding?redirectTo=${encodeURIComponent(requestedPath)}`
    );
  }, [onboardingIncomplete, pathname, router]);

  const getAgencyById = useCallback(
    (id: string) => data?.agencies.find((a) => a.id === id),
    [data]
  );

  const getPropertyById = useCallback(
    (id: string) => data?.properties.find((p) => p.id === id),
    [data]
  );

  const sendAnalytics = useCallback(
    (payload: {
      eventType: AnalyticsEvent["eventType"];
      propertyId?: string;
      storyId?: string;
      source?: string;
    }) => {
      void fetch("/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      // Google Analytics (si accepté par le visiteur) : contacts WhatsApp et partages = événements clés.
      if (payload.eventType === "whatsapp_click" || payload.eventType === "story_whatsapp_click") {
        gaEvent("contact_whatsapp", { source: payload.source, property_id: payload.propertyId });
      } else if (payload.eventType === "share_click") {
        gaEvent("share", { source: payload.source, item_id: payload.propertyId });
      }
    },
    []
  );

  const openWhatsAppForProperty = useCallback(
    (
      property: Property,
      source: "feed" | "story" | "reel" | "map" | "detail" | "profile" = "feed"
    ) => {
      const agency = data?.agencies.find((a) => a.id === property.agencyId);
      if (!agency) return;

      const origin =
        typeof window !== "undefined" ? window.location.origin : "https://actuhome.app";
      const propertyUrl = `${origin}/biens/${property.id}`;
      const priceFormatted = formatPrice(
        property.price,
        property.pricePeriod,
        property.currency
      );

      const waUrl = buildWhatsAppUrl({
        phoneWhatsapp: agency.whatsappNumber,
        title: property.title,
        refCode: property.refCode,
        neighborhood: `${formatPlace(property.neighborhood, property.city)}`,
        priceFormatted,
        propertyUrl,
      });

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          properties: prev.properties.map((p) =>
            p.id === property.id
              ? { ...p, whatsappClicksCount: p.whatsappClicksCount + 1 }
              : p
          ),
          adCampaigns: prev.adCampaigns.map((c) =>
            c.propertyId === property.id && c.status === "active"
              ? { ...c, whatsappClicks: c.whatsappClicks + 1 }
              : c
          ),
        };
      });

      sendAnalytics({
        eventType: "whatsapp_click",
        propertyId: property.id,
        source,
      });

      window.open(waUrl, "_blank", "noopener,noreferrer");
      showToast(`Ouverture de WhatsApp avec ${agency.name}...`, "success");
    },
    [data, sendAnalytics, showToast]
  );

  const openWhatsAppForStory = useCallback(
    (story: Story) => {
      const agency = data?.agencies.find((a) => a.id === story.agencyId);
      if (!agency) return;

      const linkedProp = story.propertyId
        ? data?.properties.find((p) => p.id === story.propertyId)
        : undefined;

      let waUrl: string;
      if (linkedProp) {
        const origin =
          typeof window !== "undefined" ? window.location.origin : "https://actuhome.app";
        waUrl = buildWhatsAppUrl({
          phoneWhatsapp: agency.whatsappNumber,
          title: linkedProp.title,
          refCode: linkedProp.refCode,
          neighborhood: `${formatPlace(linkedProp.neighborhood, linkedProp.city)}`,
          priceFormatted: formatPrice(
            linkedProp.price,
            linkedProp.pricePeriod,
            linkedProp.currency
          ),
          propertyUrl: `${origin}/biens/${linkedProp.id}`,
        });
      } else {
        waUrl = buildAgencyWhatsAppUrl({
          phoneWhatsapp: agency.whatsappNumber,
          agencyName: agency.name,
          storyCaption: story.caption,
        });
      }

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stories: prev.stories.map((s) =>
            s.id === story.id
              ? { ...s, whatsappClicksCount: s.whatsappClicksCount + 1 }
              : s
          ),
          properties: linkedProp
            ? prev.properties.map((p) =>
                p.id === linkedProp.id
                  ? { ...p, whatsappClicksCount: p.whatsappClicksCount + 1 }
                  : p
              )
            : prev.properties,
        };
      });

      sendAnalytics({
        eventType: "story_whatsapp_click",
        storyId: story.id,
        propertyId: linkedProp?.id,
        source: "story",
      });

      window.open(waUrl, "_blank", "noopener,noreferrer");
      showToast(`Message pré-rempli envoyé vers WhatsApp (${agency.name})`, "success");
    },
    [data, sendAnalytics, showToast]
  );

  const openWhatsAppForAgency = useCallback(
    (agency: Agency) => {
      const waUrl = buildAgencyWhatsAppUrl({
        phoneWhatsapp: agency.whatsappNumber,
        agencyName: agency.name,
      });
      window.open(waUrl, "_blank", "noopener,noreferrer");
      showToast(`Discussion WhatsApp ouverte avec ${agency.name}`, "success");
    },
    [showToast]
  );

  const toggleFavorite = useCallback(
    async (propertyId: string) => {
      if (!data?.currentUser) {
        openAuthModal("login");
        showToast("Connectez-vous pour enregistrer vos favoris.", "info");
        return;
      }

      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.favorites.includes(propertyId);
        return {
          ...prev,
          favorites: exists
            ? prev.favorites.filter((id) => id !== propertyId)
            : [...prev.favorites, propertyId],
          properties: prev.properties.map((p) =>
            p.id === propertyId
              ? {
                  ...p,
                  favoritesCount: exists
                    ? Math.max(0, p.favoritesCount - 1)
                    : p.favoritesCount + 1,
                }
              : p
          ),
        };
      });

      try {
        const res = await fetch("/api/favorites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ propertyId }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Impossible de mettre à jour vos favoris.");
        }
        setData((prev) => (prev ? { ...prev, favorites: json.favorites } : prev));
      } catch {
        await refresh();
        showToast("Impossible de mettre à jour vos favoris. Réessayez.", "error");
      }
    },
    [data?.currentUser, openAuthModal, refresh, showToast]
  );

  const markStoryViewed = useCallback(
    (storyId: string) => {
      setViewedStories((prev) => {
        const existing =
          prev.accountKey === viewerAccountKey ? prev.storyIds : [];
        if (existing.includes(storyId)) return prev;
        const next = [...existing, storyId];
        try {
          localStorage.setItem(viewedStoriesKey, JSON.stringify(next));
        } catch {
          // ignore
        }
        return { accountKey: viewerAccountKey, storyIds: next };
      });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stories: prev.stories.map((s) =>
            s.id === storyId ? { ...s, viewsCount: s.viewsCount + 1 } : s
          ),
        };
      });
      sendAnalytics({ eventType: "story_view", storyId, source: "story" });
    },
    [sendAnalytics, viewerAccountKey, viewedStoriesKey]
  );

  const trackDetailClick = useCallback(
    (propertyId: string) => {
      sendAnalytics({ eventType: "detail_click", propertyId, source: "feed" });
    },
    [sendAnalytics]
  );

  const trackReelView = useCallback(
    (propertyId: string) => {
      sendAnalytics({ eventType: "reel_view", propertyId, source: "reel" });
    },
    [sendAnalytics]
  );

  const trackAdImpression = useCallback(
    (target: { propertyId?: string; storyId?: string }) => {
      sendAnalytics({
        eventType: "ad_impression",
        ...target,
        source: target.storyId ? "story" : "feed",
      });
    },
    [sendAnalytics]
  );

  const publishProperty: ActuHomeContextValue["publishProperty"] = useCallback(
    async (payload) => {
      const res = await fetch("/api/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Erreur lors de la publication.");
      }
      const { property } = await res.json();
      await refresh();
      showToast("Bien publié en direct sur ActuHome !", "success");
      return property;
    },
    [refresh, showToast]
  );

  const publishStory: ActuHomeContextValue["publishStory"] = useCallback(
    async (payload) => {
      const res = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Erreur lors de la création de la story.");
      }
      const { story } = await res.json();
      await refresh();
      showToast("Story 24h publiée !", "success");
      return story;
    },
    [refresh, showToast]
  );

  const createCampaign: ActuHomeContextValue["createCampaign"] = useCallback(
    async (payload) => {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Erreur lors de la création de la campagne.");
      }
      const { campaign } = await res.json();
      await refresh();
      showToast(
        process.env.NODE_ENV === "development"
          ? "Campagne de démonstration activée."
          : "Campagne créée.",
        "success"
      );
      return campaign;
    },
    [refresh, showToast]
  );

  const submitVerification: ActuHomeContextValue["submitVerification"] = useCallback(
    async (payload) => {
      const body = new FormData();
      body.set("subjectType", payload.subjectType);
      if (payload.legalName) body.set("legalName", payload.legalName);
      if (payload.registrationNumber) {
        body.set("registrationNumber", payload.registrationNumber);
      }
      if (payload.notes) body.set("notes", payload.notes);
      body.set("identityDocument", payload.identityDocument);
      if (payload.registryDocument) {
        body.set("registryDocument", payload.registryDocument);
      }
      const res = await fetch("/api/verifications", {
        method: "POST",
        body,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Erreur lors de la demande.");
      }
      await refresh();
      showToast("Demande de Badge Bleu envoyée à la modération.", "info");
    },
    [refresh, showToast]
  );

  const submitReport: ActuHomeContextValue["submitReport"] = useCallback(
    async (payload) => {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Erreur lors du signalement.");
      }
      await refresh();
      showToast("Signalement transmis à l'équipe ActuHome.", "warning");
    },
    [refresh, showToast]
  );

  const submitReview: ActuHomeContextValue["submitReview"] = useCallback(
    async (payload) => {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Erreur lors de l'envoi de l'avis.");
      }
      await refresh();
      showToast("Merci ! Votre avis a été publié (non vérifié).", "success");
    },
    [refresh, showToast]
  );

  const registerAgency: ActuHomeContextValue["registerAgency"] = useCallback(
    async (payload) => {
      const res = await fetch("/api/agencies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Erreur lors de l'inscription.");
      }
      const { agency } = await res.json();
      setActiveAgencyId(agency.id);
      await refresh();
      showToast("Profil vendeur enregistré.", "success");
      return agency;
    },
    [refresh, setActiveAgencyId, showToast]
  );

  const moderateVerification = useCallback(
    async (id: string, decision: "approved" | "rejected", rejectionReason?: string) => {
      const response = await fetch("/api/verifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision, rejectionReason }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        showToast(error.error || "Erreur lors de la modération.", "error");
        return;
      }
      await refresh();
      showToast(
        decision === "approved"
          ? "Dossier approuvé. Le Badge Bleu sera actif si un abonnement est valide."
          : "Demande de certification refusée.",
        decision === "approved" ? "success" : "warning"
      );
    },
    [refresh, showToast]
  );

  const moderateReport = useCallback(
    async (
      id: string,
      action: "dismiss" | "suspend_property" | "suspend_agency" | "revoke_badge"
    ) => {
      await fetch("/api/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      await refresh();
      showToast("Action de modération appliquée.", "info");
    },
    [refresh, showToast]
  );

  const toggleAgencyVerification = useCallback(
    async (id: string, isVerified: boolean) => {
      const response = await fetch("/api/agencies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, isVerified }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        showToast(error.error || "Impossible de modifier le Badge Bleu.", "error");
        return;
      }
      await refresh();
      showToast(
        isVerified ? "Badge Bleu activé." : "Badge Bleu retiré.",
        isVerified ? "success" : "warning"
      );
    },
    [refresh, showToast]
  );

  const toggleAgencySuspension = useCallback(
    async (id: string, isSuspended: boolean) => {
      await fetch("/api/agencies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, isSuspended }),
      });
      await refresh();
      showToast(
        isSuspended ? "Compte suspendu." : "Compte réactivé.",
        isSuspended ? "warning" : "success"
      );
    },
    [refresh, showToast]
  );

  const updatePropertyStatus = useCallback(
    async (id: string, status: PropertyStatus) => {
      const response = await fetch(`/api/properties/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        showToast(result.error || "Mise à jour du statut impossible.", "error");
        return;
      }
      await refresh();
      showToast("Statut du bien mis à jour.", "info");
    },
    [refresh, showToast]
  );

  const updatePropertyDetails = useCallback(
    async (id: string, details: PropertyDetailsInput) => {
      const response = await fetch(`/api/properties/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ details }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        showToast(result.error || "Modification de l’annonce impossible.", "error");
        return false;
      }
      await refresh();
      showToast("Annonce mise à jour.", "success");
      return true;
    },
    [refresh, showToast]
  );

  const deleteProperty = useCallback(
    async (id: string) => {
      const response = await fetch(`/api/properties/${id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        showToast(result.error || "Suppression de l’annonce impossible.", "error");
        return false;
      }
      await refresh();
      showToast("Annonce supprimée.", "info");
      return true;
    },
    [refresh, showToast]
  );

  const deleteStory = useCallback(
    async (id: string) => {
      const response = await fetch(`/api/stories/${id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        showToast(result.error || "Suppression de la story impossible.", "error");
        return false;
      }
      await refresh();
      showToast("Story supprimée.", "info");
      return true;
    },
    [refresh, showToast]
  );

  const updateStory = useCallback(
    async (id: string, patch: { caption: string; tag: StoryTag; propertyId: string | null }) => {
      const response = await fetch(`/api/stories/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        showToast(result.error || "Modification de la story impossible.", "error");
        return false;
      }
      await refresh();
      showToast("Story mise à jour.", "success");
      return true;
    },
    [refresh, showToast]
  );

  const updateReview = useCallback(
    async (id: string, patch: { rating: number; comment: string }) => {
      const response = await fetch(`/api/reviews/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        showToast(result.error || "Modification de l'avis impossible.", "error");
        return false;
      }
      await refresh();
      showToast("Votre avis a été modifié.", "success");
      return true;
    },
    [refresh, showToast]
  );

  const deleteReview = useCallback(
    async (id: string) => {
      const response = await fetch(`/api/reviews/${id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        showToast(result.error || "Suppression de l'avis impossible.", "error");
        return false;
      }
      await refresh();
      showToast("Avis supprimé.", "info");
      return true;
    },
    [refresh, showToast]
  );

  const resetDemoData = useCallback(async () => {
    const response = await fetch("/api/bootstrap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      showToast(
        result.error || "La réinitialisation de la démo a échoué.",
        "error"
      );
      return;
    }
    setViewedStories({ accountKey: viewerAccountKey, storyIds: [] });
    try {
      localStorage.removeItem(viewedStoriesKey);
      if (viewerAccountKey === "guest") {
        localStorage.removeItem(LEGACY_VIEWED_STORIES_KEY);
      }
    } catch {
      // ignore
    }
    await refresh();
    showToast("Données de démonstration réinitialisées.", "info");
  }, [refresh, showToast, viewerAccountKey, viewedStoriesKey]);

  const value = useMemo<ActuHomeContextValue>(
    () => ({
      data,
      currentUser: data?.currentUser ?? null,
      currentUserAgency: data?.currentUserAgency ?? null,
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
      loginWithEmail,
      continueWithGoogle,
      completeSellerProfile,
      updateAccountProfile,
      updateProfileMedia,
      updateAgencyProfile,
      loginDemoAccount,
      logout,
      isLoading,
      error,
      viewedStoryIds,
      activeAgencyId,
      setActiveAgencyId,
      toast,
      showToast,
      refresh,
      getAgencyById,
      getPropertyById,
      openWhatsAppForProperty,
      openWhatsAppForStory,
      openWhatsAppForAgency,
      toggleFavorite,
      markStoryViewed,
      trackDetailClick,
      trackReelView,
      trackAdImpression,
      publishProperty,
      publishStory,
      createCampaign,
      submitVerification,
      submitReport,
      submitReview,
      registerAgency,
      moderateVerification,
      moderateReport,
      toggleAgencyVerification,
      toggleAgencySuspension,
      updatePropertyStatus,
      updatePropertyDetails,
      deleteProperty,
      deleteStory,
      updateStory,
      updateReview,
      deleteReview,
      resetDemoData,
    }),
    [
      data,
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
      loginWithEmail,
      continueWithGoogle,
      completeSellerProfile,
      updateAccountProfile,
      updateProfileMedia,
      updateAgencyProfile,
      loginDemoAccount,
      logout,
      isLoading,
      error,
      viewedStoryIds,
      activeAgencyId,
      setActiveAgencyId,
      toast,
      showToast,
      refresh,
      getAgencyById,
      getPropertyById,
      openWhatsAppForProperty,
      openWhatsAppForStory,
      openWhatsAppForAgency,
      toggleFavorite,
      markStoryViewed,
      trackDetailClick,
      trackReelView,
      trackAdImpression,
      publishProperty,
      publishStory,
      createCampaign,
      submitVerification,
      submitReport,
      submitReview,
      registerAgency,
      moderateVerification,
      moderateReport,
      toggleAgencyVerification,
      toggleAgencySuspension,
      updatePropertyStatus,
      updatePropertyDetails,
      deleteProperty,
      deleteStory,
      updateStory,
      updateReview,
      deleteReview,
      resetDemoData,
    ]
  );

  return (
    <ActuHomeContext.Provider value={value}>
      {onboardingIncomplete ? (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-[#1E3A5F]/20 border-t-[#1E3A5F]" />
          <span className="sr-only">Redirection vers la configuration du profil</span>
        </div>
      ) : (
        children
      )}
    </ActuHomeContext.Provider>
  );
}

export function useActuHome() {
  const ctx = useContext(ActuHomeContext);
  if (!ctx) {
    throw new Error("useActuHome doit être utilisé dans ActuHomeProvider.");
  }
  return ctx;
}
