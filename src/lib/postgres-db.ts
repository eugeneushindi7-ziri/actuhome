import crypto from "crypto";
import { Pool, PoolClient } from "pg";
import { ActuHomeDatabase, createInitialSeedData } from "@/lib/seed-data";
import {
  AdCampaign,
  Agency,
  AgencyReview,
  AnalyticsEvent,
  Property,
  PropertyReport,
  PropertyStatus,
  Story,
  UserProfile,
  UserSessionInfo,
  VerificationRequest,
} from "@/types/actuhome";
import type { NewPropertyInput } from "@/lib/property-validation";
import { generatePropertyRefCode } from "@/lib/ref-code";
import { deleteAllUserBlobs, deleteOwnedBlobs } from "@/lib/blob-storage";
import {
  OnboardingDraft,
  OnboardingRole,
  SavedOnboardingDraft,
} from "@/types/onboarding";
import { assertSafeDatabaseTarget, isDemoDataEnabled } from "@/lib/runtime-policy";
import { getOwnerAdminEmail, isOwnerAdminEmail } from "@/lib/owner-admin";

const globalForPg = globalThis as unknown as {
  __actuhomePgPool?: Pool;
  __actuhomePgInitPromise?: Promise<void>;
};

export function getPool(): Pool {
  if (globalForPg.__actuhomePgPool) {
    return globalForPg.__actuhomePgPool;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "Variable DATABASE_URL manquante. Configurez PostgreSQL dans .env.local (ex. postgresql://postgres:motdepasse@127.0.0.1:5432/actuhome)."
    );
  }

  assertSafeDatabaseTarget();

  const useSsl =
    process.env.PGSSL === "true" ||
    connectionString.includes("supabase.co") ||
    connectionString.includes("sslmode=require");

  const pool = new Pool({
    connectionString,
    // PG_POOL_MAX=1 pour la base locale embarquée (une seule session).
    max: Math.max(1, Number(process.env.PG_POOL_MAX) || 15),
    idleTimeoutMillis: 30000,
    ssl: useSsl ? { rejectUnauthorized: true } : undefined,
  });

  globalForPg.__actuhomePgPool = pool;
  return pool;
}

// À incrémenter si une migration en code (hors SCHEMA_SQL) change.
const SCHEMA_MIGRATION_REVISION = "1";

export const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    avatar_url TEXT NOT NULL,
    phone_whatsapp TEXT NOT NULL DEFAULT '',
    whatsapp_verified BOOLEAN NOT NULL DEFAULT FALSE,
    auth_provider TEXT NOT NULL DEFAULT 'email',
    google_sub TEXT,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'client',
    city TEXT NOT NULL DEFAULT 'Kinshasa',
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    onboarding_completed BOOLEAN NOT NULL DEFAULT TRUE,
    onboarding_data JSONB NOT NULL DEFAULT '{}'::jsonb
  );
  ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_data JSONB NOT NULL DEFAULT '{}'::jsonb;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS cover_url TEXT NOT NULL DEFAULT '';
  ALTER TABLE users ALTER COLUMN city SET DEFAULT 'Kinshasa';
  UPDATE users SET onboarding_completed = TRUE
  WHERE onboarding_completed IS NULL;
  ALTER TABLE users ALTER COLUMN onboarding_completed SET DEFAULT TRUE;
  ALTER TABLE users ALTER COLUMN onboarding_completed SET NOT NULL;

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT UNIQUE NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    auth_provider TEXT NOT NULL DEFAULT 'email',
    user_agent TEXT NOT NULL DEFAULT '',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_user_id_key;
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);

  CREATE TABLE IF NOT EXISTS onboarding_documents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    content BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_onboarding_documents_user
    ON onboarding_documents(user_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_onboarding_documents_user_unique
    ON onboarding_documents(user_id);

  CREATE TABLE IF NOT EXISTS auth_codes (
    id TEXT PRIMARY KEY,
    subject TEXT NOT NULL,
    purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_auth_codes_subject
    ON auth_codes(subject, purpose, created_at DESC);

  CREATE TABLE IF NOT EXISTS agencies (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    account_type TEXT NOT NULL DEFAULT 'agency',
    logo_url TEXT NOT NULL,
    cover_url TEXT NOT NULL,
    bio TEXT NOT NULL,
    city TEXT NOT NULL,
    neighborhood TEXT NOT NULL,
    whatsapp_number TEXT NOT NULL,
    specialties JSONB NOT NULL DEFAULT '[]'::jsonb,
    service_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
    property_types JSONB NOT NULL DEFAULT '[]'::jsonb,
    availability_days JSONB NOT NULL DEFAULT '[]'::jsonb,
    availability_from TEXT NOT NULL DEFAULT '08:00',
    availability_to TEXT NOT NULL DEFAULT '18:00',
    physical_address TEXT NOT NULL DEFAULT '',
    registration_number TEXT NOT NULL DEFAULT '',
    badge_document_id TEXT NOT NULL DEFAULT '',
    badge_deferred BOOLEAN NOT NULL DEFAULT FALSE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verification_status TEXT NOT NULL DEFAULT 'none',
    reactivity_score DOUBLE PRECISION NOT NULL DEFAULT 0,
    response_time_label TEXT NOT NULL DEFAULT '< 15 min',
    is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS specialties JSONB NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS service_areas JSONB NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS property_types JSONB NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS availability_days JSONB NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS availability_from TEXT NOT NULL DEFAULT '08:00';
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS availability_to TEXT NOT NULL DEFAULT '18:00';
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS physical_address TEXT NOT NULL DEFAULT '';
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS registration_number TEXT NOT NULL DEFAULT '';
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS badge_document_id TEXT NOT NULL DEFAULT '';
  ALTER TABLE agencies ADD COLUMN IF NOT EXISTS badge_deferred BOOLEAN NOT NULL DEFAULT FALSE;
  ALTER TABLE agencies ALTER COLUMN reactivity_score SET DEFAULT 0;
  UPDATE users SET onboarding_completed = TRUE
  WHERE onboarding_completed = FALSE
    AND EXISTS (SELECT 1 FROM agencies WHERE agencies.owner_id = users.id);

  CREATE TABLE IF NOT EXISTS properties (
    id TEXT PRIMARY KEY,
    ref_code TEXT UNIQUE NOT NULL,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    transaction_type TEXT NOT NULL,
    property_type TEXT NOT NULL,
    price BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    price_period TEXT NOT NULL DEFAULT 'total',
    surface_m2 INTEGER NOT NULL,
    rooms INTEGER NOT NULL DEFAULT 1,
    bedrooms INTEGER NOT NULL DEFAULT 0,
    bathrooms INTEGER NOT NULL DEFAULT 1,
    city TEXT NOT NULL,
    neighborhood TEXT NOT NULL,
    address_hint TEXT,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    images_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    video_url TEXT,
    reel_caption TEXT,
    features_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'active',
    is_sponsored BOOLEAN NOT NULL DEFAULT FALSE,
    views_count INTEGER NOT NULL DEFAULT 0,
    whatsapp_clicks_count INTEGER NOT NULL DEFAULT 0,
    favorites_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE properties ADD COLUMN IF NOT EXISTS images_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE properties ADD COLUMN IF NOT EXISTS features_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  DO $$
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'properties'
        AND column_name = 'images'
    ) THEN
      EXECUTE 'UPDATE properties SET images_json = to_jsonb(images)
        WHERE images_json = ''[]''::jsonb AND cardinality(images) > 0';
    END IF;
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'properties'
        AND column_name = 'features'
    ) THEN
      EXECUTE 'UPDATE properties SET features_json = to_jsonb(features)
        WHERE features_json = ''[]''::jsonb AND cardinality(features) > 0';
    END IF;
  END $$;
  ALTER TABLE properties ALTER COLUMN currency SET DEFAULT 'USD';
  CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city);
  CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(status);

  CREATE TABLE IF NOT EXISTS stories (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
    media_url TEXT NOT NULL,
    media_type TEXT NOT NULL DEFAULT 'image',
    caption TEXT NOT NULL,
    tag TEXT NOT NULL DEFAULT 'Visite rapide',
    views_count INTEGER NOT NULL DEFAULT 0,
    whatsapp_clicks_count INTEGER NOT NULL DEFAULT 0,
    is_sponsored BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS ad_campaigns (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL,
    property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
    story_id TEXT REFERENCES stories(id) ON DELETE CASCADE,
    objective TEXT NOT NULL,
    target_city TEXT NOT NULL,
    target_property_type TEXT DEFAULT 'all',
    budget_tier TEXT NOT NULL DEFAULT 'Tous budgets',
    duration_days INTEGER NOT NULL,
    budget_amount BIGINT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_operator TEXT,
    payment_status TEXT NOT NULL DEFAULT 'pending',
    status TEXT NOT NULL DEFAULT 'active',
    impressions INTEGER NOT NULL DEFAULT 0,
    detail_clicks INTEGER NOT NULL DEFAULT 0,
    whatsapp_clicks INTEGER NOT NULL DEFAULT 0,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE ad_campaigns ADD COLUMN IF NOT EXISTS payment_operator TEXT;
  ALTER TABLE ad_campaigns ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending';
  ALTER TABLE ad_campaigns ALTER COLUMN payment_status SET DEFAULT 'pending';

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
    offer_code TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'pending',
    reference TEXT NOT NULL UNIQUE,
    idempotency_key TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    provider_request_hash TEXT,
    payment_provider TEXT,
    provider_transaction_id TEXT,
    checkout_url TEXT,
    receipt JSONB,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, idempotency_key)
  );
  ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS provider_request_hash TEXT;
  CREATE INDEX IF NOT EXISTS idx_payments_user_created
    ON payments(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_payments_status_created
    ON payments(status, created_at);

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    payment_id TEXT NOT NULL UNIQUE REFERENCES payments(id),
    plan TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_subscriptions_expiry
    ON subscriptions(status, ends_at);

  CREATE TABLE IF NOT EXISTS promotions (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    payment_id TEXT UNIQUE REFERENCES payments(id),
    subscription_id TEXT REFERENCES subscriptions(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'active',
    duration_days INTEGER NOT NULL,
    ranking_weight NUMERIC(3, 1) NOT NULL DEFAULT 1.0,
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK ((payment_id IS NULL) <> (subscription_id IS NULL))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_promotions_one_premium_boost
    ON promotions(subscription_id) WHERE status = 'active' AND subscription_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_promotions_active_property
    ON promotions(property_id, ends_at) WHERE status = 'active';

  CREATE TABLE IF NOT EXISTS webhook_events (
    id TEXT PRIMARY KEY,
    payment_reference TEXT NOT NULL,
    event_type TEXT NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_webhook_events_reference
    ON webhook_events(payment_reference, received_at DESC);

  CREATE TABLE IF NOT EXISTS favorites (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, property_id)
  );

  CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    content_type TEXT NOT NULL,
    content BYTEA NOT NULL,
    byte_size INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY,
    failed_count INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS verification_requests (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    id_document_name TEXT NOT NULL,
    registry_document_name TEXT,
    address_proof_name TEXT NOT NULL,
    registration_number TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review',
    subject_type TEXT NOT NULL DEFAULT 'agency',
    legal_name TEXT,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
  );
  ALTER TABLE verification_requests ADD COLUMN IF NOT EXISTS id_document_name TEXT;
  ALTER TABLE verification_requests ADD COLUMN IF NOT EXISTS registry_document_name TEXT;
  ALTER TABLE verification_requests ADD COLUMN IF NOT EXISTS address_proof_name TEXT;
  ALTER TABLE verification_requests
    ADD COLUMN IF NOT EXISTS subject_type TEXT NOT NULL DEFAULT 'agency';
  ALTER TABLE verification_requests
    ADD COLUMN IF NOT EXISTS legal_name TEXT;
  ALTER TABLE verification_requests
    ALTER COLUMN status SET DEFAULT 'pending_review';
  UPDATE verification_requests SET status = 'pending_review' WHERE status = 'pending';
  DO $$
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'verification_requests'
        AND column_name = 'id_document_url'
    ) THEN
      EXECUTE 'UPDATE verification_requests SET id_document_name = id_document_url
        WHERE COALESCE(id_document_name, '''') = ''''';
      EXECUTE 'ALTER TABLE verification_requests ALTER COLUMN id_document_url DROP NOT NULL';
    END IF;
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'verification_requests'
        AND column_name = 'address_proof_url'
    ) THEN
      EXECUTE 'UPDATE verification_requests SET address_proof_name = address_proof_url
        WHERE COALESCE(address_proof_name, '''') = ''''';
      EXECUTE 'ALTER TABLE verification_requests ALTER COLUMN address_proof_url DROP NOT NULL';
    END IF;
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'verification_requests'
        AND column_name = 'registry_document_url'
    ) THEN
      EXECUTE 'UPDATE verification_requests SET registry_document_name = registry_document_url
        WHERE registry_document_name IS NULL';
    END IF;
  END $$;
  UPDATE verification_requests SET id_document_name = '' WHERE id_document_name IS NULL;
  UPDATE verification_requests SET address_proof_name = '' WHERE address_proof_name IS NULL;
  ALTER TABLE verification_requests ALTER COLUMN id_document_name SET NOT NULL;
  ALTER TABLE verification_requests ALTER COLUMN address_proof_name SET NOT NULL;
  CREATE TABLE IF NOT EXISTS verification_documents (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id TEXT REFERENCES verification_requests(id) ON DELETE CASCADE,
    document_type TEXT NOT NULL,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    content BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_verification_documents_request
    ON verification_documents(request_id);
  CREATE INDEX IF NOT EXISTS idx_verification_documents_owner
    ON verification_documents(owner_user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    reporter_name TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE reports ADD COLUMN IF NOT EXISTS reporter_name TEXT NOT NULL DEFAULT '';

  CREATE TABLE IF NOT EXISTS agency_reviews (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    reviewer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT NOT NULL,
    verified_whatsapp_contact BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE agency_reviews ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
  ALTER TABLE agency_reviews
    ADD COLUMN IF NOT EXISTS reviewer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
  ALTER TABLE agency_reviews
    ALTER COLUMN verified_whatsapp_contact SET DEFAULT FALSE;
  UPDATE agency_reviews
    SET verified_whatsapp_contact = FALSE
    WHERE reviewer_user_id IS NULL AND verified_whatsapp_contact = TRUE;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_agency_reviews_reviewer
    ON agency_reviews(agency_id, reviewer_user_id)
    WHERE reviewer_user_id IS NOT NULL;
  UPDATE agencies a
    SET reactivity_score = COALESCE(
      (SELECT AVG(r.rating)::float FROM agency_reviews r WHERE r.agency_id = a.id),
      0
    );

  CREATE TABLE IF NOT EXISTS analytics_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    property_id TEXT,
    story_id TEXT,
    campaign_id TEXT,
    agency_id TEXT,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    source TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE analytics_events
    ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE SET NULL;

  -- Administration : suspension temporaire, préférences e-mail.
  ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_until TIMESTAMPTZ;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS suspension_reason TEXT NOT NULL DEFAULT '';
  ALTER TABLE users ADD COLUMN IF NOT EXISTS marketing_opt_out BOOLEAN NOT NULL DEFAULT FALSE;
  CREATE INDEX IF NOT EXISTS idx_users_suspended ON users(suspended_until) WHERE suspended_until IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_users_created ON users(created_at DESC);

  -- Réglages du site modifiables depuis l'espace administrateur.
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_by TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- Journal de toutes les actions de l'administrateur.
  CREATE TABLE IF NOT EXISTS admin_audit_log (
    id TEXT PRIMARY KEY,
    admin_id TEXT,
    action TEXT NOT NULL,
    target_user_id TEXT,
    target_label TEXT NOT NULL DEFAULT '',
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log(created_at DESC);

  -- Campagnes e-mail marketing.
  CREATE TABLE IF NOT EXISTS marketing_campaigns (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subject TEXT NOT NULL,
    preheader TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'news',
    headline TEXT NOT NULL,
    body TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    cta_label TEXT NOT NULL DEFAULT '',
    cta_url TEXT NOT NULL DEFAULT '',
    promo_code TEXT NOT NULL DEFAULT '',
    promo_detail TEXT NOT NULL DEFAULT '',
    audience TEXT NOT NULL DEFAULT 'all',
    status TEXT NOT NULL DEFAULT 'draft',
    total_recipients INTEGER NOT NULL DEFAULT 0,
    sent_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_created ON marketing_campaigns(created_at DESC);

  CREATE TABLE IF NOT EXISTS marketing_recipients (
    campaign_id TEXT NOT NULL REFERENCES marketing_campaigns(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    error TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    claimed_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    PRIMARY KEY (campaign_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_marketing_recipients_pending
    ON marketing_recipients(campaign_id, status);
`;

function getDemoSeedId(id: string): string {
  const hex = crypto
    .createHash("sha256")
    .update(`actuhome-demo:${id}`)
    .digest("hex")
    .slice(0, 32)
    .split("");
  hex[12] = "5";
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

async function seedDatabase(client: PoolClient, seed: ActuHomeDatabase) {
  await client.query("BEGIN");
  try {
    const seedIds = new Map<string, string>();
    const mappedId = (id: string) => {
      const existing = seedIds.get(id);
      if (existing) return existing;
      const value = getDemoSeedId(id);
      seedIds.set(id, value);
      return value;
    };
    const demoSeed: ActuHomeDatabase = {
      users: seed.users.map((user) => ({ ...user, id: mappedId(user.id) })),
      agencies: seed.agencies.map((agency) => ({
        ...agency,
        id: mappedId(agency.id),
        ownerId: mappedId(agency.ownerId),
      })),
      properties: seed.properties.map((property) => ({
        ...property,
        id: mappedId(property.id),
        agencyId: mappedId(property.agencyId),
      })),
      stories: seed.stories.map((story) => ({
        ...story,
        id: mappedId(story.id),
        agencyId: mappedId(story.agencyId),
        propertyId: story.propertyId ? mappedId(story.propertyId) : undefined,
      })),
      adCampaigns: seed.adCampaigns.map((campaign) => ({
        ...campaign,
        id: mappedId(campaign.id),
        agencyId: mappedId(campaign.agencyId),
        propertyId: campaign.propertyId
          ? mappedId(campaign.propertyId)
          : undefined,
        storyId: campaign.storyId ? mappedId(campaign.storyId) : undefined,
      })),
      verificationRequests: seed.verificationRequests.map((request) => ({
        ...request,
        id: mappedId(request.id),
        agencyId: mappedId(request.agencyId),
      })),
      reports: seed.reports.map((report) => ({
        ...report,
        id: mappedId(report.id),
        propertyId: mappedId(report.propertyId),
        agencyId: mappedId(report.agencyId),
      })),
      reviews: seed.reviews.map((review) => ({
        ...review,
        id: mappedId(review.id),
        agencyId: mappedId(review.agencyId),
      })),
      favorites: seed.favorites.map(mappedId),
    };
    for (const u of demoSeed.users) {
      await client.query(
        `INSERT INTO users (id, email, full_name, avatar_url, phone_whatsapp, whatsapp_verified, auth_provider, email_verified, password_hash, role, city, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO NOTHING`,
        [
          u.id,
          u.email.toLowerCase(),
          u.fullName,
          u.avatarUrl,
          u.phoneWhatsapp,
          u.whatsappVerified,
          u.authProvider ?? "email",
          u.emailVerified ?? false,
          u.passwordHash ?? null,
          u.role,
          u.city,
          u.createdAt,
        ]
      );
    }

    for (const a of demoSeed.agencies) {
      await client.query(
        `INSERT INTO agencies (id, owner_id, name, slug, account_type, logo_url, cover_url, bio, city, neighborhood, whatsapp_number, is_verified, verification_status, reactivity_score, response_time_label, is_suspended, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         ON CONFLICT (id) DO NOTHING`,
        [
          a.id,
          a.ownerId,
          a.name,
          a.slug,
          a.accountType,
          a.logoUrl,
          a.coverUrl,
          a.bio,
          a.city,
          a.neighborhood,
          a.whatsappNumber,
          a.isVerified,
          a.verificationStatus,
          a.reactivityScore,
          a.responseTimeLabel,
          a.isSuspended,
          a.createdAt,
        ]
      );
    }

    for (const p of demoSeed.properties) {
      await client.query(
        `INSERT INTO properties (id, ref_code, agency_id, title, description, transaction_type, property_type, price, currency, price_period, surface_m2, rooms, bedrooms, bathrooms, city, neighborhood, address_hint, latitude, longitude, images_json, video_url, reel_caption, features_json, status, is_sponsored, views_count, whatsapp_clicks_count, favorites_count, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb, $21, $22, $23::jsonb, $24, $25, $26, $27, $28, $29)
         ON CONFLICT (id) DO NOTHING`,
        [
          p.id,
          p.refCode,
          p.agencyId,
          p.title,
          p.description,
          p.transactionType,
          p.propertyType,
          p.price,
          p.currency,
          p.pricePeriod,
          p.surfaceM2,
          p.rooms,
          p.bedrooms,
          p.bathrooms,
          p.city,
          p.neighborhood,
          p.addressHint ?? null,
          p.latitude,
          p.longitude,
          JSON.stringify(p.images),
          p.videoUrl ?? null,
          p.reelCaption ?? null,
          JSON.stringify(p.features),
          p.status,
          p.isSponsored,
          p.viewsCount,
          p.whatsappClicksCount,
          p.favoritesCount,
          p.createdAt,
        ]
      );
    }

    for (const s of demoSeed.stories) {
      await client.query(
        `INSERT INTO stories (id, agency_id, property_id, media_url, media_type, caption, tag, views_count, whatsapp_clicks_count, is_sponsored, expires_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO NOTHING`,
        [
          s.id,
          s.agencyId,
          s.propertyId ?? null,
          s.mediaUrl,
          s.mediaType,
          s.caption,
          s.tag,
          s.viewsCount,
          s.whatsappClicksCount,
          s.isSponsored,
          s.expiresAt,
          s.createdAt,
        ]
      );
    }

    for (const c of demoSeed.adCampaigns) {
      await client.query(
        `INSERT INTO ad_campaigns (id, agency_id, target_type, property_id, story_id, objective, target_city, target_property_type, budget_tier, duration_days, budget_amount, payment_method, payment_operator, status, impressions, detail_clicks, whatsapp_clicks, starts_at, ends_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
         ON CONFLICT (id) DO NOTHING`,
        [
          c.id,
          c.agencyId,
          c.targetType,
          c.propertyId ?? null,
          c.storyId ?? null,
          c.objective,
          c.targetCity,
          c.targetPropertyType ?? "all",
          c.budgetTier,
          c.durationDays,
          c.budgetAmount,
          c.paymentMethod,
          c.paymentOperator ?? null,
          c.status,
          c.impressions,
          c.detailClicks,
          c.whatsappClicks,
          c.startsAt,
          c.endsAt,
          c.createdAt,
        ]
      );
    }

    for (const v of demoSeed.verificationRequests) {
      await client.query(
        `INSERT INTO verification_requests (id, agency_id, id_document_name, registry_document_name, address_proof_name, registration_number, notes, status, rejection_reason, created_at, reviewed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (id) DO NOTHING`,
        [
          v.id,
          v.agencyId,
          v.idDocumentName,
          v.registryDocumentName ?? null,
          v.addressProofName,
          v.registrationNumber ?? null,
          v.notes ?? null,
          v.status,
          v.rejectionReason ?? null,
          v.createdAt,
          v.reviewedAt ?? null,
        ]
      );
    }

    for (const r of demoSeed.reports) {
      await client.query(
        `INSERT INTO reports (id, property_id, agency_id, reporter_name, reason, details, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO NOTHING`,
        [
          r.id,
          r.propertyId,
          r.agencyId,
          r.reporterName,
          r.reason,
          r.details,
          r.status,
          r.createdAt,
        ]
      );
    }

    for (const rv of demoSeed.reviews) {
      await client.query(
        `INSERT INTO agency_reviews (id, agency_id, author_name, rating, comment, verified_whatsapp_contact, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          rv.id,
          rv.agencyId,
          rv.authorName,
          rv.rating,
          rv.comment,
          rv.verifiedWhatsappContact,
          rv.createdAt,
        ]
      );
    }

    for (const propId of demoSeed.favorites) {
      await client.query(
        `INSERT INTO favorites (user_id, property_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [mappedId("usr-client-1"), propId]
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

const LEGACY_UUID_TABLES = [
  "users",
  "sessions",
  "agencies",
  "properties",
  "stories",
  "ad_campaigns",
  "favorites",
  "verification_requests",
  "reports",
  "agency_reviews",
  "analytics_events",
];

function quotePgIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function updateLegacyPolicyExpression(expression: string | null): string | null {
  return expression
    ?.replace(/auth\.uid\(\)\s*=\s*user_id/gi, "auth.uid()::text = user_id")
    .replace(/user_id\s*=\s*auth\.uid\(\)/gi, "user_id = auth.uid()::text") ?? null;
}

async function migrateLegacyUuidIdentifiers(client: PoolClient): Promise<void> {
  await client.query("BEGIN");
  try {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('actuhome_uuid_to_text_migration'))"
    );
    const uuidColumns = await client.query<{
      table_name: string;
      column_name: string;
      column_default: string | null;
    }>(
      `SELECT table_name, column_name, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])
         AND udt_name = 'uuid'
       ORDER BY table_name, ordinal_position`,
      [LEGACY_UUID_TABLES]
    );
    if (uuidColumns.rows.length === 0) {
      await client.query("COMMIT");
      return;
    }

    const foreignKeys = await client.query<{
      table_schema: string;
      table_name: string;
      constraint_name: string;
      definition: string;
    }>(
      `SELECT source_ns.nspname AS table_schema,
              source.relname AS table_name,
              constraint_row.conname AS constraint_name,
              pg_get_constraintdef(constraint_row.oid) AS definition
       FROM pg_constraint AS constraint_row
       JOIN pg_class AS source ON source.oid = constraint_row.conrelid
       JOIN pg_namespace AS source_ns ON source_ns.oid = source.relnamespace
       JOIN pg_class AS target ON target.oid = constraint_row.confrelid
       JOIN pg_namespace AS target_ns ON target_ns.oid = target.relnamespace
       WHERE constraint_row.contype = 'f'
         AND (
           (source_ns.nspname = 'public' AND source.relname = ANY($1::text[]))
           OR (target_ns.nspname = 'public' AND target.relname = ANY($1::text[]))
         )
       ORDER BY source_ns.nspname, source.relname, constraint_row.conname`,
      [LEGACY_UUID_TABLES]
    );
    const policies = await client.query<{
      table_name: string;
      policy_name: string;
      permissive: string;
      role_clause: string;
      command: string;
      using_expression: string | null;
      check_expression: string | null;
    }>(
      `SELECT tablename AS table_name,
              policyname AS policy_name,
              permissive,
              (
                SELECT string_agg(
                  CASE
                    WHEN lower(role_item.role_name::text) = 'public' THEN 'PUBLIC'
                    ELSE quote_ident(role_item.role_name::text)
                  END,
                  ', '
                )
                FROM unnest(roles) AS role_item(role_name)
              ) AS role_clause,
              cmd AS command,
              qual AS using_expression,
              with_check AS check_expression
       FROM pg_policies
       WHERE schemaname = 'public'
         AND tablename = ANY($1::text[])
       ORDER BY tablename, policyname`,
      [LEGACY_UUID_TABLES]
    );

    for (const foreignKey of foreignKeys.rows) {
      await client.query(
        `ALTER TABLE ${quotePgIdentifier(foreignKey.table_schema)}.${quotePgIdentifier(foreignKey.table_name)}
         DROP CONSTRAINT ${quotePgIdentifier(foreignKey.constraint_name)}`
      );
    }
    for (const policy of policies.rows) {
      await client.query(
        `DROP POLICY ${quotePgIdentifier(policy.policy_name)}
         ON ${quotePgIdentifier("public")}.${quotePgIdentifier(policy.table_name)}`
      );
    }

    for (const column of uuidColumns.rows) {
      const table = `${quotePgIdentifier("public")}.${quotePgIdentifier(column.table_name)}`;
      const field = quotePgIdentifier(column.column_name);
      if (column.column_default) {
        await client.query(
          `ALTER TABLE ${table} ALTER COLUMN ${field} DROP DEFAULT`
        );
      }
      await client.query(
        `ALTER TABLE ${table} ALTER COLUMN ${field} TYPE TEXT USING ${field}::text`
      );
      if (column.column_default) {
        await client.query(
          `ALTER TABLE ${table} ALTER COLUMN ${field} SET DEFAULT (${column.column_default})::text`
        );
      }
    }

    for (const foreignKey of foreignKeys.rows) {
      await client.query(
        `ALTER TABLE ${quotePgIdentifier(foreignKey.table_schema)}.${quotePgIdentifier(foreignKey.table_name)}
         ADD CONSTRAINT ${quotePgIdentifier(foreignKey.constraint_name)} ${foreignKey.definition}`
      );
    }

    for (const policy of policies.rows) {
      let statement = `CREATE POLICY ${quotePgIdentifier(policy.policy_name)}
        ON ${quotePgIdentifier("public")}.${quotePgIdentifier(policy.table_name)}
        AS ${policy.permissive} FOR ${policy.command} TO ${policy.role_clause}`;
      const usingExpression = updateLegacyPolicyExpression(
        policy.using_expression
      );
      const checkExpression = updateLegacyPolicyExpression(
        policy.check_expression
      );
      if (usingExpression) statement += ` USING (${usingExpression})`;
      if (checkExpression) statement += ` WITH CHECK (${checkExpression})`;
      await client.query(statement);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

// --- MÉDIAS --------------------------------------------------------------
// Les images envoyées en data URL (base64) sont stockées dans media_assets et
// remplacées par une URL courte /api/media/<id>. Elles ne transitent plus dans
// les listes d'annonces (limite de 4,5 Mo des réponses Vercel).

const DATA_URL_PATTERN = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
export const MEDIA_URL_PATTERN =
  /^\/api\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function externalizeMedia(
  db: Pool | PoolClient,
  value: string,
  ownerUserId: string | null
): Promise<string> {
  const match = DATA_URL_PATTERN.exec(value);
  if (!match) return value;
  const content = Buffer.from(match[2], "base64");
  const id = crypto.randomUUID();
  await db.query(
    `INSERT INTO media_assets (id, owner_user_id, content_type, content, byte_size)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, ownerUserId, match[1], content, content.length]
  );
  return `/api/media/${id}`;
}

async function deleteMediaUrls(
  db: Pool | PoolClient,
  urls: string[],
  ownerUserId: string | null
): Promise<void> {
  if (!ownerUserId) return;
  const ids = urls
    .filter((url) => MEDIA_URL_PATTERN.test(url))
    .map((url) => url.slice("/api/media/".length));
  if (ids.length) {
    await db.query(
      "DELETE FROM media_assets WHERE id = ANY($1::text[]) AND owner_user_id = $2",
      [ids, ownerUserId]
    );
  }
  await deleteOwnedBlobs(urls, ownerUserId);
}

async function externalizeLegacyMedia(client: PoolClient): Promise<void> {
  const properties = await client.query<Row>(
    `SELECT p.id, p.images_json, a.owner_id FROM properties p
     JOIN agencies a ON a.id = p.agency_id
     WHERE p.images_json::text LIKE '%data:image%'`
  );
  for (const row of properties.rows) {
    const images = Array.isArray(row.images_json) ? (row.images_json as unknown[]) : [];
    const converted: string[] = [];
    for (const image of images) {
      if (typeof image === "string") {
        converted.push(await externalizeMedia(client, image, String(row.owner_id)));
      }
    }
    await client.query("UPDATE properties SET images_json = $2::jsonb WHERE id = $1", [
      row.id,
      JSON.stringify(converted),
    ]);
  }
  const stories = await client.query<Row>(
    `SELECT s.id, s.media_url, a.owner_id FROM stories s
     JOIN agencies a ON a.id = s.agency_id WHERE s.media_url LIKE 'data:%'`
  );
  for (const row of stories.rows) {
    const url = await externalizeMedia(client, String(row.media_url), String(row.owner_id));
    await client.query("UPDATE stories SET media_url = $2 WHERE id = $1", [row.id, url]);
  }
  const agencies = await client.query<Row>(
    "SELECT id, owner_id, logo_url FROM agencies WHERE logo_url LIKE 'data:%'"
  );
  for (const row of agencies.rows) {
    const url = await externalizeMedia(client, String(row.logo_url), String(row.owner_id));
    await client.query("UPDATE agencies SET logo_url = $2 WHERE id = $1", [row.id, url]);
  }
  const users = await client.query<Row>(
    "SELECT id, avatar_url FROM users WHERE avatar_url LIKE 'data:%'"
  );
  for (const row of users.rows) {
    const url = await externalizeMedia(client, String(row.avatar_url), String(row.id));
    await client.query("UPDATE users SET avatar_url = $2 WHERE id = $1", [row.id, url]);
  }
}

export async function ensurePgReady(): Promise<Pool> {
  const pool = getPool();
  if (!globalForPg.__actuhomePgInitPromise) {
    globalForPg.__actuhomePgInitPromise = (async () => {
      const client = await pool.connect();
      try {
        // Démarrage rapide : les migrations ne sont rejouées que si le schéma a changé.
        const schemaHash = crypto
          .createHash("sha256")
          .update(SCHEMA_SQL + SCHEMA_MIGRATION_REVISION)
          .digest("hex");
        let applied = "";
        try {
          const meta = await client.query<{ value: string }>(
            "SELECT value FROM app_meta WHERE key = 'schema_hash' LIMIT 1"
          );
          applied = meta.rows[0]?.value ?? "";
        } catch {
          applied = "";
        }
        if (applied !== schemaHash) {
          await migrateLegacyUuidIdentifiers(client);
          await client.query(SCHEMA_SQL);
          await externalizeLegacyMedia(client);
          await client.query(
            `CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`
          );
          await client.query(
            `INSERT INTO app_meta (key, value) VALUES ('schema_hash', $1)
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
            [schemaHash]
          );
        }
        // Un seul administrateur : le compte propriétaire. Tout autre rôle « admin »
        // (ancien compte, modification manuelle) est rétrogradé à chaque démarrage.
        const ownerEmail = getOwnerAdminEmail();
        await client.query(
          `UPDATE users SET role = 'admin', suspended_until = NULL
           WHERE lower(email) = $1 AND (role <> 'admin' OR suspended_until IS NOT NULL)`,
          [ownerEmail]
        );
        await client.query(
          `UPDATE users u SET role = CASE
             WHEN EXISTS (SELECT 1 FROM agencies a WHERE a.owner_id = u.id) THEN 'agency'
             ELSE 'client' END
           WHERE u.role = 'admin' AND lower(u.email) <> $1`,
          [ownerEmail]
        );
        await ensureOwnerPermanentBadge(client, ownerEmail);
        if (isDemoDataEnabled()) {
          const res = await client.query<{ cnt: string }>(
            "SELECT COUNT(*)::text AS cnt FROM users"
          );
          if (Number(res.rows[0]?.cnt ?? 0) === 0) {
            await seedDatabase(client, createInitialSeedData());
          }
        }
      } finally {
        client.release();
      }
    })();
  }
  try {
    await globalForPg.__actuhomePgInitPromise;
  } catch (error) {
    // Échec ponctuel (réveil de la base, réseau) : la prochaine requête réessaiera.
    globalForPg.__actuhomePgInitPromise = undefined;
    throw error;
  }
  return pool;
}

/** Date de fin du Badge Bleu permanent du compte propriétaire. */
export const OWNER_BADGE_ENDS_AT = "2099-12-31T23:59:59.000Z";

/**
 * Le compte propriétaire (administrateur) porte toujours le Badge Bleu, sans
 * paiement ni expiration. Idempotent : ne crée rien si le badge permanent existe.
 */
export async function ensureOwnerPermanentBadge(client: Pick<PoolClient, "query">, ownerEmail: string): Promise<void> {
  const agencies = await client.query<{ user_id: string; agency_id: string; has_badge: boolean }>(
    `SELECT u.id AS user_id, a.id AS agency_id,
            EXISTS (
              SELECT 1 FROM subscriptions s
              WHERE s.agency_id = a.id AND s.status = 'active' AND s.plan IN ('badge', 'premium')
                AND s.starts_at <= NOW() AND s.ends_at >= $2::timestamptz
            ) AS has_badge
     FROM users u JOIN agencies a ON a.owner_id = u.id
     WHERE lower(u.email) = $1`,
    [ownerEmail, OWNER_BADGE_ENDS_AT]
  );
  for (const row of agencies.rows) {
    try {
      await client.query("BEGIN");
      if (!row.has_badge) {
        const paymentId = crypto.randomUUID();
        const reference = `ADM-OWNER-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
        await client.query(
          `INSERT INTO payments (id, user_id, agency_id, property_id, offer_code, amount_cents, currency, status,
                                 reference, idempotency_key, payment_method, payment_provider, receipt, paid_at)
           VALUES ($1, $2, $3, NULL, 'badge_blue', 0, 'USD', 'paid', $4, $5, 'admin_grant', 'actuhome',
                   jsonb_build_object('grantedBy', 'system', 'reason', 'owner_admin', 'grantedAt', NOW()), NOW())`,
          [paymentId, row.user_id, row.agency_id, reference, `owner-badge-${paymentId}`]
        );
        await client.query(
          `INSERT INTO subscriptions (id, user_id, agency_id, payment_id, plan, status, starts_at, ends_at)
           VALUES ($1, $2, $3, $4, 'badge', 'active', NOW(), $5)`,
          [crypto.randomUUID(), row.user_id, row.agency_id, paymentId, OWNER_BADGE_ENDS_AT]
        );
      }
      await client.query(
        `UPDATE agencies SET verification_status = 'approved', is_verified = TRUE
         WHERE id = $1 AND (verification_status <> 'approved' OR is_verified = FALSE OR is_suspended = TRUE)`,
        [row.agency_id]
      );
      await client.query("UPDATE agencies SET is_suspended = FALSE WHERE id = $1 AND is_suspended = TRUE", [row.agency_id]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      console.error("Badge permanent du propriétaire non appliqué.", error instanceof Error ? error.message : error);
    }
  }
}

type Row = Record<string, unknown>;

function toIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function mapUserRow(r: Row): UserProfile {
  const fullName = String(r.full_name || "Utilisateur ActuHome");
  return {
    id: String(r.id),
    email: String(r.email),
    fullName,
    avatarUrl:
      typeof r.avatar_url === "string" && r.avatar_url
        ? r.avatar_url
        : `https://ui-avatars.com/api/?name=${encodeURIComponent(
            fullName
          )}&background=1E3A5F&color=fff`,
    coverUrl: typeof r.cover_url === "string" ? r.cover_url : "",
    phoneWhatsapp: String(r.phone_whatsapp || ""),
    whatsappVerified: Boolean(r.whatsapp_verified),
    role: (isOwnerAdminEmail(String(r.email))
      ? "admin"
      : r.role === "admin"
      ? "client"
      : r.role) as UserProfile["role"],
    suspendedUntil: r.suspended_until ? toIso(r.suspended_until) : undefined,
    suspensionReason:
      typeof r.suspension_reason === "string" && r.suspension_reason ? r.suspension_reason : undefined,
    marketingOptOut: Boolean(r.marketing_opt_out),
    city: String(r.city || "Kinshasa"),
    authProvider: (r.auth_provider as "email" | "google") || "email",
    googleSub: r.google_sub ? String(r.google_sub) : undefined,
    emailVerified: Boolean(r.email_verified),
    hasPassword: Boolean(r.password_hash),
    lastLoginAt: r.last_login_at ? toIso(r.last_login_at) : undefined,
    passwordHash: r.password_hash ? String(r.password_hash) : undefined,
    onboardingCompleted:
      typeof r.onboarding_completed === "boolean"
        ? r.onboarding_completed
        : true,
    createdAt: toIso(r.created_at),
  };
}

function isSavedOnboardingDraft(value: unknown): value is SavedOnboardingDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.currentStep === "number" &&
    typeof record.savedAt === "number" &&
    Boolean(record.draft) &&
    typeof record.draft === "object"
  );
}

function mapAgencyRow(r: Row): Agency {
  const asStringArray = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    name: String(r.name),
    slug: String(r.slug),
    accountType: r.account_type as Agency["accountType"],
    logoUrl:
      typeof r.logo_url === "string" && r.logo_url && r.logo_url !== "null"
        ? r.logo_url
        : `https://ui-avatars.com/api/?name=${encodeURIComponent(String(r.name || "ActuHome"))}&background=1E3A5F&color=fff&bold=true`,
    coverUrl: String(r.cover_url),
    bio: String(r.bio),
    city: String(r.city),
    neighborhood: String(r.neighborhood),
    whatsappNumber: String(r.whatsapp_number),
    specialties: asStringArray(r.specialties),
    serviceAreas: asStringArray(r.service_areas),
    propertyTypes: asStringArray(r.property_types),
    availabilityDays: asStringArray(r.availability_days),
    availabilityFrom: String(r.availability_from ?? "08:00"),
    availabilityTo: String(r.availability_to ?? "18:00"),
    isVerified:
      Boolean(r.is_verified) &&
      (r.has_active_badge === undefined || Boolean(r.has_active_badge)),
    verificationStatus: r.verification_status as Agency["verificationStatus"],
    reactivityScore: Number(r.reactivity_score),
    responseTimeLabel: String(r.response_time_label),
    isSuspended: Boolean(r.is_suspended),
    createdAt: toIso(r.created_at),
  };
}

function mapPropertyRow(r: Row): Property {
  const rawImages = r.images_json ?? r.images;
  const rawFeatures = r.features_json ?? r.features;
  const images = Array.isArray(rawImages)
    ? (rawImages as string[])
    : (JSON.parse(String(rawImages || "[]")) as string[]);
  const features = Array.isArray(rawFeatures)
    ? (rawFeatures as string[])
    : (JSON.parse(String(rawFeatures || "[]")) as string[]);

  return {
    id: String(r.id),
    refCode: String(r.ref_code),
    agencyId: String(r.agency_id),
    title: String(r.title),
    description: String(r.description),
    transactionType: r.transaction_type as Property["transactionType"],
    propertyType: r.property_type as Property["propertyType"],
    price: Number(r.price),
    currency: String(r.currency),
    pricePeriod: r.price_period as Property["pricePeriod"],
    surfaceM2: Number(r.surface_m2),
    rooms: Number(r.rooms),
    bedrooms: Number(r.bedrooms),
    bathrooms: Number(r.bathrooms),
    city: String(r.city),
    neighborhood: String(r.neighborhood),
    addressHint: r.address_hint ? String(r.address_hint) : undefined,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    images,
    videoUrl: r.video_url ? String(r.video_url) : undefined,
    reelCaption: r.reel_caption ? String(r.reel_caption) : undefined,
    features,
    status: r.status as PropertyStatus,
    isSponsored:
      r.paid_sponsorship === undefined
        ? Boolean(r.is_sponsored)
        : Boolean(r.paid_sponsorship),
    sponsorshipWeight:
      r.sponsorship_weight === undefined
        ? undefined
        : Number(r.sponsorship_weight),
    sponsoredImpressionsToday:
      r.sponsored_impressions_today === undefined
        ? undefined
        : Number(r.sponsored_impressions_today),
    sponsorshipEndsAt: r.sponsorship_ends_at ? toIso(r.sponsorship_ends_at) : undefined,
    viewsCount: Number(r.views_count),
    whatsappClicksCount: Number(r.whatsapp_clicks_count),
    favoritesCount: Number(r.favorites_count),
    createdAt: toIso(r.created_at),
  };
}

function mapStoryRow(r: Row): Story {
  return {
    id: String(r.id),
    agencyId: String(r.agency_id),
    propertyId: r.property_id ? String(r.property_id) : undefined,
    mediaUrl: String(r.media_url),
    mediaType: (r.media_type as "image" | "video") || "image",
    caption: String(r.caption),
    tag: r.tag as Story["tag"],
    viewsCount: Number(r.views_count),
    whatsappClicksCount: Number(r.whatsapp_clicks_count),
    isSponsored:
      r.paid_sponsorship === undefined
        ? Boolean(r.is_sponsored)
        : Boolean(r.paid_sponsorship),
    expiresAt: toIso(r.expires_at),
    createdAt: toIso(r.created_at),
  };
}

function mapCampaignRow(r: Row): AdCampaign {
  const paymentStatus =
    r.payment_status === "paid" || r.payment_status === "failed"
      ? r.payment_status
      : "pending";
  const status = r.status as AdCampaign["status"];
  const isPaid = paymentStatus === "paid";

  return {
    id: String(r.id),
    agencyId: String(r.agency_id),
    targetType: r.target_type as AdCampaign["targetType"],
    propertyId: r.property_id ? String(r.property_id) : undefined,
    storyId: r.story_id ? String(r.story_id) : undefined,
    objective: r.objective as AdCampaign["objective"],
    targetCity: String(r.target_city),
    targetPropertyType:
      (r.target_property_type as AdCampaign["targetPropertyType"]) || "all",
    budgetTier: String(r.budget_tier),
    durationDays: Number(r.duration_days) as 3 | 7 | 14,
    budgetAmount: Number(r.budget_amount),
    paymentMethod: r.payment_method as AdCampaign["paymentMethod"],
    paymentOperator: r.payment_operator ? String(r.payment_operator) : undefined,
    paymentStatus,
    status: !isPaid && status === "active" ? "paused" : status,
    impressions: isPaid ? Number(r.impressions) : 0,
    detailClicks: isPaid ? Number(r.detail_clicks) : 0,
    whatsappClicks: isPaid ? Number(r.whatsapp_clicks) : 0,
    startsAt: toIso(r.starts_at),
    endsAt: toIso(r.ends_at),
    createdAt: toIso(r.created_at),
  };
}

function mapVerificationRow(r: Row): VerificationRequest {
  let documents: VerificationRequest["documents"];
  if (Array.isArray(r.documents)) {
    documents = (r.documents as Row[]).map((document) => ({
      id: String(document.id),
      documentType: document.document_type as "identity" | "registry",
      fileName: String(document.file_name),
      contentType: String(document.content_type),
    }));
  }
  return {
    id: String(r.id),
    agencyId: String(r.agency_id),
    subjectType:
      r.subject_type === "individual" ? "individual" : "agency",
    legalName: r.legal_name ? String(r.legal_name) : undefined,
    idDocumentName: String(r.id_document_name),
    registryDocumentName: r.registry_document_name
      ? String(r.registry_document_name)
      : undefined,
    addressProofName: String(r.address_proof_name),
    registrationNumber: r.registration_number
      ? String(r.registration_number)
      : undefined,
    documents,
    notes: r.notes ? String(r.notes) : undefined,
    status: r.status as VerificationRequest["status"],
    rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    createdAt: toIso(r.created_at),
    reviewedAt: r.reviewed_at ? toIso(r.reviewed_at) : undefined,
  };
}

function mapReportRow(r: Row): PropertyReport {
  return {
    id: String(r.id),
    propertyId: String(r.property_id),
    agencyId: String(r.agency_id),
    reporterName: String(r.reporter_name),
    reason: r.reason as PropertyReport["reason"],
    details: String(r.details || ""),
    status: r.status as PropertyReport["status"],
    createdAt: toIso(r.created_at),
  };
}

function mapReviewRow(r: Row, sessionUserId?: string | null): AgencyReview {
  return {
    id: String(r.id),
    agencyId: String(r.agency_id),
    authorName: String(r.author_name),
    rating: Number(r.rating),
    comment: String(r.comment),
    verifiedWhatsappContact: Boolean(r.verified_whatsapp_contact),
    createdAt: toIso(r.created_at),
    ...(r.updated_at ? { updatedAt: toIso(r.updated_at) } : {}),
    ...(sessionUserId && r.reviewer_user_id === sessionUserId ? { isMine: true } : {}),
  };
}

/** Recalcule la note moyenne affichée d'un vendeur après un changement d'avis. */
async function refreshAgencyRating(pool: Pool, agencyId: string): Promise<void> {
  await pool.query(
    `UPDATE agencies SET reactivity_score = COALESCE(
       (SELECT ROUND(AVG(rating)::numeric, 2)::float FROM agency_reviews WHERE agency_id = $1), 0)
     WHERE id = $1`,
    [agencyId]
  );
}

export const pgRepo = {
  async readFullSnapshot(sessionUserId?: string | null): Promise<ActuHomeDatabase> {
    const pool = await ensurePgReady();
    const userRes = sessionUserId
      ? await pool.query<Row>("SELECT role, email FROM users WHERE id = $1", [
          sessionUserId,
        ])
      : { rows: [] as Row[] };
    const isAdmin = isOwnerAdminEmail(userRes.rows[0]?.email as string | undefined);
    const ownerAgencyRes =
      sessionUserId && !isAdmin
        ? await pool.query<{ id: string }>(
            "SELECT id FROM agencies WHERE owner_id = $1 LIMIT 1",
            [sessionUserId]
          )
        : { rows: [] as { id: string }[] };
    const ownerAgencyId = ownerAgencyRes.rows[0]?.id ?? null;

    const [
      usersRes,
      agenciesRes,
      propsRes,
      storiesRes,
      campsRes,
      versRes,
      repsRes,
      revsRes,
      favsRes,
    ] = await Promise.all([
      isAdmin
        ? pool.query<Row>("SELECT * FROM users ORDER BY created_at DESC")
        : process.env.NODE_ENV === "development"
        ? pool.query<Row>(
            `SELECT * FROM users
             WHERE id::text = ANY($1::text[])
             ORDER BY created_at DESC`,
            [
              [
                "usr-client-1",
                "usr-agency-1",
                "usr-agency-2",
                "usr-seller-1",
                "usr-agency-3",
                "usr-seller-2",
              ].map(getDemoSeedId),
            ]
          )
        : Promise.resolve({ rows: [] as Row[] }),
      isAdmin
        ? pool.query<Row>(
            `SELECT a.*,
               EXISTS (
                 SELECT 1 FROM subscriptions subscription
                 WHERE subscription.agency_id = a.id
                   AND subscription.plan IN ('badge', 'premium')
                   AND subscription.status = 'active'
                   AND subscription.starts_at <= NOW()
                   AND subscription.ends_at > NOW()
               ) AS has_active_badge
             FROM agencies a ORDER BY a.created_at DESC`
          )
        : sessionUserId
        ? pool.query<Row>(
            `SELECT a.*,
               EXISTS (
                 SELECT 1 FROM subscriptions subscription
                 WHERE subscription.agency_id = a.id
                   AND subscription.plan IN ('badge', 'premium')
                   AND subscription.status = 'active'
                   AND subscription.starts_at <= NOW()
                   AND subscription.ends_at > NOW()
               ) AS has_active_badge
             FROM agencies a
             WHERE a.is_suspended = FALSE OR a.owner_id::text = $1
             ORDER BY a.created_at DESC`,
            [sessionUserId]
          )
        : pool.query<Row>(
            `SELECT a.*,
               EXISTS (
                 SELECT 1 FROM subscriptions subscription
                 WHERE subscription.agency_id = a.id
                   AND subscription.plan IN ('badge', 'premium')
                   AND subscription.status = 'active'
                   AND subscription.starts_at <= NOW()
                   AND subscription.ends_at > NOW()
               ) AS has_active_badge
             FROM agencies a
             WHERE a.is_suspended = FALSE ORDER BY a.created_at DESC`
          ),
      isAdmin
        ? pool.query<Row>(
            `SELECT p.*,
               (EXISTS (
                 SELECT 1 FROM ad_campaigns c
                 WHERE c.property_id = p.id AND c.status = 'active'
                   AND c.payment_status = 'paid'
                   AND c.starts_at <= NOW() AND c.ends_at > NOW()
               ) OR EXISTS (
                 SELECT 1 FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
               )) AS paid_sponsorship,
               COALESCE((
                 SELECT MAX(promotion.ranking_weight) FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
               ), 1.0) AS sponsorship_weight,
               (SELECT MAX(promotion.ends_at) FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.ends_at > NOW()) AS sponsorship_ends_at
             FROM properties p ORDER BY p.created_at DESC`
          )
        : ownerAgencyId
        ? pool.query<Row>(
            `SELECT p.*,
               (EXISTS (
                 SELECT 1 FROM ad_campaigns c
                 WHERE c.property_id = p.id AND c.status = 'active'
                   AND c.payment_status = 'paid'
                   AND c.starts_at <= NOW() AND c.ends_at > NOW()
               ) OR EXISTS (
                 SELECT 1 FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
               )) AS paid_sponsorship,
               COALESCE((
                 SELECT MAX(promotion.ranking_weight) FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
               ), 1.0) AS sponsorship_weight,
               (SELECT MAX(promotion.ends_at) FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.ends_at > NOW()) AS sponsorship_ends_at
             FROM properties p
             JOIN agencies a ON a.id = p.agency_id
             WHERE (p.status = 'active' AND a.is_suspended = FALSE)
                OR p.agency_id::text = $1
             ORDER BY p.created_at DESC`,
            [ownerAgencyId]
          )
        : pool.query<Row>(
            `SELECT p.*,
               (EXISTS (
                 SELECT 1 FROM ad_campaigns c
                 WHERE c.property_id = p.id AND c.status = 'active'
                   AND c.payment_status = 'paid'
                   AND c.starts_at <= NOW() AND c.ends_at > NOW()
               ) OR EXISTS (
                 SELECT 1 FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
               )) AS paid_sponsorship,
               COALESCE((
                 SELECT MAX(promotion.ranking_weight) FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
               ), 1.0) AS sponsorship_weight,
               (SELECT MAX(promotion.ends_at) FROM promotions promotion
                 WHERE promotion.property_id = p.id AND promotion.status = 'active'
                   AND promotion.ends_at > NOW()) AS sponsorship_ends_at
             FROM properties p
             JOIN agencies a ON a.id = p.agency_id
             WHERE p.status = 'active' AND a.is_suspended = FALSE
             ORDER BY p.created_at DESC`
          ),
      isAdmin
        ? pool.query<Row>(
            `SELECT s.*,
               EXISTS (
                 SELECT 1 FROM ad_campaigns c
                 WHERE c.story_id = s.id AND c.status = 'active'
                   AND c.payment_status = 'paid'
                   AND c.starts_at <= NOW() AND c.ends_at > NOW()
               ) AS paid_sponsorship
             FROM stories s ORDER BY s.created_at DESC`
          )
        : ownerAgencyId
        ? pool.query<Row>(
            `SELECT s.*,
               EXISTS (
                 SELECT 1 FROM ad_campaigns c
                 WHERE c.story_id = s.id AND c.status = 'active'
                   AND c.payment_status = 'paid'
                   AND c.starts_at <= NOW() AND c.ends_at > NOW()
               ) AS paid_sponsorship
             FROM stories s
             JOIN agencies a ON a.id = s.agency_id
             WHERE (s.expires_at > NOW() AND a.is_suspended = FALSE)
                OR s.agency_id::text = $1
             ORDER BY s.created_at DESC`,
            [ownerAgencyId]
          )
        : pool.query<Row>(
            `SELECT s.*,
               EXISTS (
                 SELECT 1 FROM ad_campaigns c
                 WHERE c.story_id = s.id AND c.status = 'active'
                   AND c.payment_status = 'paid'
                   AND c.starts_at <= NOW() AND c.ends_at > NOW()
               ) AS paid_sponsorship
             FROM stories s
             JOIN agencies a ON a.id = s.agency_id
             WHERE s.expires_at > NOW() AND a.is_suspended = FALSE
             ORDER BY s.created_at DESC`
          ),
      isAdmin
        ? pool.query<Row>("SELECT * FROM ad_campaigns ORDER BY created_at DESC")
        : ownerAgencyId
        ? pool.query<Row>(
            "SELECT * FROM ad_campaigns WHERE agency_id = $1 ORDER BY created_at DESC",
            [ownerAgencyId]
          )
        : Promise.resolve({ rows: [] as Row[] }),
      isAdmin
        ? pool.query<Row>(
            `SELECT v.*,
               COALESCE((SELECT json_agg(json_build_object(
                 'id', d.id, 'document_type', d.document_type,
                 'file_name', d.file_name, 'content_type', d.content_type
               )) FROM verification_documents d WHERE d.request_id = v.id), '[]'::json) AS documents
             FROM verification_requests v ORDER BY v.created_at DESC`
          )
        : ownerAgencyId
        ? pool.query<Row>(
            `SELECT v.*,
               COALESCE((SELECT json_agg(json_build_object(
                 'id', d.id, 'document_type', d.document_type,
                 'file_name', d.file_name, 'content_type', d.content_type
               )) FROM verification_documents d WHERE d.request_id = v.id), '[]'::json) AS documents
             FROM verification_requests v
             WHERE v.agency_id = $1 ORDER BY v.created_at DESC`,
            [ownerAgencyId]
          )
        : Promise.resolve({ rows: [] as Row[] }),
      isAdmin
        ? pool.query<Row>("SELECT * FROM reports ORDER BY created_at DESC")
        : Promise.resolve({ rows: [] as Row[] }),
      pool.query<Row>("SELECT * FROM agency_reviews ORDER BY created_at DESC"),
      sessionUserId
        ? pool.query<Row>(
            "SELECT property_id FROM favorites WHERE user_id = $1",
            [sessionUserId]
          )
        : Promise.resolve({ rows: [] as Row[] }),
    ]);

    return {
      users: usersRes.rows.map(mapUserRow),
      agencies: agenciesRes.rows.map(mapAgencyRow),
      properties: propsRes.rows.map(mapPropertyRow),
      stories: storiesRes.rows.map(mapStoryRow),
      adCampaigns: campsRes.rows.map(mapCampaignRow),
      verificationRequests: versRes.rows.map(mapVerificationRow),
      reports: repsRes.rows.map(mapReportRow),
      reviews: revsRes.rows.map((row) => mapReviewRow(row, sessionUserId)),
      favorites: favsRes.rows.map((r) => String(r.property_id)),
    };
  },

  async canActivatePaidBadge(agencyId: string): Promise<boolean> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `SELECT 1 FROM verification_requests request
       JOIN subscriptions subscription ON subscription.agency_id = request.agency_id
       WHERE request.agency_id = $1 AND request.status = 'approved'
         AND subscription.status = 'active'
         AND subscription.starts_at <= NOW() AND subscription.ends_at > NOW()
         AND subscription.plan IN ('badge', 'premium')
       LIMIT 1`,
      [agencyId]
    );
    return result.rows.length > 0;
  },

  async resetAll(): Promise<ActuHomeDatabase> {
    if (!isDemoDataEnabled()) {
      throw new Error(
        "La réinitialisation de la démo est réservée à une base PostgreSQL locale explicitement activée."
      );
    }
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query(`
        TRUNCATE TABLE analytics_events, agency_reviews, reports, verification_requests,
          favorites, ad_campaigns, stories, properties, agencies, sessions, users RESTART IDENTITY CASCADE
      `);
      await seedDatabase(client, createInitialSeedData());
    } finally {
      client.release();
    }
    return this.readFullSnapshot(null);
  },

  // --- USERS & AUTH ---
  async findUserByEmail(email: string): Promise<UserProfile | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      "SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [email.trim()]
    );
    return res.rows[0] ? mapUserRow(res.rows[0]) : null;
  },

  async findUserByPhone(phone: string): Promise<UserProfile | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT * FROM users
       WHERE regexp_replace(phone_whatsapp, '\\D', '', 'g') = $1
       LIMIT 1`,
      [phone.replace(/\D/g, "")]
    );
    return res.rows[0] ? mapUserRow(res.rows[0]) : null;
  },

  async findUserByIdentifier(identifier: string): Promise<UserProfile | null> {
    return identifier.includes("@")
      ? this.findUserByEmail(identifier)
      : this.findUserByPhone(identifier);
  },

  async markUserVerified(
    userId: string,
    channel: "email" | "whatsapp"
  ): Promise<void> {
    const pool = await ensurePgReady();
    const column = channel === "email" ? "email_verified" : "whatsapp_verified";
    await pool.query(`UPDATE users SET ${column} = TRUE WHERE id = $1`, [userId]);
  },

  async setUserPassword(userId: string, passwordHash: string): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
      passwordHash,
      userId,
    ]);
  },

  async deleteUserById(userId: string): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await deleteAllUserBlobs(userId);
  },

  /**
   * Change (ou retire avec url = null) la photo de profil ou la couverture.
   * Pour un vendeur / une agence, le logo et la couverture publics suivent.
   */
  async updateProfileMedia(
    userId: string,
    target: "avatar" | "cover",
    url: string | null
  ): Promise<{ user: UserProfile | null; agency: Agency | null }> {
    const pool = await ensurePgReady();
    const userRes = await pool.query<Row>(
      "SELECT avatar_url, cover_url FROM users WHERE id = $1 LIMIT 1",
      [userId]
    );
    if (!userRes.rows[0]) return { user: null, agency: null };
    const agencyRes = await pool.query<Row>(
      "SELECT id, logo_url, cover_url FROM agencies WHERE owner_id = $1 LIMIT 1",
      [userId]
    );
    const stored = url ? await externalizeMedia(pool, url, userId) : "";
    const previous: string[] = [];
    if (target === "avatar") {
      previous.push(String(userRes.rows[0].avatar_url || ""));
      await pool.query("UPDATE users SET avatar_url = $2 WHERE id = $1", [userId, stored]);
      if (agencyRes.rows[0]) {
        previous.push(String(agencyRes.rows[0].logo_url || ""));
        await pool.query("UPDATE agencies SET logo_url = $2 WHERE id = $1", [agencyRes.rows[0].id, stored]);
      }
    } else {
      previous.push(String(userRes.rows[0].cover_url || ""));
      await pool.query("UPDATE users SET cover_url = $2 WHERE id = $1", [userId, stored]);
      if (agencyRes.rows[0]) {
        previous.push(String(agencyRes.rows[0].cover_url || ""));
        await pool.query("UPDATE agencies SET cover_url = $2 WHERE id = $1", [agencyRes.rows[0].id, stored]);
      }
    }
    await deleteMediaUrls(
      pool,
      Array.from(new Set(previous.filter((value) => value && value !== stored))),
      userId
    );
    const user = await this.findUserById(userId);
    const agency = await this.findAgencyByOwnerId(userId);
    return { user, agency };
  },

  async findUserById(id: string): Promise<UserProfile | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      "SELECT * FROM users WHERE id = $1 LIMIT 1",
      [id]
    );
    return res.rows[0] ? mapUserRow(res.rows[0]) : null;
  },

  async getOnboardingState(userId: string): Promise<{
    onboardingCompleted: boolean;
    savedDraft: SavedOnboardingDraft | null;
  } | null> {
    const pool = await ensurePgReady();
    const result = await pool.query<{
      onboarding_completed: boolean;
      onboarding_data: unknown;
    }>(
      "SELECT onboarding_completed, onboarding_data FROM users WHERE id = $1",
      [userId]
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      onboardingCompleted: row.onboarding_completed,
      savedDraft: isSavedOnboardingDraft(row.onboarding_data)
        ? row.onboarding_data
        : null,
    };
  },

  async saveOnboardingDraft(
    userId: string,
    savedDraft: SavedOnboardingDraft
  ): Promise<boolean> {
    const pool = await ensurePgReady();
    const result = await pool.query(
      `UPDATE users
       SET onboarding_data = $2::jsonb
       WHERE id = $1 AND onboarding_completed = FALSE`,
      [userId, JSON.stringify(savedDraft)]
    );
    return result.rowCount === 1;
  },

  async saveOnboardingDocument(
    userId: string,
    fileName: string,
    contentType: string,
    content: Buffer
  ): Promise<{ id: string; fileName: string }> {
    const pool = await ensurePgReady();
    const id = crypto.randomUUID();
    const result = await pool.query<{ id: string; file_name: string }>(
      `INSERT INTO onboarding_documents (id, user_id, file_name, content_type, content)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET
         id = EXCLUDED.id,
         file_name = EXCLUDED.file_name,
         content_type = EXCLUDED.content_type,
         content = EXCLUDED.content,
         created_at = NOW()
       RETURNING id, file_name`,
      [id, userId, fileName, contentType, content]
    );
    return { id: result.rows[0].id, fileName: result.rows[0].file_name };
  },

  async completeOnboarding(
    userId: string,
    draft: OnboardingDraft
  ): Promise<{ user: UserProfile; agency: Agency | null }> {
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const currentResult = await client.query<Row>(
        "SELECT * FROM users WHERE id = $1 FOR UPDATE",
        [userId]
      );
      if (!currentResult.rows[0]) {
        throw new Error("Utilisateur introuvable.");
      }
      const currentUser = mapUserRow(currentResult.rows[0]);
      if (currentUser.onboardingCompleted) {
        throw new Error("Cet onboarding est déjà terminé.");
      }

      const role: OnboardingRole = draft.role ?? "client";
      const isProfessional = role !== "client";
      const phone = draft.whatsappNumber.replace(/\D/g, "");
      if (isProfessional && (phone.length < 8 || phone.length > 15)) {
        throw new Error("Le numéro WhatsApp n'est pas valide.");
      }
      if (role === "agency" && draft.badgeDocumentId) {
        const document = await client.query(
          "SELECT 1 FROM onboarding_documents WHERE id = $1 AND user_id = $2",
          [draft.badgeDocumentId, userId]
        );
        if (document.rowCount !== 1) {
          throw new Error("Le justificatif ne correspond pas à ce compte.");
        }
      }
      if (role !== "agency" && draft.badgeDocumentId) {
        throw new Error("Le justificatif Badge Bleu est réservé aux agences.");
      }

      const userRole =
        role === "agency" ? "agency" : role === "seller" ? "seller" : "client";
      const city =
        role === "client" ? draft.clientCity.trim() : draft.city.trim();
      const avatarUrl =
        role === "seller" && draft.avatarDataUrl
          ? await externalizeMedia(client, draft.avatarDataUrl, userId)
          : currentUser.avatarUrl;
      const savedState: SavedOnboardingDraft = {
        draft,
        currentStep: role === "client" ? 1 : role === "agency" ? 4 : 3,
        savedAt: Date.now(),
      };
      const updatedUserResult = await client.query<Row>(
        `UPDATE users
         SET role = $2,
             city = $3,
             phone_whatsapp = $4,
             whatsapp_verified = $5,
             avatar_url = $6,
             onboarding_completed = TRUE,
             onboarding_data = $7::jsonb
         WHERE id = $1
         RETURNING *`,
        [
          userId,
          userRole,
          city,
          isProfessional ? phone : currentUser.phoneWhatsapp,
          isProfessional ? false : currentUser.whatsappVerified,
          avatarUrl,
          JSON.stringify(savedState),
        ]
      );

      let agency: Agency | null = null;
      if (isProfessional) {
        const displayName =
          role === "agency"
            ? draft.agencyName.trim()
            : draft.displayName.trim();
        const logoUrl =
          role === "agency"
            ? draft.logoDataUrl
              ? await externalizeMedia(client, draft.logoDataUrl, userId)
              : currentUser.avatarUrl
            : avatarUrl;
        const neighborhood =
          draft.neighborhoods[0]?.trim() ||
          (role === "seller" ? "Centre" : city);
        const bio = draft.bio.trim();
        const existingAgencyResult = await client.query<Row>(
          "SELECT * FROM agencies WHERE owner_id = $1 LIMIT 1 FOR UPDATE",
          [userId]
        );
        const specialties = role === "agency" ? draft.specialties : [];
        const serviceAreas = role === "agency" ? draft.neighborhoods : [];
        const propertyTypes = draft.propertyTypes;
        const availabilityDays = draft.availabilityDays;
        let agencyResult;
        if (existingAgencyResult.rows[0]) {
          agencyResult = await client.query<Row>(
            `UPDATE agencies
             SET name = $2,
                 account_type = $3,
                 logo_url = $4,
                 bio = $5,
                 city = $6,
                 neighborhood = $7,
                 whatsapp_number = $8,
                 specialties = $9::jsonb,
                 service_areas = $10::jsonb,
                 property_types = $11::jsonb,
                 availability_days = $12::jsonb,
                 availability_from = $13,
                 availability_to = $14,
                 physical_address = $15,
                 registration_number = $16,
                 badge_document_id = $17,
                 badge_deferred = $18
             WHERE id = $1
             RETURNING *`,
            [
              existingAgencyResult.rows[0].id,
              displayName,
              role === "agency" ? "agency" : "individual",
              logoUrl,
              bio,
              city,
              neighborhood,
              phone,
              JSON.stringify(specialties),
              JSON.stringify(serviceAreas),
              JSON.stringify(propertyTypes),
              JSON.stringify(availabilityDays),
              draft.availabilityFrom,
              draft.availabilityTo,
              role === "agency" ? draft.physicalAddress : "",
              role === "agency" ? draft.registrationNumber : "",
              role === "agency" ? draft.badgeDocumentId : "",
              role === "agency" ? draft.badgeDeferred : false,
            ]
          );
        } else {
          const slugBase = displayName
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "");
          agencyResult = await client.query<Row>(
            `INSERT INTO agencies (
              id, owner_id, name, slug, account_type, logo_url, cover_url, bio,
              city, neighborhood, whatsapp_number, specialties, service_areas,
              property_types, availability_days, availability_from, availability_to,
              physical_address, registration_number, badge_document_id,
              badge_deferred, is_verified,
              verification_status, reactivity_score, response_time_label,
              is_suspended, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
              $12::jsonb, $13::jsonb, $14::jsonb, $15::jsonb, $16, $17,
              $18, $19, $20, $21, FALSE, 'none', 4.8, '< 15 min', FALSE, NOW())
            RETURNING *`,
            [
              crypto.randomUUID(),
              userId,
              displayName,
              `${slugBase || "professionnel"}-${crypto.randomBytes(3).toString("hex")}`,
              role === "agency" ? "agency" : "individual",
              logoUrl,
              "",
              bio || "Profil professionnel ActuHome.",
              city,
              neighborhood,
              phone,
              JSON.stringify(specialties),
              JSON.stringify(serviceAreas),
              JSON.stringify(propertyTypes),
              JSON.stringify(availabilityDays),
              draft.availabilityFrom,
              draft.availabilityTo,
              role === "agency" ? draft.physicalAddress : "",
              role === "agency" ? draft.registrationNumber : "",
              role === "agency" ? draft.badgeDocumentId : "",
              role === "agency" ? draft.badgeDeferred : false,
            ]
          );
        }
        agency = mapAgencyRow(agencyResult.rows[0]);
      }

      await client.query("COMMIT");
      return { user: mapUserRow(updatedUserResult.rows[0]), agency };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async getOnboardingDocument(
    userId: string,
    documentId: string
  ): Promise<{ fileName: string; contentType: string; content: Buffer } | null> {
    const pool = await ensurePgReady();
    const result = await pool.query<{
      file_name: string;
      content_type: string;
      content: Buffer;
    }>(
      `SELECT file_name, content_type, content
       FROM onboarding_documents
       WHERE id = $1 AND user_id = $2`,
      [documentId, userId]
    );
    const row = result.rows[0];
    return row
      ? {
          fileName: row.file_name,
          contentType: row.content_type,
          content: row.content,
        }
      : null;
  },

  async findAgencyByOwnerId(ownerId: string): Promise<Agency | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT a.*,
         EXISTS (
           SELECT 1 FROM subscriptions subscription
           WHERE subscription.agency_id = a.id
             AND subscription.plan IN ('badge', 'premium')
             AND subscription.status = 'active'
             AND subscription.starts_at <= NOW()
             AND subscription.ends_at > NOW()
         ) AS has_active_badge
       FROM agencies a WHERE a.owner_id = $1 LIMIT 1`,
      [ownerId]
    );
    return res.rows[0] ? mapAgencyRow(res.rows[0]) : null;
  },

  async findAgencyById(id: string): Promise<Agency | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT a.*,
         EXISTS (
           SELECT 1 FROM subscriptions subscription
           WHERE subscription.agency_id = a.id
             AND subscription.plan IN ('badge', 'premium')
             AND subscription.status = 'active'
             AND subscription.starts_at <= NOW()
             AND subscription.ends_at > NOW()
         ) AS has_active_badge
       FROM agencies a WHERE a.id = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0] ? mapAgencyRow(res.rows[0]) : null;
  },

  async findStoryById(id: string): Promise<Story | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT s.*,
         EXISTS (
           SELECT 1 FROM ad_campaigns c
           WHERE c.story_id = s.id AND c.status = 'active'
             AND c.payment_status = 'paid'
             AND c.starts_at <= NOW() AND c.ends_at > NOW()
         ) AS paid_sponsorship
       FROM stories s WHERE s.id = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0] ? mapStoryRow(res.rows[0]) : null;
  },

  async findCampaignById(id: string): Promise<AdCampaign | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      "SELECT * FROM ad_campaigns WHERE id = $1 LIMIT 1",
      [id]
    );
    return res.rows[0] ? mapCampaignRow(res.rows[0]) : null;
  },

  async insertUser(user: UserProfile): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO users (id, email, full_name, avatar_url, phone_whatsapp, whatsapp_verified, auth_provider, google_sub, email_verified, password_hash, role, city, last_login_at, created_at, onboarding_completed)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        user.id,
        user.email.toLowerCase(),
        user.fullName,
        user.avatarUrl,
        user.phoneWhatsapp,
        user.whatsappVerified,
        user.authProvider ?? "email",
        user.googleSub ?? null,
        Boolean(user.emailVerified),
        user.passwordHash ?? null,
        user.role,
        user.city,
        user.lastLoginAt ?? new Date().toISOString(),
        user.createdAt,
        user.onboardingCompleted ?? true,
      ]
    );
  },

  async linkGoogleToUser(
    userId: string,
    googleSub: string | undefined,
    avatarUrl?: string
  ): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `UPDATE users
       SET google_sub = COALESCE(google_sub, $1),
           email_verified = TRUE,
           avatar_url = COALESCE($2, avatar_url),
           last_login_at = NOW()
       WHERE id = $3`,
      [googleSub ?? null, avatarUrl ?? null, userId]
    );
  },

  async touchLastLogin(userId: string): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query("UPDATE users SET last_login_at = NOW() WHERE id = $1", [
      userId,
    ]);
  },

  async updateUserProfile(
    userId: string,
    patch: {
      fullName?: string;
      city?: string;
      phoneWhatsapp?: string;
      whatsappVerified?: boolean;
      role?: UserProfile["role"];
      passwordHash?: string;
      revokeOtherSessionsTokenHash?: string;
    }
  ): Promise<UserProfile | null> {
    const pool = await ensurePgReady();
    const current = await this.findUserById(userId);
    if (!current) return null;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE users
         SET full_name = $1,
             city = $2,
             phone_whatsapp = $3,
             whatsapp_verified = $4,
             role = $5,
             password_hash = COALESCE($6, password_hash)
         WHERE id = $7`,
        [
          patch.fullName ?? current.fullName,
          patch.city ?? current.city,
          patch.phoneWhatsapp ?? current.phoneWhatsapp,
          typeof patch.whatsappVerified === "boolean"
            ? patch.whatsappVerified
            : current.whatsappVerified,
          patch.role ?? current.role,
          patch.passwordHash ?? null,
          userId,
        ]
      );
      if (patch.passwordHash && patch.revokeOtherSessionsTokenHash) {
        await client.query(
          "DELETE FROM sessions WHERE user_id = $1 AND token_hash != $2",
          [userId, patch.revokeOtherSessionsTokenHash]
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return this.findUserById(userId);
  },

  // --- SESSIONS ---
  async createSession(params: {
    userId: string;
    tokenHash: string;
    authProvider: "email" | "google";
    userAgent: string;
    expiresAt: string;
  }): Promise<string> {
    const pool = await ensurePgReady();
    const id = crypto.randomUUID();
    await pool.query(
      `INSERT INTO sessions (id, token_hash, user_id, auth_provider, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id,
        params.tokenHash,
        params.userId,
        params.authProvider,
        params.userAgent,
        params.expiresAt,
      ]
    );
    return id;
  },

  async findValidSessionUserId(tokenHash: string): Promise<string | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<{ user_id: string; expires_at: Date; suspended_until: Date | null }>(
      `SELECT s.user_id, s.expires_at, u.suspended_until
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 LIMIT 1`,
      [tokenHash]
    );
    const row = res.rows[0];
    if (!row) return null;
    // Compte suspendu : la session ne donne plus accès à rien.
    if (row.suspended_until && new Date(row.suspended_until).getTime() > Date.now()) return null;
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      await pool.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
      return null;
    }
    return row.user_id;
  },

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
  },

  async listUserSessions(
    userId: string,
    currentTokenHash: string
  ): Promise<UserSessionInfo[]> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT id, token_hash, auth_provider, user_agent, expires_at, created_at
       FROM sessions
       WHERE user_id = $1 AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      authProvider: (r.auth_provider as "email" | "google") || "email",
      userAgent: String(r.user_agent || "Navigateur web"),
      expiresAt: toIso(r.expires_at),
      createdAt: toIso(r.created_at),
      isCurrent: String(r.token_hash) === currentTokenHash,
    }));
  },

  async revokeOtherSessions(
    userId: string,
    currentTokenHash: string
  ): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      "DELETE FROM sessions WHERE user_id = $1 AND token_hash != $2",
      [userId, currentTokenHash]
    );
  },

  async revokeUserSessions(userId: string): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
  },

  // --- FAVORITES ---
  async toggleFavorite(userId: string, propertyId: string): Promise<string[]> {
    const pool = await ensurePgReady();
    const existsRes = await pool.query(
      "SELECT 1 FROM favorites WHERE user_id = $1 AND property_id = $2",
      [userId, propertyId]
    );

    if (existsRes.rows.length > 0) {
      await pool.query(
        "DELETE FROM favorites WHERE user_id = $1 AND property_id = $2",
        [userId, propertyId]
      );
      await pool.query(
        "UPDATE properties SET favorites_count = GREATEST(0, favorites_count - 1) WHERE id = $1",
        [propertyId]
      );
    } else {
      await pool.query(
        "INSERT INTO favorites (user_id, property_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [userId, propertyId]
      );
      await pool.query(
        "UPDATE properties SET favorites_count = favorites_count + 1 WHERE id = $1",
        [propertyId]
      );
    }

    const favs = await pool.query<{ property_id: string }>(
      "SELECT property_id FROM favorites WHERE user_id = $1",
      [userId]
    );
    return favs.rows.map((r) => r.property_id);
  },

  async mergeGuestFavorites(
    userId: string,
    propertyIds: string[]
  ): Promise<void> {
    if (!propertyIds || propertyIds.length === 0) return;
    const pool = await ensurePgReady();
    for (const pid of propertyIds) {
      const propCheck = await pool.query(
        "SELECT 1 FROM properties WHERE id = $1",
        [pid]
      );
      if (propCheck.rows.length > 0) {
        await pool.query(
          "INSERT INTO favorites (user_id, property_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [userId, pid]
        );
      }
    }
  },

  // --- AGENCIES ---
  async listAgencies(): Promise<Agency[]> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT a.*,
         EXISTS (
           SELECT 1 FROM subscriptions subscription
           WHERE subscription.agency_id = a.id
             AND subscription.plan IN ('badge', 'premium')
             AND subscription.status = 'active'
             AND subscription.starts_at <= NOW()
             AND subscription.ends_at > NOW()
         ) AS has_active_badge
       FROM agencies a ORDER BY a.created_at DESC`
    );
    return res.rows.map(mapAgencyRow);
  },

  async insertAgency(a: Agency): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO agencies (
         id, owner_id, name, slug, account_type, logo_url, cover_url, bio,
         city, neighborhood, whatsapp_number, specialties, service_areas,
         property_types, availability_days, availability_from, availability_to,
         is_verified, verification_status, reactivity_score, response_time_label,
         is_suspended, created_at
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
         $12::jsonb, $13::jsonb, $14::jsonb, $15::jsonb, $16, $17,
         $18, $19, $20, $21, $22, $23
       )`,
      [
        a.id,
        a.ownerId,
        a.name,
        a.slug,
        a.accountType,
        a.logoUrl,
        a.coverUrl,
        a.bio,
        a.city,
        a.neighborhood,
        a.whatsappNumber,
        JSON.stringify(a.specialties ?? []),
        JSON.stringify(a.serviceAreas ?? []),
        JSON.stringify(a.propertyTypes ?? []),
        JSON.stringify(a.availabilityDays ?? []),
        a.availabilityFrom ?? "08:00",
        a.availabilityTo ?? "18:00",
        a.isVerified,
        a.verificationStatus,
        a.reactivityScore,
        a.responseTimeLabel,
        a.isSuspended,
        a.createdAt,
      ]
    );
  },

  async updateAgency(
    id: string,
    patch: {
      name?: string;
      accountType?: Agency["accountType"];
      city?: string;
      neighborhood?: string;
      whatsappNumber?: string;
      bio?: string;
      isVerified?: boolean;
      verificationStatus?: Agency["verificationStatus"];
      isSuspended?: boolean;
    }
  ): Promise<Agency | null> {
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const res = await client.query<Row>(
        "SELECT * FROM agencies WHERE id = $1 LIMIT 1",
        [id]
      );
      if (!res.rows[0]) {
        await client.query("ROLLBACK");
        return null;
      }
      const cur = mapAgencyRow(res.rows[0]);

      await client.query(
        `UPDATE agencies
         SET name = $1, account_type = $2, city = $3, neighborhood = $4, whatsapp_number = $5,
             bio = $6, is_verified = $7, verification_status = $8, is_suspended = $9
         WHERE id = $10`,
        [
          patch.name ?? cur.name,
          patch.accountType ?? cur.accountType,
          patch.city ?? cur.city,
          patch.neighborhood ?? cur.neighborhood,
          patch.whatsappNumber ?? cur.whatsappNumber,
          patch.bio ?? cur.bio,
          typeof patch.isVerified === "boolean" ? patch.isVerified : cur.isVerified,
          patch.verificationStatus ?? cur.verificationStatus,
          typeof patch.isSuspended === "boolean"
            ? patch.isSuspended
            : cur.isSuspended,
          id,
        ]
      );

      if (patch.isSuspended === true) {
        await client.query(
          "UPDATE properties SET status = 'suspended' WHERE agency_id = $1",
          [id]
        );
      }

      const updated = await client.query<Row>(
        "SELECT * FROM agencies WHERE id = $1 LIMIT 1",
        [id]
      );
      await client.query("COMMIT");
      return updated.rows[0] ? mapAgencyRow(updated.rows[0]) : null;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  // --- PROPERTIES ---
  async insertProperty(p: Property): Promise<Property> {
    const pool = await ensurePgReady();
    const owner = await pool.query<Row>("SELECT owner_id FROM agencies WHERE id = $1", [p.agencyId]);
    const ownerId = owner.rows[0]?.owner_id ? String(owner.rows[0].owner_id) : null;
    const images: string[] = [];
    for (const image of p.images) images.push(await externalizeMedia(pool, image, ownerId));
    p = { ...p, images };
    for (let attempt = 0; ; attempt += 1) {
    try {
    await pool.query(
      `INSERT INTO properties (id, ref_code, agency_id, title, description, transaction_type, property_type, price, currency, price_period, surface_m2, rooms, bedrooms, bathrooms, city, neighborhood, address_hint, latitude, longitude, images_json, video_url, reel_caption, features_json, status, is_sponsored, views_count, whatsapp_clicks_count, favorites_count, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb, $21, $22, $23::jsonb, $24, $25, $26, $27, $28, $29)`,
      [
        p.id,
        p.refCode,
        p.agencyId,
        p.title,
        p.description,
        p.transactionType,
        p.propertyType,
        p.price,
        p.currency,
        p.pricePeriod,
        p.surfaceM2,
        p.rooms,
        p.bedrooms,
        p.bathrooms,
        p.city,
        p.neighborhood,
        p.addressHint ?? null,
        p.latitude,
        p.longitude,
        JSON.stringify(p.images),
        p.videoUrl ?? null,
        p.reelCaption ?? null,
        JSON.stringify(p.features),
        p.status,
        p.isSponsored,
        p.viewsCount,
        p.whatsappClicksCount,
        p.favoritesCount,
        p.createdAt,
      ]
    );
    return p;
    } catch (error) {
      const pgError = error as { code?: string; constraint?: string; detail?: string };
      const refConflict =
        pgError.code === "23505" &&
        `${pgError.constraint ?? ""} ${pgError.detail ?? ""}`.includes("ref_code");
      if (!refConflict || attempt >= 4) throw error;
      p = { ...p, refCode: generatePropertyRefCode() };
    }
    }
  },

  async findPropertyById(id: string): Promise<Property | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT p.*,
         EXISTS (
           SELECT 1 FROM ad_campaigns c
           WHERE c.property_id = p.id AND c.status = 'active'
             AND c.payment_status = 'paid'
             AND c.starts_at <= NOW() AND c.ends_at > NOW()
         ) AS paid_sponsorship
       FROM properties p WHERE p.id = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0] ? mapPropertyRow(res.rows[0]) : null;
  },

  async listProperties(): Promise<Property[]> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT p.*,
         EXISTS (
           SELECT 1 FROM ad_campaigns c
           WHERE c.property_id = p.id AND c.status = 'active'
             AND c.payment_status = 'paid'
             AND c.starts_at <= NOW() AND c.ends_at > NOW()
         ) OR EXISTS (
           SELECT 1 FROM promotions promotion
           WHERE promotion.property_id = p.id AND promotion.status = 'active'
             AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
         ) AS paid_sponsorship,
         COALESCE((
           SELECT MAX(promotion.ranking_weight)
           FROM promotions promotion
           WHERE promotion.property_id = p.id AND promotion.status = 'active'
             AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
         ), 1.0) AS sponsorship_weight,
         (SELECT COUNT(*)::int FROM analytics_events event
          WHERE event.property_id = p.id AND event.event_type = 'ad_impression'
            AND event.created_at >= date_trunc('day', NOW())) AS sponsored_impressions_today
       FROM properties p ORDER BY p.created_at DESC`
    );
    return res.rows.map(mapPropertyRow);
  },

  async updateProperty(
    id: string,
    patch: { status?: PropertyStatus; isSponsored?: boolean }
  ): Promise<Property | null> {
    const pool = await ensurePgReady();
    const cur = await this.findPropertyById(id);
    if (!cur) return null;

    await pool.query(
      "UPDATE properties SET status = $1, is_sponsored = $2 WHERE id = $3",
      [
        patch.status ?? cur.status,
        typeof patch.isSponsored === "boolean"
          ? patch.isSponsored
          : cur.isSponsored,
        id,
      ]
    );
    return this.findPropertyById(id);
  },

  // --- STORIES ---
  async listActiveStories(): Promise<Story[]> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT s.*,
         EXISTS (
           SELECT 1 FROM ad_campaigns c
           WHERE c.story_id = s.id AND c.status = 'active'
             AND c.payment_status = 'paid'
             AND c.starts_at <= NOW() AND c.ends_at > NOW()
         ) AS paid_sponsorship
       FROM stories s WHERE s.expires_at > NOW() ORDER BY s.created_at DESC`
    );
    return res.rows.map(mapStoryRow);
  },

  async insertStory(s: Story): Promise<Story> {
    const pool = await ensurePgReady();
    const owner = await pool.query<Row>("SELECT owner_id FROM agencies WHERE id = $1", [s.agencyId]);
    s = {
      ...s,
      mediaUrl: await externalizeMedia(
        pool,
        s.mediaUrl,
        owner.rows[0]?.owner_id ? String(owner.rows[0].owner_id) : null
      ),
    };
    await pool.query(
      `INSERT INTO stories (id, agency_id, property_id, media_url, media_type, caption, tag, views_count, whatsapp_clicks_count, is_sponsored, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        s.id,
        s.agencyId,
        s.propertyId ?? null,
        s.mediaUrl,
        s.mediaType,
        s.caption,
        s.tag,
        s.viewsCount,
        s.whatsappClicksCount,
        s.isSponsored,
        s.expiresAt,
        s.createdAt,
      ]
    );
    return s;
  },

  // --- CAMPAIGNS ---
  async listCampaigns(): Promise<AdCampaign[]> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      "SELECT * FROM ad_campaigns ORDER BY created_at DESC"
    );
    return res.rows.map(mapCampaignRow);
  },

  async insertCampaign(c: AdCampaign): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO ad_campaigns (id, agency_id, target_type, property_id, story_id, objective, target_city, target_property_type, budget_tier, duration_days, budget_amount, payment_method, payment_operator, payment_status, status, impressions, detail_clicks, whatsapp_clicks, starts_at, ends_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)`,
      [
        c.id,
        c.agencyId,
        c.targetType,
        c.propertyId ?? null,
        c.storyId ?? null,
        c.objective,
        c.targetCity,
        c.targetPropertyType ?? "all",
        c.budgetTier,
        c.durationDays,
        c.budgetAmount,
        c.paymentMethod,
        c.paymentOperator ?? null,
        c.paymentStatus ?? "pending",
        c.status,
        c.impressions,
        c.detailClicks,
        c.whatsappClicks,
        c.startsAt,
        c.endsAt,
        c.createdAt,
      ]
    );
    if (
      c.paymentStatus === "paid" &&
      c.status === "active" &&
      c.targetType === "property" &&
      c.propertyId
    ) {
      await pool.query("UPDATE properties SET is_sponsored = TRUE WHERE id = $1", [
        c.propertyId,
      ]);
    }
    if (
      c.paymentStatus === "paid" &&
      c.status === "active" &&
      c.targetType === "story" &&
      c.storyId
    ) {
      await pool.query("UPDATE stories SET is_sponsored = TRUE WHERE id = $1", [
        c.storyId,
      ]);
    }
  },

  async createOrGetMonetizationPayment(params: {
    id: string;
    userId: string;
    agencyId: string;
    propertyId?: string;
    offerCode: string;
    amountCents: number;
    currency: "USD" | "CDF";
    reference: string;
    idempotencyKey: string;
    paymentMethod: "mobile_money" | "card";
    providerRequestHash: string;
  }): Promise<Row> {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO payments
         (id, user_id, agency_id, property_id, offer_code, amount_cents, currency,
          reference, idempotency_key, payment_method, provider_request_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $11, $7, $8, $9, $10)
       ON CONFLICT (user_id, idempotency_key) DO NOTHING`,
      [
        params.id,
        params.userId,
        params.agencyId,
        params.propertyId ?? null,
        params.offerCode,
        params.amountCents,
        params.reference,
        params.idempotencyKey,
        params.paymentMethod,
        params.providerRequestHash,
        params.currency,
      ]
    );
    const result = await pool.query<Row>(
      `SELECT id, user_id, agency_id, property_id, offer_code, amount_cents,
              currency, status, reference, idempotency_key, payment_method,
              payment_provider, provider_transaction_id, checkout_url,
              provider_request_hash, paid_at, created_at
       FROM payments WHERE user_id = $1 AND idempotency_key = $2 LIMIT 1`,
      [params.userId, params.idempotencyKey]
    );
    if (!result.rows[0]) {
      throw new Error("Impossible de créer la commande de paiement.");
    }
    return result.rows[0];
  },

  async updateMonetizationPaymentProvider(params: {
    reference: string;
    providerTransactionId?: string;
    checkoutUrl?: string;
    provider: string;
  }): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `UPDATE payments
       SET provider_transaction_id = COALESCE($2, provider_transaction_id),
           checkout_url = COALESCE($3, checkout_url),
           payment_provider = $4,
           updated_at = NOW()
       WHERE reference = $1 AND status = 'pending'`,
      [
        params.reference,
        params.providerTransactionId ?? null,
        params.checkoutUrl ?? null,
        params.provider,
      ]
    );
  },

  async getPaymentReceipt(reference: string): Promise<{
    email: string;
    fullName: string;
    offerCode: string;
    amountMinor: number;
    currency: string;
    paymentMethod: string;
    paidAt: Date;
    endsAt: Date | null;
    propertyTitle: string | null;
  } | null> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `SELECT p.offer_code, p.amount_cents, p.currency, p.payment_method, p.paid_at,
              u.email, u.full_name, pr.title AS property_title,
              COALESCE(
                (SELECT MAX(s.ends_at) FROM subscriptions s WHERE s.payment_id = p.id),
                (SELECT MAX(pm.ends_at) FROM promotions pm WHERE pm.payment_id = p.id)
              ) AS ends_at
       FROM payments p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN properties pr ON pr.id = p.property_id
       WHERE p.reference = $1 AND p.status = 'paid'
       LIMIT 1`,
      [reference]
    );
    const row = result.rows[0];
    if (!row || !row.email) return null;
    return {
      email: String(row.email),
      fullName: String(row.full_name || "client ActuHome"),
      offerCode: String(row.offer_code),
      amountMinor: Number(row.amount_cents),
      currency: String(row.currency || "USD"),
      paymentMethod: String(row.payment_method),
      paidAt: row.paid_at ? new Date(String(row.paid_at)) : new Date(),
      endsAt: row.ends_at ? new Date(String(row.ends_at)) : null,
      propertyTitle: typeof row.property_title === "string" ? row.property_title : null,
    };
  },

  async cancelMonetizationPayment(
    reference: string,
    userId: string
  ): Promise<Record<string, unknown> | null> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `UPDATE payments SET status = 'cancelled', updated_at = NOW()
       WHERE reference = $1 AND user_id = $2 AND status = 'pending'
       RETURNING *`,
      [reference, userId]
    );
    return result.rows[0] ?? null;
  },

  async failMonetizationPayment(reference: string): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `UPDATE payments SET status = 'failed', updated_at = NOW()
       WHERE reference = $1 AND status = 'pending'`,
      [reference]
    );
  },

  async getMediaAsset(id: string): Promise<{ contentType: string; content: Buffer } | null> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      "SELECT content_type, content FROM media_assets WHERE id = $1 LIMIT 1",
      [id]
    );
    const row = result.rows[0];
    return row ? { contentType: String(row.content_type), content: row.content as Buffer } : null;
  },

  async updatePropertyDetails(
    id: string,
    input: Omit<NewPropertyInput, "agencyId">,
    ownerUserId: string
  ): Promise<Property | null> {
    const pool = await ensurePgReady();
    const current = await pool.query<Row>("SELECT images_json, video_url FROM properties WHERE id = $1", [id]);
    if (!current.rows[0]) return null;
    const images: string[] = [];
    for (const image of input.images) images.push(await externalizeMedia(pool, image, ownerUserId));
    await pool.query(
      `UPDATE properties SET
         title = $2, description = $3, transaction_type = $4, property_type = $5,
         price = $6, currency = $7, price_period = $8, surface_m2 = $9, rooms = $10,
         bedrooms = $11, bathrooms = $12, city = $13, neighborhood = $14, address_hint = $15,
         latitude = $16, longitude = $17, images_json = $18::jsonb, video_url = $19,
         reel_caption = $20, features_json = $21::jsonb
       WHERE id = $1`,
      [
        id,
        input.title,
        input.description,
        input.transactionType,
        input.propertyType,
        input.price,
        input.currency,
        input.pricePeriod,
        input.surfaceM2,
        input.rooms,
        input.bedrooms,
        input.bathrooms,
        input.city,
        input.neighborhood,
        input.addressHint ?? null,
        input.latitude,
        input.longitude,
        JSON.stringify(images),
        input.videoUrl ?? null,
        input.reelCaption ?? null,
        JSON.stringify(input.features),
      ]
    );
    const previous = Array.isArray(current.rows[0].images_json)
      ? (current.rows[0].images_json as unknown[]).filter((v): v is string => typeof v === "string")
      : [];
    const previousVideo = typeof current.rows[0].video_url === "string" ? current.rows[0].video_url : "";
    await deleteMediaUrls(
      pool,
      [
        ...previous.filter((url) => !images.includes(url)),
        ...(previousVideo && previousVideo !== (input.videoUrl ?? "") ? [previousVideo] : []),
      ],
      ownerUserId
    );
    return this.findPropertyById(id);
  },

  async deleteProperty(id: string): Promise<boolean> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `DELETE FROM properties p USING agencies a
       WHERE p.id = $1 AND a.id = p.agency_id
       RETURNING p.images_json, p.video_url, a.owner_id`,
      [id]
    );
    if (!result.rows[0]) return false;
    const images = Array.isArray(result.rows[0].images_json)
      ? (result.rows[0].images_json as unknown[]).filter((v): v is string => typeof v === "string")
      : [];
    if (typeof result.rows[0].video_url === "string" && result.rows[0].video_url) {
      images.push(result.rows[0].video_url);
    }
    await deleteMediaUrls(pool, images, result.rows[0].owner_id ? String(result.rows[0].owner_id) : null);
    return true;
  },

  /** Modifie le texte, l'étiquette ou le bien lié d'une story (le média reste le même). */
  async updateStory(
    id: string,
    patch: { caption: string; tag: Story["tag"]; propertyId: string | null }
  ): Promise<Story | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `UPDATE stories SET caption = $2, tag = $3, property_id = $4 WHERE id = $1 RETURNING id`,
      [id, patch.caption, patch.tag, patch.propertyId]
    );
    if (!res.rows[0]) return null;
    return this.findStoryById(id);
  },

  async deleteStory(id: string): Promise<boolean> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `DELETE FROM stories s USING agencies a
       WHERE s.id = $1 AND a.id = s.agency_id
       RETURNING s.media_url, a.owner_id`,
      [id]
    );
    if (!result.rows[0]) return false;
    await deleteMediaUrls(
      pool,
      [String(result.rows[0].media_url)],
      result.rows[0].owner_id ? String(result.rows[0].owner_id) : null
    );
    return true;
  },

  async getLoginLock(key: string): Promise<number> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      "SELECT locked_until FROM login_attempts WHERE key = $1 AND locked_until > NOW()",
      [key]
    );
    return result.rows[0] ? new Date(String(result.rows[0].locked_until)).getTime() : 0;
  },

  async recordLoginFailure(key: string, maxAttempts: number, lockMinutes: number): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO login_attempts (key, failed_count, updated_at) VALUES ($1, 1, NOW())
       ON CONFLICT (key) DO UPDATE SET
         failed_count = CASE
           WHEN login_attempts.updated_at < NOW() - INTERVAL '30 minutes'
             OR (login_attempts.locked_until IS NOT NULL AND login_attempts.locked_until <= NOW())
           THEN 1 ELSE login_attempts.failed_count + 1 END,
         locked_until = CASE
           WHEN login_attempts.updated_at >= NOW() - INTERVAL '30 minutes'
             AND (login_attempts.locked_until IS NULL OR login_attempts.locked_until <= NOW())
             AND login_attempts.failed_count + 1 >= $2
           THEN NOW() + ($3 * INTERVAL '1 minute') ELSE login_attempts.locked_until END,
         updated_at = NOW()`,
      [key, maxAttempts, lockMinutes]
    );
  },

  async clearLoginFailures(key: string): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM login_attempts WHERE key = $1", [key]);
  },

  async getRevenueSummary(): Promise<{
    totals: Row;
    byOffer: Row[];
    recent: Row[];
  }> {
    const pool = await ensurePgReady();
    const [totals, byOffer, recent] = await Promise.all([
      pool.query<Row>(
        `SELECT
           COALESCE(SUM(amount_cents) FILTER (WHERE status = 'paid' AND currency = 'USD'), 0)::bigint AS paid_cents,
           COALESCE(SUM(amount_cents) FILTER (WHERE status = 'paid' AND currency = 'USD' AND paid_at >= date_trunc('month', NOW())), 0)::bigint AS month_cents,
           COALESCE(SUM(amount_cents) FILTER (WHERE status = 'paid' AND currency = 'CDF'), 0)::bigint AS paid_cdf_cents,
           COALESCE(SUM(amount_cents) FILTER (WHERE status = 'paid' AND currency = 'CDF' AND paid_at >= date_trunc('month', NOW())), 0)::bigint AS month_cdf_cents,
           COUNT(*) FILTER (WHERE status = 'paid' AND payment_method <> 'admin_grant')::int AS paid_count,
           COUNT(*) FILTER (WHERE payment_method = 'admin_grant')::int AS granted_count,
           COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
           COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count,
           (SELECT COUNT(*) FROM subscriptions WHERE status = 'active' AND ends_at > NOW())::int AS active_subscriptions,
           (SELECT COUNT(*) FROM promotions WHERE status = 'active' AND ends_at > NOW())::int AS active_promotions
         FROM payments`
      ),
      pool.query<Row>(
        `SELECT offer_code, currency, COUNT(*)::int AS count, COALESCE(SUM(amount_cents), 0)::bigint AS cents
         FROM payments WHERE status = 'paid' AND payment_method <> 'admin_grant' GROUP BY offer_code, currency ORDER BY currency DESC, cents DESC`
      ),
      pool.query<Row>(
        `SELECT p.reference, p.offer_code, p.amount_cents, p.currency, p.status, p.payment_method,
                p.created_at, p.paid_at, a.name AS agency_name
         FROM payments p JOIN agencies a ON a.id = p.agency_id
         ORDER BY p.created_at DESC LIMIT 30`
      ),
    ]);
    return { totals: totals.rows[0] ?? {}, byOffer: byOffer.rows, recent: recent.rows };
  },

  async listMonetizationForUser(userId: string): Promise<{
    payments: Row[];
    subscriptions: Row[];
    promotions: Row[];
  }> {
    const pool = await ensurePgReady();
    const [payments, subscriptions, promotions] = await Promise.all([
      pool.query<Row>(
        `SELECT p.id, p.offer_code, p.amount_cents, p.currency, p.status, p.reference,
                p.payment_method, p.checkout_url, p.provider_transaction_id, p.paid_at,
                p.created_at, p.property_id, pr.title AS property_title
         FROM payments p
         LEFT JOIN properties pr ON pr.id = p.property_id
         WHERE p.user_id = $1
         ORDER BY p.created_at DESC LIMIT 50`,
        [userId]
      ),
      pool.query<Row>(
        `SELECT s.plan, s.status, s.starts_at, s.ends_at
         FROM subscriptions s
         WHERE s.user_id = $1 AND s.status = 'active' AND s.ends_at > NOW()
         ORDER BY s.ends_at DESC`,
        [userId]
      ),
      pool.query<Row>(
        `SELECT promotion.property_id, promotion.duration_days, promotion.starts_at,
                promotion.ends_at, pr.title AS property_title
         FROM promotions promotion
         JOIN agencies a ON a.id = promotion.agency_id
         LEFT JOIN properties pr ON pr.id = promotion.property_id
         WHERE a.owner_id = $1 AND promotion.status = 'active' AND promotion.ends_at > NOW()
         ORDER BY promotion.ends_at DESC`,
        [userId]
      ),
    ]);
    return {
      payments: payments.rows,
      subscriptions: subscriptions.rows,
      promotions: promotions.rows,
    };
  },

  async getMonetizationPaymentForUser(
    reference: string,
    userId: string
  ): Promise<Row | null> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `SELECT id, offer_code, amount_cents, currency, status, reference,
              payment_method, checkout_url, provider_transaction_id, paid_at, created_at
       FROM payments WHERE reference = $1 AND user_id = $2 LIMIT 1`,
      [reference, userId]
    );
    return result.rows[0] ?? null;
  },

  async settleGetapayPayment(params: {
    reference: string;
    eventType: "payment.completed" | "payment.failed";
    eventId: string;
    providerTransactionId?: string;
    amount?: number;
    currency?: string;
    cancelled?: boolean;
  }): Promise<"paid" | "failed" | "cancelled" | "already_settled" | "not_found" | "amount_mismatch"> {
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query<Row>(
        `SELECT * FROM payments WHERE reference = $1 FOR UPDATE`,
        [params.reference]
      );
      const payment = result.rows[0];
      if (!payment) {
        await client.query("ROLLBACK");
        return "not_found";
      }

      const nextStatus =
        params.eventType === "payment.completed"
          ? "paid"
          : params.cancelled
          ? "cancelled"
          : "failed";
      const webhookId = params.eventId.slice(0, 180);
      await client.query(
        `INSERT INTO webhook_events (id, payment_reference, event_type)
         VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
        [webhookId, params.reference, params.eventType]
      );

      // Une commande annulée par l'utilisateur peut encore être confirmée par
      // Getapay (code PIN validé juste avant l'annulation) : l'argent reçu active l'offre.
      if (
        payment.status === "paid" ||
        payment.status === "failed" ||
        (payment.status === "cancelled" && nextStatus !== "paid")
      ) {
        await client.query("COMMIT");
        return "already_settled";
      }

      if (
        nextStatus === "paid" &&
        (params.amount !== undefined || params.currency !== undefined) &&
        (params.amount === undefined ||
          params.currency?.toUpperCase() !== String(payment.currency).toUpperCase() ||
        Math.round(params.amount * 100) !== Number(payment.amount_cents) ||
        Math.abs(params.amount - Number(payment.amount_cents) / 100) > 0.000001)
      ) {
        // Montant ou devise incohérent : aucun avantage n'est activé et la
        // commande est clôturée, pour que Getapay cesse de relancer l'événement.
        await client.query(
          `UPDATE payments
           SET status = 'failed',
               provider_transaction_id = COALESCE($2, provider_transaction_id),
               receipt = jsonb_build_object('provider', 'getapay',
                 'error', 'amount_mismatch', 'receivedAmount', $3::numeric,
                 'receivedCurrency', $4::text, 'checkedAt', NOW()),
               updated_at = NOW()
           WHERE id = $1`,
          [
            payment.id,
            params.providerTransactionId ?? null,
            params.amount ?? null,
            params.currency ?? null,
          ]
        );
        await client.query("COMMIT");
        return "amount_mismatch";
      }

      await client.query(
        `UPDATE payments
         SET status = $2, provider_transaction_id = COALESCE($3, provider_transaction_id),
             paid_at = CASE WHEN $2 = 'paid' THEN NOW() ELSE paid_at END,
             receipt = CASE WHEN $2 = 'paid' THEN
               jsonb_build_object('provider', 'getapay', 'transactionId', $3,
                 'reference', $1, 'currency', currency, 'amountCents', amount_cents,
                 'confirmedAt', NOW())
               ELSE receipt END,
             updated_at = NOW()
         WHERE id = $4`,
        [params.reference, nextStatus, params.providerTransactionId ?? null, payment.id]
      );

      if (nextStatus === "paid") {
        const now = new Date();
        const offerCode = String(payment.offer_code);
        const isMonthlyPlan = offerCode === "badge_blue" || offerCode === "premium";
        let subscriptionId: string | null = null;
        let premiumStartsAt: Date | null = null;
        let premiumEndsAt: Date | null = null;
        if (isMonthlyPlan) {
          subscriptionId = crypto.randomUUID();
          const subscription = await client.query<Row>(
            `INSERT INTO subscriptions (id, user_id, agency_id, payment_id, plan, status, starts_at, ends_at)
             VALUES (
               $1, $2, $3, $4, $5, 'active',
               GREATEST(NOW(), COALESCE((
                 SELECT MAX(ends_at) FROM subscriptions
                 WHERE agency_id = $3 AND plan = $5 AND status = 'active'
               ), NOW())),
               GREATEST(NOW(), COALESCE((
                 SELECT MAX(ends_at) FROM subscriptions
                 WHERE agency_id = $3 AND plan = $5 AND status = 'active'
               ), NOW())) + INTERVAL '30 days'
             )
             RETURNING starts_at, ends_at`,
            [
              subscriptionId,
              payment.user_id,
              payment.agency_id,
              payment.id,
              offerCode === "premium" ? "premium" : "badge",
            ]
          );
          if (offerCode === "premium" && subscription.rows[0]) {
            premiumStartsAt = new Date(String(subscription.rows[0].starts_at));
            premiumEndsAt = new Date(String(subscription.rows[0].ends_at));
          }
        }

        const promotionDetails: Record<string, { days: number; weight: number }> = {
          boost_3d: { days: 3, weight: 1.0 },
          boost_7d: { days: 7, weight: 1.2 },
          boost_14d: { days: 14, weight: 1.4 },
        };
        const boost = promotionDetails[offerCode];
        const isPremiumBoost = offerCode === "premium" && Boolean(payment.property_id);
        if ((boost || isPremiumBoost) && payment.property_id) {
          const durationDays = boost?.days ?? 30;
          const rankingWeight = boost?.weight ?? 1.0;
          await client.query(
            `INSERT INTO promotions
               (id, agency_id, property_id, payment_id, subscription_id, status,
                duration_days, ranking_weight, starts_at, ends_at)
             VALUES ($1, $2, $3, $4, $5, 'active', $6, $7, $8,
               LEAST($9::timestamptz, $8::timestamptz + ($6 * INTERVAL '1 day')))`,
            [
              crypto.randomUUID(),
              payment.agency_id,
              payment.property_id,
              boost ? payment.id : null,
              isPremiumBoost ? subscriptionId : null,
              durationDays,
              rankingWeight,
              isPremiumBoost && premiumStartsAt
                ? premiumStartsAt
                : now,
              isPremiumBoost && premiumEndsAt
                ? premiumEndsAt
                : new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000),
            ]
          );
        }
        if (isMonthlyPlan) {
          // Le Badge Bleu s'obtient uniquement par la grille tarifaire : le paiement
          // confirmé l'active, sauf si l'administration l'a retiré (statut « rejected »).
          await client.query(
            `UPDATE agencies SET verification_status = 'approved'
             WHERE id = $1 AND verification_status <> 'rejected'`,
            [payment.agency_id]
          );
        }
        await client.query(
          `UPDATE agencies SET is_verified =
            verification_status = 'approved' AND EXISTS (
              SELECT 1 FROM subscriptions subscription
              WHERE subscription.agency_id = agencies.id
                AND subscription.status = 'active'
                AND subscription.starts_at <= NOW()
                AND subscription.ends_at > NOW()
                AND subscription.plan IN ('badge', 'premium')
            )
           WHERE id = $1`,
          [payment.agency_id]
        );
      }
      await client.query("COMMIT");
      return nextStatus;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async storeVerificationDocument(params: {
    id: string;
    ownerUserId: string;
    documentType: "identity" | "registry";
    fileName: string;
    contentType: string;
    content: Buffer;
  }): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO verification_documents
         (id, owner_user_id, document_type, file_name, content_type, content)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        params.id,
        params.ownerUserId,
        params.documentType,
        params.fileName,
        params.contentType,
        params.content,
      ]
    );
  },

  async getPrivateVerificationDocument(
    id: string,
    userId: string,
    isAdmin: boolean
  ): Promise<Row | null> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `SELECT d.id, d.owner_user_id, d.request_id, d.file_name, d.content_type,
              d.content
       FROM verification_documents d
       LEFT JOIN verification_requests v ON v.id = d.request_id
       WHERE d.id = $1 AND ($3::boolean OR d.owner_user_id = $2)`,
      [id, userId, isAdmin]
    );
    return result.rows[0] ?? null;
  },

  async createVerificationRequestWithDocuments(params: {
    request: VerificationRequest;
    userId: string;
    documents: Array<{
      id: string;
      documentType: "identity" | "registry";
      fileName: string;
      contentType: string;
      content: Buffer;
    }>;
  }): Promise<boolean> {
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const requiredDocumentTypes: Array<"identity" | "registry"> =
        params.request.subjectType === "agency"
          ? ["identity", "registry"]
          : ["identity"];
      const foundTypes = new Set(params.documents.map((document) => document.documentType));
      if (
        params.documents.length !== requiredDocumentTypes.length ||
        requiredDocumentTypes.some((type) => !foundTypes.has(type)) ||
        (params.request.subjectType === "individual" && foundTypes.has("registry"))
      ) {
        await client.query("ROLLBACK");
        return false;
      }

      const request = params.request;
      await client.query(
        "SELECT id FROM agencies WHERE id = $1 FOR UPDATE",
        [request.agencyId]
      );
      const existing = await client.query(
        `SELECT 1 FROM verification_requests
         WHERE agency_id = $1 AND status = 'pending_review' LIMIT 1`,
        [request.agencyId]
      );
      if (existing.rowCount) {
        await client.query("ROLLBACK");
        return false;
      }
      await client.query(
        `INSERT INTO verification_requests
           (id, agency_id, id_document_name, registry_document_name,
            address_proof_name, registration_number, notes, status,
            subject_type, legal_name, created_at)
         VALUES ($1, $2, $3, $4, '', $5, $6, 'pending_review', $7, $8, $9)`,
        [
          request.id,
          request.agencyId,
          request.idDocumentName,
          request.registryDocumentName ?? null,
          request.registrationNumber ?? null,
          request.notes ?? null,
          request.subjectType ?? "agency",
          request.legalName ?? null,
          request.createdAt,
        ]
      );
      for (const document of params.documents) {
        await client.query(
          `INSERT INTO verification_documents
             (id, owner_user_id, request_id, document_type, file_name, content_type, content)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            document.id,
            params.userId,
            request.id,
            document.documentType,
            document.fileName,
            document.contentType,
            document.content,
          ]
        );
      }
      await client.query(
        `UPDATE agencies SET verification_status = 'pending_review'
         WHERE id = $1`,
        [request.agencyId]
      );
      await client.query("COMMIT");
      return true;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async getPremiumAnalytics(
    agencyId: string,
    days: number
  ): Promise<Array<{ date: string; views: number; whatsappClicks: number }>> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `WITH calendar AS (
         SELECT generate_series(
           CURRENT_DATE - (($2 - 1) * INTERVAL '1 day'),
           CURRENT_DATE,
           INTERVAL '1 day'
         )::date AS date
       ), daily AS (
         SELECT event.created_at::date AS date,
           COUNT(*) FILTER (WHERE event.event_type IN
             ('property_view', 'detail_click', 'reel_view'))::int AS views,
           COUNT(*) FILTER (WHERE event.event_type IN
             ('whatsapp_click', 'call_click'))::int AS whatsapp_clicks
         FROM analytics_events event
         WHERE event.agency_id = $1
           AND event.property_id IS NOT NULL
           AND event.created_at >= CURRENT_DATE - (($2 - 1) * INTERVAL '1 day')
           AND event.created_at < CURRENT_DATE + INTERVAL '1 day'
         GROUP BY event.created_at::date
       )
       SELECT calendar.date::text AS date,
         COALESCE(daily.views, 0)::int AS views,
         COALESCE(daily.whatsapp_clicks, 0)::int AS whatsapp_clicks
       FROM calendar LEFT JOIN daily USING (date)
       ORDER BY calendar.date`,
      [agencyId, days]
    );
    return result.rows.map((row) => ({
      date: String(row.date),
      views: Number(row.views),
      whatsappClicks: Number(row.whatsapp_clicks),
    }));
  },

  async hasActivePremiumSubscription(agencyId: string): Promise<boolean> {
    const pool = await ensurePgReady();
    const result = await pool.query<Row>(
      `SELECT 1 FROM subscriptions
       WHERE agency_id = $1 AND plan = 'premium' AND status = 'active'
         AND starts_at <= NOW() AND ends_at > NOW()
       LIMIT 1`,
      [agencyId]
    );
    return result.rows.length > 0;
  },

  async movePremiumBoost(agencyId: string, propertyId: string): Promise<boolean> {
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const property = await client.query<Row>(
        `SELECT id, status FROM properties WHERE id = $1 AND agency_id = $2 FOR UPDATE`,
        [propertyId, agencyId]
      );
      if (!property.rows[0] || property.rows[0].status !== "active") {
        await client.query("ROLLBACK");
        return false;
      }
      const subscription = await client.query<Row>(
        `SELECT id, ends_at FROM subscriptions
         WHERE agency_id = $1 AND plan = 'premium' AND status = 'active'
           AND starts_at <= NOW() AND ends_at > NOW()
         ORDER BY ends_at DESC LIMIT 1 FOR UPDATE`,
        [agencyId]
      );
      if (!subscription.rows[0]) {
        await client.query("ROLLBACK");
        return false;
      }
      await client.query(
        `UPDATE promotions SET status = 'expired'
         WHERE subscription_id = $1 AND status = 'active' AND ends_at <= NOW()`,
        [subscription.rows[0].id]
      );
      const existing = await client.query<Row>(
        `SELECT id, property_id FROM promotions
         WHERE subscription_id = $1 AND status = 'active' FOR UPDATE`,
        [subscription.rows[0].id]
      );
      if (existing.rows[0]) {
        const oldProperty = await client.query<Row>(
          "SELECT status FROM properties WHERE id = $1",
          [existing.rows[0].property_id]
        );
        if (
          !oldProperty.rows[0] ||
          (oldProperty.rows[0].status !== "sold" &&
            oldProperty.rows[0].status !== "rented")
        ) {
          await client.query("ROLLBACK");
          return false;
        }
        await client.query(
          `UPDATE promotions SET property_id = $1, starts_at = NOW(),
             ends_at = LEAST($3::timestamptz, NOW() + INTERVAL '30 days')
           WHERE id = $2`,
          [propertyId, existing.rows[0].id, subscription.rows[0].ends_at]
        );
      } else {
        await client.query(
          `INSERT INTO promotions
             (id, agency_id, property_id, subscription_id, status,
              duration_days, ranking_weight, starts_at, ends_at)
           VALUES ($1, $2, $3, $4, 'active', 30, 1.0, NOW(),
             LEAST($5::timestamptz, NOW() + INTERVAL '30 days'))`,
          [
            crypto.randomUUID(),
            agencyId,
            propertyId,
            subscription.rows[0].id,
            subscription.rows[0].ends_at,
          ]
        );
      }
      await client.query("COMMIT");
      return true;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async expireMonetization(): Promise<void> {
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE promotions SET status = 'expired'
         WHERE status = 'active' AND ends_at <= NOW()`
      );
      await client.query(
        `UPDATE subscriptions SET status = 'expired'
         WHERE status = 'active' AND ends_at <= NOW()`
      );
      await client.query(
        `UPDATE ad_campaigns SET status = 'ended'
         WHERE status = 'active' AND ends_at <= NOW()`
      );
      await client.query(
        `UPDATE properties p SET is_sponsored =
           EXISTS (
             SELECT 1 FROM promotions promotion
             WHERE promotion.property_id = p.id AND promotion.status = 'active'
               AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
           ) OR EXISTS (
             SELECT 1 FROM ad_campaigns campaign
             WHERE campaign.property_id = p.id AND campaign.status = 'active'
               AND campaign.payment_status = 'paid'
               AND campaign.starts_at <= NOW() AND campaign.ends_at > NOW()
           )`
      );
      await client.query(
        `UPDATE agencies agency SET is_verified =
          agency.verification_status = 'approved' AND EXISTS (
            SELECT 1 FROM subscriptions subscription
            WHERE subscription.agency_id = agency.id
              AND subscription.status = 'active'
              AND subscription.starts_at <= NOW() AND subscription.ends_at > NOW()
              AND subscription.plan IN ('badge', 'premium')
          )`
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async updateCampaignStatus(
    id: string,
    agencyId: string,
    status: AdCampaign["status"]
  ): Promise<AdCampaign | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `UPDATE ad_campaigns
       SET status = $1
       WHERE id = $2 AND agency_id = $3
         AND ($1 <> 'active' OR payment_status = 'paid')
       RETURNING *`,
      [status, id, agencyId]
    );
    const updatedCampaign = res.rows[0]
      ? mapCampaignRow(res.rows[0])
      : null;
    if (!updatedCampaign) return null;

    if (updatedCampaign.propertyId) {
      await pool.query(
        `UPDATE properties
         SET is_sponsored = EXISTS (
           SELECT 1 FROM ad_campaigns
           WHERE property_id = $1
             AND status = 'active'
             AND payment_status = 'paid'
             AND starts_at <= NOW()
             AND ends_at > NOW()
         )
         WHERE id = $1`,
        [updatedCampaign.propertyId]
      );
    }
    if (updatedCampaign.storyId) {
      await pool.query(
        `UPDATE stories
         SET is_sponsored = EXISTS (
           SELECT 1 FROM ad_campaigns
           WHERE story_id = $1
             AND status = 'active'
             AND payment_status = 'paid'
             AND starts_at <= NOW()
             AND ends_at > NOW()
         )
         WHERE id = $1`,
        [updatedCampaign.storyId]
      );
    }
    return updatedCampaign;
  },

  // --- VERIFICATIONS ---
  async listVerifications(): Promise<VerificationRequest[]> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `SELECT v.*,
         COALESCE(
           json_agg(json_build_object(
             'id', d.id,
             'document_type', d.document_type,
             'file_name', d.file_name,
             'content_type', d.content_type
           )) FILTER (WHERE d.id IS NOT NULL),
           '[]'::json
         ) AS documents
       FROM verification_requests v
       LEFT JOIN verification_documents d ON d.request_id = v.id
       GROUP BY v.id
       ORDER BY v.created_at DESC`
    );
    return res.rows.map(mapVerificationRow);
  },

  async insertVerification(v: VerificationRequest): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      "DELETE FROM verification_requests WHERE agency_id = $1 AND status = 'pending'",
      [v.agencyId]
    );
    await pool.query(
      `INSERT INTO verification_requests (id, agency_id, id_document_name, registry_document_name, address_proof_name, registration_number, notes, status, rejection_reason, created_at, reviewed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        v.id,
        v.agencyId,
        v.idDocumentName,
        v.registryDocumentName ?? null,
        v.addressProofName,
        v.registrationNumber ?? null,
        v.notes ?? null,
        v.status,
        v.rejectionReason ?? null,
        v.createdAt,
        v.reviewedAt ?? null,
      ]
    );
    await pool.query(
      "UPDATE agencies SET verification_status = 'pending' WHERE id = $1",
      [v.agencyId]
    );
  },

  async moderateVerification(
    id: string,
    decision: "approved" | "rejected",
    rejectionReason?: string
  ): Promise<VerificationRequest | null | "missing_documents"> {
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const res = await client.query<Row>(
        "SELECT * FROM verification_requests WHERE id = $1 LIMIT 1",
        [id]
      );
      if (!res.rows[0]) {
        await client.query("COMMIT");
        return null;
      }
      if (decision === "approved") {
        const documentRows = await client.query<Row>(
          `SELECT document_type FROM verification_documents
           WHERE request_id = $1`,
          [id]
        );
        const documentTypes = new Set(
          documentRows.rows.map((row) => String(row.document_type))
        );
        const requiredTypes =
          res.rows[0].subject_type === "individual"
            ? ["identity"]
            : ["identity", "registry"];
        if (requiredTypes.some((type) => !documentTypes.has(type))) {
          await client.query("ROLLBACK");
          return "missing_documents";
        }
      }

      await client.query(
        `UPDATE verification_requests
         SET status = $1, reviewed_at = NOW(), rejection_reason = $2
         WHERE id = $3`,
        [decision, rejectionReason ?? null, id]
      );
      await client.query(
        `UPDATE agencies SET verification_status = $1,
          is_verified = $2 AND EXISTS (
            SELECT 1 FROM subscriptions subscription
            WHERE subscription.agency_id = agencies.id
              AND subscription.status = 'active'
              AND subscription.starts_at <= NOW()
              AND subscription.ends_at > NOW()
              AND subscription.plan IN ('badge', 'premium')
          )
         WHERE id = $3`,
        [decision, decision === "approved", String(res.rows[0].agency_id)]
      );

      const updated = await client.query<Row>(
        "SELECT * FROM verification_requests WHERE id = $1 LIMIT 1",
        [id]
      );
      await client.query("COMMIT");
      return updated.rows[0] ? mapVerificationRow(updated.rows[0]) : null;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  // --- REPORTS ---
  async listReports(): Promise<PropertyReport[]> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      "SELECT * FROM reports ORDER BY created_at DESC"
    );
    return res.rows.map(mapReportRow);
  },

  async insertReport(r: PropertyReport): Promise<void> {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO reports (id, property_id, agency_id, reporter_name, reason, details, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        r.id,
        r.propertyId,
        r.agencyId,
        r.reporterName,
        r.reason,
        r.details,
        r.status,
        r.createdAt,
      ]
    );
  },

  async moderateReport(
    id: string,
    action: "dismiss" | "suspend_property" | "suspend_agency" | "revoke_badge"
  ): Promise<void> {
    const pool = await ensurePgReady();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const res = await client.query<Row>(
        "SELECT * FROM reports WHERE id = $1 LIMIT 1",
        [id]
      );
      const row = res.rows[0];
      if (!row) {
        await client.query("COMMIT");
        return;
      }

      if (action === "dismiss") {
        await client.query(
          "UPDATE reports SET status = 'dismissed' WHERE id = $1",
          [id]
        );
      } else {
        await client.query(
          "UPDATE reports SET status = 'resolved' WHERE id = $1",
          [id]
        );
        if (action === "suspend_property") {
          await client.query(
            "UPDATE properties SET status = 'suspended' WHERE id = $1",
            [String(row.property_id)]
          );
        } else if (action === "suspend_agency") {
          await client.query(
            "UPDATE agencies SET is_suspended = TRUE, is_verified = FALSE, verification_status = 'rejected' WHERE id = $1",
            [String(row.agency_id)]
          );
          await client.query(
            "UPDATE properties SET status = 'suspended' WHERE agency_id = $1",
            [String(row.agency_id)]
          );
        } else if (action === "revoke_badge") {
          await client.query(
            "UPDATE agencies SET is_verified = FALSE, verification_status = 'rejected' WHERE id = $1",
            [String(row.agency_id)]
          );
        }
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  // --- REVIEWS ---
  async insertReview(rv: AgencyReview): Promise<boolean> {
    const pool = await ensurePgReady();
    const inserted = await pool.query(
      `INSERT INTO agency_reviews (
         id, agency_id, reviewer_user_id, author_name, rating, comment,
         verified_whatsapp_contact, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, FALSE, $7)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [
        rv.id,
        rv.agencyId,
        rv.reviewerUserId ?? null,
        rv.authorName,
        rv.rating,
        rv.comment,
        rv.createdAt,
      ]
    );
    if (inserted.rowCount === 0) return false;
    const avgRes = await pool.query<{ avg_rating: number }>(
      "SELECT AVG(rating)::float AS avg_rating FROM agency_reviews WHERE agency_id = $1",
      [rv.agencyId]
    );
    await pool.query(
      "UPDATE agencies SET reactivity_score = $1 WHERE id = $2",
      [
        Number((avgRes.rows[0]?.avg_rating ?? 0).toFixed(2)),
        rv.agencyId,
      ]
    );
    return true;
  },

  async findReviewById(id: string): Promise<(AgencyReview & { reviewerUserId?: string }) | null> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>("SELECT * FROM agency_reviews WHERE id = $1", [id]);
    const row = res.rows[0];
    if (!row) return null;
    return {
      ...mapReviewRow(row),
      ...(row.reviewer_user_id ? { reviewerUserId: String(row.reviewer_user_id) } : {}),
    };
  },

  async updateReview(id: string, patch: { rating: number; comment: string }): Promise<boolean> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>(
      `UPDATE agency_reviews SET rating = $2, comment = $3, updated_at = NOW() WHERE id = $1 RETURNING agency_id`,
      [id, patch.rating, patch.comment]
    );
    if (!res.rows[0]) return false;
    await refreshAgencyRating(pool, String(res.rows[0].agency_id));
    return true;
  },

  async deleteReview(id: string): Promise<boolean> {
    const pool = await ensurePgReady();
    const res = await pool.query<Row>("DELETE FROM agency_reviews WHERE id = $1 RETURNING agency_id", [id]);
    if (!res.rows[0]) return false;
    await refreshAgencyRating(pool, String(res.rows[0].agency_id));
    return true;
  },

  // --- ANALYTICS ---
  async recordAnalyticsEvent(params: {
    eventType: AnalyticsEvent["eventType"];
    propertyId?: string;
    storyId?: string;
    source?: string;
    userId?: string;
  }): Promise<{
    property: Property | null;
    story: Story | null;
    accepted: boolean;
  }> {
    const pool = await ensurePgReady();
    const { eventType, propertyId, storyId, source, userId } = params;

    const [propertyRes, storyRes] = await Promise.all([
      propertyId
        ? pool.query<Row>(
           `SELECT p.*,
              EXISTS (
                SELECT 1 FROM ad_campaigns c
                WHERE c.property_id = p.id AND c.status = 'active'
                  AND c.payment_status = 'paid'
                  AND c.starts_at <= NOW() AND c.ends_at > NOW()
              ) AS paid_sponsorship
            FROM properties p
             JOIN agencies a ON a.id = p.agency_id
             WHERE p.id = $1 AND p.status = 'active' AND a.is_suspended = FALSE`,
            [propertyId]
          )
        : Promise.resolve({ rows: [] as Row[] }),
      storyId
        ? pool.query<Row>(
           `SELECT s.*,
              EXISTS (
                SELECT 1 FROM ad_campaigns c
                WHERE c.story_id = s.id AND c.status = 'active'
                  AND c.payment_status = 'paid'
                  AND c.starts_at <= NOW() AND c.ends_at > NOW()
              ) AS paid_sponsorship
            FROM stories s
             JOIN agencies a ON a.id = s.agency_id
             WHERE s.id = $1 AND s.expires_at > NOW()
               AND a.is_suspended = FALSE`,
            [storyId]
          )
        : Promise.resolve({ rows: [] as Row[] }),
    ]);
    const property = propertyRes.rows[0]
      ? mapPropertyRow(propertyRes.rows[0])
      : null;
    const story = storyRes.rows[0] ? mapStoryRow(storyRes.rows[0]) : null;

    if (
      (propertyId && !property) ||
      (storyId && !story) ||
      (eventType === "ad_impression" &&
        ((propertyId && !property?.isSponsored) ||
          (storyId && !story?.isSponsored))) ||
      (property &&
        story &&
        (story.agencyId !== property.agencyId ||
          story.propertyId !== property.id))
    ) {
      return { property: null, story: null, accepted: false };
    }

    const agencyId = story?.agencyId ?? property?.agencyId;

    await pool.query(
      `INSERT INTO analytics_events
         (id, event_type, property_id, story_id, agency_id, user_id, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        `ev-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        eventType,
        propertyId ?? null,
        storyId ?? null,
        agencyId ?? null,
        userId ?? null,
        source ?? "feed",
      ]
    );

    if (propertyId) {
      if (eventType === "whatsapp_click" || eventType === "story_whatsapp_click") {
        await pool.query(
          "UPDATE properties SET whatsapp_clicks_count = whatsapp_clicks_count + 1 WHERE id = $1",
          [propertyId]
        );
        await pool.query(
          "UPDATE ad_campaigns SET whatsapp_clicks = whatsapp_clicks + 1 WHERE property_id = $1 AND status = 'active'",
          [propertyId]
        );
      } else if (
        eventType === "property_view" ||
        eventType === "detail_click" ||
        eventType === "reel_view"
      ) {
        await pool.query(
          "UPDATE properties SET views_count = views_count + 1 WHERE id = $1",
          [propertyId]
        );
        if (eventType === "detail_click") {
          await pool.query(
            "UPDATE ad_campaigns SET detail_clicks = detail_clicks + 1 WHERE property_id = $1 AND status = 'active'",
            [propertyId]
          );
        }
      } else if (eventType === "ad_impression") {
        await pool.query(
          `UPDATE ad_campaigns SET impressions = impressions + 1
           WHERE property_id = $1 AND status = 'active'
             AND starts_at <= NOW() AND ends_at > NOW()`,
          [propertyId]
        );
      }
    }

    if (storyId) {
      if (eventType === "story_view") {
        await pool.query(
          "UPDATE stories SET views_count = views_count + 1 WHERE id = $1",
          [storyId]
        );
      } else if (
        eventType === "story_whatsapp_click" ||
        eventType === "whatsapp_click"
      ) {
        await pool.query(
          "UPDATE stories SET whatsapp_clicks_count = whatsapp_clicks_count + 1 WHERE id = $1",
          [storyId]
        );
        await pool.query(
          "UPDATE ad_campaigns SET whatsapp_clicks = whatsapp_clicks + 1 WHERE story_id = $1 AND status = 'active'",
          [storyId]
        );
      } else if (eventType === "ad_impression") {
        await pool.query(
          `UPDATE ad_campaigns SET impressions = impressions + 1
           WHERE story_id = $1 AND status = 'active'
             AND starts_at <= NOW() AND ends_at > NOW()`,
          [storyId]
        );
      }
    }

    return { property, story, accepted: true };
  },
};
