export type OnboardingRole = "client" | "seller" | "agency";
export type ClientIntent = "buy" | "rent" | "both";

export interface OnboardingDraft {
  role: OnboardingRole | null;
  clientCity: string;
  clientIntent: ClientIntent;
  clientPropertyTypes: string[];
  displayName: string;
  agencyName: string;
  city: string;
  avatarDataUrl: string;
  logoDataUrl: string;
  specialties: string[];
  neighborhoods: string[];
  propertyTypes: string[];
  bio: string;
  whatsappNumber: string;
  availabilityDays: string[];
  availabilityFrom: string;
  availabilityTo: string;
  physicalAddress: string;
  registrationNumber: string;
  badgeDocumentId: string;
  badgeDocumentName: string;
  badgeDeferred: boolean;
  acceptedCharter: boolean;
}

export interface SavedOnboardingDraft {
  draft: OnboardingDraft;
  currentStep: number;
  savedAt: number;
}
