import { UserProfile } from "@/types/actuhome";
import {
  OnboardingDraft,
  OnboardingRole,
} from "@/types/onboarding";

export interface OnboardingStep {
  id: "role" | "identity" | "whatsapp" | "trust" | "review";
  label: string;
  title: string;
}

export function createInitialOnboardingDraft(
  user: UserProfile
): OnboardingDraft {
  return {
    role: null,
    clientCity: user.city || "",
    clientIntent: "buy",
    clientPropertyTypes: [],
    displayName: user.fullName,
    agencyName: "",
    city: user.city || "",
    avatarDataUrl: "",
    logoDataUrl: "",
    specialties: [],
    neighborhoods: [],
    propertyTypes: [],
    bio: "",
    whatsappNumber: user.phoneWhatsapp || "",
    availabilityDays: ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"],
    availabilityFrom: "08:00",
    availabilityTo: "18:00",
    physicalAddress: "",
    registrationNumber: "",
    badgeDocumentId: "",
    badgeDocumentName: "",
    badgeDeferred: false,
    acceptedCharter: false,
  };
}

export function getOnboardingSteps(
  role: OnboardingRole | null
): OnboardingStep[] {
  if (role === "client" || role === null) {
    return [
      { id: "role", label: "Profil", title: "Votre profil" },
      { id: "identity", label: "Recherche", title: "Vos critères" },
    ];
  }
  if (role === "seller") {
    return [
      { id: "role", label: "Profil", title: "Votre profil" },
      { id: "identity", label: "Identité", title: "Votre identité" },
      { id: "whatsapp", label: "WhatsApp", title: "Votre contact" },
      { id: "review", label: "Activation", title: "Activation" },
    ];
  }
  return [
    { id: "role", label: "Profil", title: "Votre profil" },
    { id: "identity", label: "Agence", title: "Votre agence" },
    { id: "whatsapp", label: "WhatsApp", title: "Votre contact" },
    { id: "review", label: "Activation", title: "Récapitulatif" },
  ];
}

export function validateOnboardingStep(
  draft: OnboardingDraft,
  stepId: OnboardingStep["id"]
): string | null {
  if (stepId === "role") {
    return draft.role ? null : "Choisissez votre profil pour continuer.";
  }
  if (stepId === "identity" && draft.role === "client") {
    if (draft.clientCity.trim().length < 2) {
      return "Indiquez une ville pour votre recherche.";
    }
    if (draft.clientPropertyTypes.length === 0) {
      return "Sélectionnez au moins un type de bien.";
    }
  }
  if (stepId === "identity" && draft.role === "seller") {
    if (draft.displayName.trim().length < 2 || draft.city.trim().length < 2) {
      return "Renseignez votre nom et votre ville.";
    }
    if (draft.propertyTypes.length === 0) {
      return "Sélectionnez au moins un type de bien proposé.";
    }
  }
  if (stepId === "identity" && draft.role === "agency") {
    if (draft.agencyName.trim().length < 2 || draft.city.trim().length < 2) {
      return "Renseignez le nom de votre agence et sa ville.";
    }
    if (draft.propertyTypes.length === 0) {
      return "Sélectionnez au moins un type de bien proposé.";
    }
  }
  if (stepId === "whatsapp") {
    const digits = draft.whatsappNumber.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
      return "Veuillez entrer un numéro WhatsApp valide.";
    }
  }
  if (
    stepId === "trust" &&
    draft.role === "agency" &&
    !draft.acceptedCharter
  ) {
    return "Vous devez accepter la Charte qualité ActuHome.";
  }
  if (
    stepId === "review" &&
    draft.role !== "client" &&
    !draft.acceptedCharter
  ) {
    return "Vous devez accepter la Charte qualité ActuHome.";
  }
  return null;
}

export const PROPERTY_TYPES = [
  "Appartement",
  "Maison",
  "Villa",
  "Terrain",
  "Studio",
  "Commerce",
];

export const AGENCY_SPECIALTIES = [
  "Vente",
  "Location",
  "Terrains",
  "Gestion",
  "Luxe",
];
