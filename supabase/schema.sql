-- ActuHome PostgreSQL schema. Keep this schema aligned with SCHEMA_SQL in
-- src/lib/postgres-db.ts. Server-side access must use a trusted database role.

DO $$
DECLARE
  app_tables TEXT[] := ARRAY[
    'users', 'sessions', 'agencies', 'properties', 'stories',
    'ad_campaigns', 'favorites', 'verification_requests', 'reports',
    'agency_reviews', 'analytics_events'
  ];
  foreign_key RECORD;
  uuid_column RECORD;
  policy RECORD;
  policy_roles TEXT;
  policy_sql TEXT;
  policy_expression TEXT;
  saved_foreign_keys JSONB := '[]'::jsonb;
  saved_policies JSONB := '[]'::jsonb;
BEGIN
  FOR foreign_key IN
    SELECT source_ns.nspname AS table_schema,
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
        (source_ns.nspname = 'public' AND source.relname = ANY(app_tables))
        OR (target_ns.nspname = 'public' AND target.relname = ANY(app_tables))
      )
  LOOP
    saved_foreign_keys := saved_foreign_keys || jsonb_build_array(
      jsonb_build_object(
        'table_schema', foreign_key.table_schema,
        'table_name', foreign_key.table_name,
        'constraint_name', foreign_key.constraint_name,
        'definition', foreign_key.definition
      )
    );
    EXECUTE format(
      'ALTER TABLE %I.%I DROP CONSTRAINT %I',
      foreign_key.table_schema,
      foreign_key.table_name,
      foreign_key.constraint_name
    );
  END LOOP;

  FOR policy IN
    SELECT schemaname,
           tablename,
           policyname,
           permissive,
           roles,
           cmd,
           qual,
           with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = ANY(app_tables)
  LOOP
    saved_policies := saved_policies || jsonb_build_array(
      jsonb_build_object(
        'table_schema', policy.schemaname,
        'table_name', policy.tablename,
        'policy_name', policy.policyname,
        'permissive', policy.permissive,
        'roles', to_jsonb(policy.roles),
        'command', policy.cmd,
        'qual', policy.qual,
        'with_check', policy.with_check
      )
    );
    EXECUTE format(
      'DROP POLICY %I ON %I.%I',
      policy.policyname,
      policy.schemaname,
      policy.tablename
    );
  END LOOP;

  FOR uuid_column IN
    SELECT table_name, column_name, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = ANY(app_tables)
      AND udt_name = 'uuid'
  LOOP
    IF uuid_column.column_default IS NOT NULL THEN
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT',
        uuid_column.table_name,
        uuid_column.column_name
      );
    END IF;
    EXECUTE format(
      'ALTER TABLE public.%I ALTER COLUMN %I TYPE TEXT USING %I::text',
      uuid_column.table_name,
      uuid_column.column_name,
      uuid_column.column_name
    );
    IF uuid_column.column_default IS NOT NULL THEN
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT (%s)::text',
        uuid_column.table_name,
        uuid_column.column_name,
        uuid_column.column_default
      );
    END IF;
  END LOOP;

  FOR foreign_key IN
    SELECT value
    FROM jsonb_array_elements(saved_foreign_keys) AS saved(value)
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ADD CONSTRAINT %I %s',
      foreign_key.value->>'table_schema',
      foreign_key.value->>'table_name',
      foreign_key.value->>'constraint_name',
      foreign_key.value->>'definition'
    );
  END LOOP;

  FOR policy IN
    SELECT value
    FROM jsonb_array_elements(saved_policies) AS saved(value)
  LOOP
    SELECT string_agg(
      CASE
        WHEN lower(role.value) = 'public' THEN 'PUBLIC'
        ELSE quote_ident(role.value)
      END,
      ', '
    )
    INTO policy_roles
    FROM jsonb_array_elements_text(policy.value->'roles') AS role(value);

    policy_sql := format(
      'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s',
      policy.value->>'policy_name',
      policy.value->>'table_schema',
      policy.value->>'table_name',
      upper(policy.value->>'permissive'),
      upper(policy.value->>'command'),
      policy_roles
    );
    policy_expression := policy.value->>'qual';
    IF policy_expression IS NOT NULL THEN
      policy_expression := replace(
        policy_expression,
        'auth.uid() = user_id',
        'auth.uid()::text = user_id'
      );
      policy_expression := replace(
        policy_expression,
        'user_id = auth.uid()',
        'user_id = auth.uid()::text'
      );
      policy_sql := policy_sql || format(' USING (%s)', policy_expression);
    END IF;
    policy_expression := policy.value->>'with_check';
    IF policy_expression IS NOT NULL THEN
      policy_expression := replace(
        policy_expression,
        'auth.uid() = user_id',
        'auth.uid()::text = user_id'
      );
      policy_expression := replace(
        policy_expression,
        'user_id = auth.uid()',
        'user_id = auth.uid()::text'
      );
      policy_sql := policy_sql || format(' WITH CHECK (%s)', policy_expression);
    END IF;
    EXECUTE policy_sql;
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS public.users (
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
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS onboarding_data JSONB NOT NULL DEFAULT '{}'::jsonb;
UPDATE public.users SET onboarding_completed = TRUE WHERE onboarding_completed IS NULL;
ALTER TABLE public.users ALTER COLUMN onboarding_completed SET DEFAULT TRUE;
ALTER TABLE public.users ALTER COLUMN onboarding_completed SET NOT NULL;
ALTER TABLE public.users ALTER COLUMN city SET DEFAULT 'Kinshasa';

CREATE TABLE IF NOT EXISTS public.sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  auth_provider TEXT NOT NULL DEFAULT 'email',
  user_agent TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.sessions DROP CONSTRAINT IF EXISTS sessions_user_id_key;
CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON public.sessions(token_hash);

CREATE TABLE IF NOT EXISTS public.onboarding_documents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  content BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_onboarding_documents_user
  ON public.onboarding_documents(user_id);

CREATE TABLE IF NOT EXISTS public.auth_codes (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  purpose TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_auth_codes_subject
  ON public.auth_codes(subject, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS public.agencies (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS specialties JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS service_areas JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS property_types JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS availability_days JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS availability_from TEXT NOT NULL DEFAULT '08:00';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS availability_to TEXT NOT NULL DEFAULT '18:00';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS physical_address TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS registration_number TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS badge_document_id TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS badge_deferred BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.agencies ALTER COLUMN reactivity_score SET DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.properties (
  id TEXT PRIMARY KEY,
  ref_code TEXT UNIQUE NOT NULL,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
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
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS images_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS features_json JSONB NOT NULL DEFAULT '[]'::jsonb;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'properties' AND column_name = 'images'
  ) THEN
    EXECUTE 'UPDATE public.properties SET images_json = to_jsonb(images)
      WHERE images_json = ''[]''::jsonb AND cardinality(images) > 0';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'properties' AND column_name = 'features'
  ) THEN
    EXECUTE 'UPDATE public.properties SET features_json = to_jsonb(features)
      WHERE features_json = ''[]''::jsonb AND cardinality(features) > 0';
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_properties_city ON public.properties(city);
CREATE INDEX IF NOT EXISTS idx_properties_status ON public.properties(status);

CREATE TABLE IF NOT EXISTS public.stories (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  property_id TEXT REFERENCES public.properties(id) ON DELETE SET NULL,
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
CREATE INDEX IF NOT EXISTS idx_stories_expires ON public.stories(expires_at);

CREATE TABLE IF NOT EXISTS public.ad_campaigns (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,
  property_id TEXT REFERENCES public.properties(id) ON DELETE CASCADE,
  story_id TEXT REFERENCES public.stories(id) ON DELETE CASCADE,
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
ALTER TABLE public.ad_campaigns ADD COLUMN IF NOT EXISTS payment_operator TEXT;
ALTER TABLE public.ad_campaigns ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE public.ad_campaigns ALTER COLUMN payment_status SET DEFAULT 'pending';

CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  property_id TEXT REFERENCES public.properties(id) ON DELETE SET NULL,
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
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS provider_request_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_payments_user_created
  ON public.payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_status_created
  ON public.payments(status, created_at);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  payment_id TEXT NOT NULL UNIQUE REFERENCES public.payments(id),
  plan TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_expiry
  ON public.subscriptions(status, ends_at);

CREATE TABLE IF NOT EXISTS public.promotions (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  payment_id TEXT UNIQUE REFERENCES public.payments(id),
  subscription_id TEXT REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',
  duration_days INTEGER NOT NULL,
  ranking_weight NUMERIC(3, 1) NOT NULL DEFAULT 1.0,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((payment_id IS NULL) <> (subscription_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_promotions_one_premium_boost
  ON public.promotions(subscription_id) WHERE status = 'active' AND subscription_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_promotions_active_property
  ON public.promotions(property_id, ends_at) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.webhook_events (
  id TEXT PRIMARY KEY,
  payment_reference TEXT NOT NULL,
  event_type TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webhook_events_reference
  ON public.webhook_events(payment_reference, received_at DESC);

CREATE TABLE IF NOT EXISTS public.favorites (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS public.verification_requests (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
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
ALTER TABLE public.verification_requests ADD COLUMN IF NOT EXISTS id_document_name TEXT;
ALTER TABLE public.verification_requests ADD COLUMN IF NOT EXISTS registry_document_name TEXT;
ALTER TABLE public.verification_requests ADD COLUMN IF NOT EXISTS address_proof_name TEXT;
ALTER TABLE public.verification_requests
  ADD COLUMN IF NOT EXISTS subject_type TEXT NOT NULL DEFAULT 'agency';
ALTER TABLE public.verification_requests
  ADD COLUMN IF NOT EXISTS legal_name TEXT;
ALTER TABLE public.verification_requests
  ALTER COLUMN status SET DEFAULT 'pending_review';
UPDATE public.verification_requests SET status = 'pending_review' WHERE status = 'pending';
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'verification_requests' AND column_name = 'id_document_url'
  ) THEN
    EXECUTE 'UPDATE public.verification_requests SET id_document_name = id_document_url
      WHERE COALESCE(id_document_name, '''') = ''''';
    EXECUTE 'ALTER TABLE public.verification_requests ALTER COLUMN id_document_url DROP NOT NULL';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'verification_requests' AND column_name = 'address_proof_url'
  ) THEN
    EXECUTE 'UPDATE public.verification_requests SET address_proof_name = address_proof_url
      WHERE COALESCE(address_proof_name, '''') = ''''';
    EXECUTE 'ALTER TABLE public.verification_requests ALTER COLUMN address_proof_url DROP NOT NULL';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'verification_requests' AND column_name = 'registry_document_url'
  ) THEN
    EXECUTE 'UPDATE public.verification_requests SET registry_document_name = registry_document_url
      WHERE registry_document_name IS NULL';
  END IF;
END $$;
UPDATE public.verification_requests SET id_document_name = '' WHERE id_document_name IS NULL;
UPDATE public.verification_requests SET address_proof_name = '' WHERE address_proof_name IS NULL;
ALTER TABLE public.verification_requests ALTER COLUMN id_document_name SET NOT NULL;
ALTER TABLE public.verification_requests ALTER COLUMN address_proof_name SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.verification_documents (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_id TEXT REFERENCES public.verification_requests(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  content BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_verification_documents_request
  ON public.verification_documents(request_id);
CREATE INDEX IF NOT EXISTS idx_verification_documents_owner
  ON public.verification_documents(owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.reports (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  reporter_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS reporter_name TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.agency_reviews (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  reviewer_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL,
  comment TEXT NOT NULL,
  verified_whatsapp_contact BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.agency_reviews
  ADD COLUMN IF NOT EXISTS reviewer_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.agency_reviews
  ALTER COLUMN verified_whatsapp_contact SET DEFAULT FALSE;
UPDATE public.agency_reviews
  SET verified_whatsapp_contact = FALSE
  WHERE reviewer_user_id IS NULL AND verified_whatsapp_contact = TRUE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_agency_reviews_reviewer
  ON public.agency_reviews(agency_id, reviewer_user_id)
  WHERE reviewer_user_id IS NOT NULL;
UPDATE public.agencies a
  SET reactivity_score = COALESCE(
    (SELECT AVG(r.rating)::float FROM public.agency_reviews r WHERE r.agency_id = a.id),
    0
  );

CREATE TABLE IF NOT EXISTS public.analytics_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  property_id TEXT,
  story_id TEXT,
  campaign_id TEXT,
  agency_id TEXT,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.analytics_events
  ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_analytics_property
  ON public.analytics_events(property_id, event_type);
CREATE INDEX IF NOT EXISTS idx_analytics_created
  ON public.analytics_events(created_at DESC);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active properties" ON public.properties;
CREATE POLICY "Public read active properties" ON public.properties
  FOR SELECT USING (status = 'active');
DROP POLICY IF EXISTS "Public read active stories" ON public.stories;
CREATE POLICY "Public read active stories" ON public.stories
  FOR SELECT USING (expires_at > NOW());
DROP POLICY IF EXISTS "Public read agencies" ON public.agencies;
CREATE POLICY "Public read agencies" ON public.agencies
  FOR SELECT USING (is_suspended = FALSE);
DROP POLICY IF EXISTS "Users manage own favorites" ON public.favorites;
CREATE POLICY "Users manage own favorites" ON public.favorites
  FOR ALL USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);
DROP POLICY IF EXISTS "Anyone can log analytics events" ON public.analytics_events;
DROP POLICY IF EXISTS "Anyone can create reports" ON public.reports;
