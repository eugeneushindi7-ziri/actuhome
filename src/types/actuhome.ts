export type UserRole = "client" | "seller" | "agency" | "admin";

export type TransactionType = "vente" | "location" | "colocation" | "terrain";
export type PropertyType = "maison" | "appartement" | "studio" | "bureau" | "terrain";
export type PricePeriod = "total" | "mois" | "jour";
export type PropertyStatus = "active" | "sold" | "rented" | "suspended";
export type VerificationStatus =
  | "none"
  | "pending"
  | "pending_review"
  | "approved"
  | "rejected";
export type StoryTag = "Visite rapide" | "Baisse de prix" | "Exclusivité" | "Nouveauté";
export type CampaignObjective = "views" | "whatsapp_clicks";
export type PaymentMethod = "mobile_money" | "card";
export type ReportReason =
  | "fraud"
  | "already_sold"
  | "wrong_price"
  | "duplicate"
  | "inappropriate";

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  coverUrl?: string;
  phoneWhatsapp: string;
  whatsappVerified: boolean;
  role: UserRole;
  city: string;
  authProvider?: "email" | "google";
  googleSub?: string;
  emailVerified?: boolean;
  hasPassword?: boolean;
  lastLoginAt?: string;
  passwordHash?: string;
  onboardingCompleted?: boolean;
  suspendedUntil?: string;
  suspensionReason?: string;
  marketingOptOut?: boolean;
  createdAt: string;
}

export interface UserSessionInfo {
  id: string;
  authProvider: "email" | "google";
  userAgent: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface Agency {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  accountType: "agency" | "individual";
  logoUrl: string;
  coverUrl: string;
  bio: string;
  city: string;
  neighborhood: string;
  whatsappNumber: string;
  specialties?: string[];
  serviceAreas?: string[];
  propertyTypes?: string[];
  availabilityDays?: string[];
  availabilityFrom?: string;
  availabilityTo?: string;
  isVerified: boolean;
  verificationStatus: VerificationStatus;
  reactivityScore: number;
  responseTimeLabel: string;
  isSuspended: boolean;
  createdAt: string;
}

export interface Property {
  id: string;
  refCode: string;
  agencyId: string;
  title: string;
  description: string;
  transactionType: TransactionType;
  propertyType: PropertyType;
  price: number;
  currency: string;
  pricePeriod: PricePeriod;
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
  status: PropertyStatus;
  isSponsored: boolean;
  sponsorshipWeight?: number;
  sponsoredImpressionsToday?: number;
  sponsorshipEndsAt?: string;
  viewsCount: number;
  whatsappClicksCount: number;
  favoritesCount: number;
  createdAt: string;
}

export interface Story {
  id: string;
  agencyId: string;
  propertyId?: string;
  mediaUrl: string;
  mediaType: "image" | "video";
  caption: string;
  tag: StoryTag;
  viewsCount: number;
  whatsappClicksCount: number;
  isSponsored: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface AdCampaign {
  id: string;
  agencyId: string;
  targetType: "property" | "story";
  propertyId?: string;
  storyId?: string;
  objective: CampaignObjective;
  targetCity: string;
  targetPropertyType?: PropertyType | "all";
  budgetTier: string;
  durationDays: 3 | 7 | 14;
  budgetAmount: number;
  paymentMethod: PaymentMethod;
  paymentOperator?: string;
  paymentStatus?: "pending" | "paid" | "failed";
  status: "active" | "paused" | "ended";
  impressions: number;
  detailClicks: number;
  whatsappClicks: number;
  startsAt: string;
  endsAt: string;
  createdAt: string;
}

export interface VerificationRequest {
  id: string;
  agencyId: string;
  subjectType?: "individual" | "agency";
  legalName?: string;
  identityDocumentId?: string;
  registryDocumentId?: string;
  addressProofDocumentId?: string;
  idDocumentName: string;
  registryDocumentName?: string;
  addressProofName: string;
  registrationNumber?: string;
  documents?: Array<{
    id: string;
    documentType: "identity" | "registry";
    fileName: string;
    contentType: string;
  }>;
  notes?: string;
  status: "pending" | "pending_review" | "approved" | "rejected";
  rejectionReason?: string;
  createdAt: string;
  reviewedAt?: string;
}

export type MonetizationPaymentStatus = "pending" | "paid" | "failed" | "cancelled";

export interface MonetizationPayment {
  id: string;
  offerCode: string;
  amountCents: number;
  currency: "USD";
  status: MonetizationPaymentStatus;
  reference: string;
  paymentMethod: "mobile_money" | "card";
  checkoutUrl?: string;
  providerTransactionId?: string;
  paidAt?: string;
  createdAt: string;
}

export interface PremiumDailyAnalytics {
  date: string;
  views: number;
  whatsappClicks: number;
}

export interface PropertyReport {
  id: string;
  propertyId: string;
  agencyId: string;
  reporterName: string;
  reason: ReportReason;
  details: string;
  status: "open" | "resolved" | "dismissed";
  createdAt: string;
}

export interface AgencyReview {
  id: string;
  agencyId: string;
  reviewerUserId?: string;
  authorName: string;
  rating: number;
  comment: string;
  verifiedWhatsappContact: boolean;
  createdAt: string;
  updatedAt?: string;
  /** Avis rédigé par l'utilisateur connecté (il peut le modifier ou le supprimer). */
  isMine?: boolean;
}

export interface AnalyticsEvent {
  id: string;
  eventType:
    | "property_view"
    | "detail_click"
    | "whatsapp_click"
    | "story_view"
    | "story_whatsapp_click"
    | "reel_view"
    | "share_click"
    | "ad_impression";
  propertyId?: string;
  storyId?: string;
  campaignId?: string;
  agencyId: string;
  source: "feed" | "story" | "reel" | "map" | "detail" | "profile";
  createdAt: string;
}

export interface PropertyFilters {
  query: string;
  transactionType: TransactionType | "all";
  propertyType: PropertyType | "all";
  city: string;
  currency: "USD" | "CDF";
  minPrice: string;
  maxPrice: string;
  minSurface: string;
  minRooms: string;
  verifiedOnly: boolean;
}
