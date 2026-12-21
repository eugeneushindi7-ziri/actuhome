import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";
import { ActuHomeDatabase, createInitialSeedData } from "@/lib/seed-data";
import {
  AdCampaign,
  Agency,
  AgencyReview,
  Property,
  PropertyReport,
  PropertyStatus,
  Story,
  UserProfile,
  UserSessionInfo,
  VerificationRequest,
} from "@/types/actuhome";

const DATA_DIR = path.join(process.cwd(), "data");
const SQLITE_PATH = path.join(DATA_DIR, "actuhome.db");

function getDatabaseSyncCtor(): typeof DatabaseSyncType {
  const mod = process.getBuiltinModule?.("node:sqlite") as
    | { DatabaseSync: typeof DatabaseSyncType }
    | undefined;
  if (!mod?.DatabaseSync) {
    throw new Error("Module natif node:sqlite indisponible sur cette version de Node.js.");
  }
  return mod.DatabaseSync;
}

const globalForSqlite = globalThis as unknown as {
  __actuhomeSqlite?: DatabaseSyncType;
};

function initializeSchema(db: DatabaseSyncType) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      avatar_url TEXT NOT NULL,
      phone_whatsapp TEXT NOT NULL DEFAULT '',
      whatsapp_verified INTEGER NOT NULL DEFAULT 0,
      auth_provider TEXT NOT NULL DEFAULT 'email',
      google_sub TEXT,
      email_verified INTEGER NOT NULL DEFAULT 0,
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'client',
      city TEXT NOT NULL DEFAULT 'Kinshasa',
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      auth_provider TEXT NOT NULL DEFAULT 'email',
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);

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
      is_verified INTEGER NOT NULL DEFAULT 0,
      verification_status TEXT NOT NULL DEFAULT 'none',
      reactivity_score REAL NOT NULL DEFAULT 4.8,
      response_time_label TEXT NOT NULL DEFAULT '< 15 min',
      is_suspended INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      ref_code TEXT UNIQUE NOT NULL,
      agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      transaction_type TEXT NOT NULL,
      property_type TEXT NOT NULL,
      price INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      price_period TEXT NOT NULL DEFAULT 'total',
      surface_m2 INTEGER NOT NULL,
      rooms INTEGER NOT NULL DEFAULT 1,
      bedrooms INTEGER NOT NULL DEFAULT 0,
      bathrooms INTEGER NOT NULL DEFAULT 1,
      city TEXT NOT NULL,
      neighborhood TEXT NOT NULL,
      address_hint TEXT,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      images_json TEXT NOT NULL DEFAULT '[]',
      video_url TEXT,
      reel_caption TEXT,
      features_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active',
      is_sponsored INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      whatsapp_clicks_count INTEGER NOT NULL DEFAULT 0,
      favorites_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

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
      is_sponsored INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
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
      budget_amount INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      payment_operator TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      impressions INTEGER NOT NULL DEFAULT 0,
      detail_clicks INTEGER NOT NULL DEFAULT 0,
      whatsapp_clicks INTEGER NOT NULL DEFAULT 0,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS favorites (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, property_id)
    );

    CREATE TABLE IF NOT EXISTS verification_requests (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      id_document_name TEXT NOT NULL,
      registry_document_name TEXT,
      address_proof_name TEXT NOT NULL,
      registration_number TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      rejection_reason TEXT,
      created_at TEXT NOT NULL,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      reporter_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agency_reviews (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      verified_whatsapp_contact INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      property_id TEXT,
      story_id TEXT,
      campaign_id TEXT,
      agency_id TEXT,
      source TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

function seedSqlite(db: DatabaseSyncType, seed: ActuHomeDatabase) {
  db.exec("BEGIN");
  try {
    const insertUser = db.prepare(`
      INSERT INTO users (id, email, full_name, avatar_url, phone_whatsapp, whatsapp_verified, auth_provider, email_verified, password_hash, role, city, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const u of seed.users) {
      insertUser.run(
        u.id,
        u.email.toLowerCase(),
        u.fullName,
        u.avatarUrl,
        u.phoneWhatsapp,
        u.whatsappVerified ? 1 : 0,
        u.authProvider ?? "email",
        u.whatsappVerified ? 1 : 0,
        u.passwordHash ?? null,
        u.role,
        u.city,
        u.createdAt
      );
    }

    const insertAgency = db.prepare(`
      INSERT INTO agencies (id, owner_id, name, slug, account_type, logo_url, cover_url, bio, city, neighborhood, whatsapp_number, is_verified, verification_status, reactivity_score, response_time_label, is_suspended, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of seed.agencies) {
      insertAgency.run(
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
        a.isVerified ? 1 : 0,
        a.verificationStatus,
        a.reactivityScore,
        a.responseTimeLabel,
        a.isSuspended ? 1 : 0,
        a.createdAt
      );
    }

    const insertProp = db.prepare(`
      INSERT INTO properties (id, ref_code, agency_id, title, description, transaction_type, property_type, price, currency, price_period, surface_m2, rooms, bedrooms, bathrooms, city, neighborhood, address_hint, latitude, longitude, images_json, video_url, reel_caption, features_json, status, is_sponsored, views_count, whatsapp_clicks_count, favorites_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of seed.properties) {
      insertProp.run(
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
        p.isSponsored ? 1 : 0,
        p.viewsCount,
        p.whatsappClicksCount,
        p.favoritesCount,
        p.createdAt
      );
    }

    const insertStory = db.prepare(`
      INSERT INTO stories (id, agency_id, property_id, media_url, media_type, caption, tag, views_count, whatsapp_clicks_count, is_sponsored, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of seed.stories) {
      insertStory.run(
        s.id,
        s.agencyId,
        s.propertyId ?? null,
        s.mediaUrl,
        s.mediaType,
        s.caption,
        s.tag,
        s.viewsCount,
        s.whatsappClicksCount,
        s.isSponsored ? 1 : 0,
        s.expiresAt,
        s.createdAt
      );
    }

    const insertCamp = db.prepare(`
      INSERT INTO ad_campaigns (id, agency_id, target_type, property_id, story_id, objective, target_city, target_property_type, budget_tier, duration_days, budget_amount, payment_method, payment_operator, status, impressions, detail_clicks, whatsapp_clicks, starts_at, ends_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of seed.adCampaigns) {
      insertCamp.run(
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
        c.createdAt
      );
    }

    const insertVer = db.prepare(`
      INSERT INTO verification_requests (id, agency_id, id_document_name, registry_document_name, address_proof_name, registration_number, notes, status, rejection_reason, created_at, reviewed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const v of seed.verificationRequests) {
      insertVer.run(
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
        v.reviewedAt ?? null
      );
    }

    const insertRep = db.prepare(`
      INSERT INTO reports (id, property_id, agency_id, reporter_name, reason, details, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of seed.reports) {
      insertRep.run(
        r.id,
        r.propertyId,
        r.agencyId,
        r.reporterName,
        r.reason,
        r.details,
        r.status,
        r.createdAt
      );
    }

    const insertRev = db.prepare(`
      INSERT INTO agency_reviews (id, agency_id, author_name, rating, comment, verified_whatsapp_contact, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const rv of seed.reviews) {
      insertRev.run(
        rv.id,
        rv.agencyId,
        rv.authorName,
        rv.rating,
        rv.comment,
        rv.verifiedWhatsappContact ? 1 : 0,
        rv.createdAt
      );
    }

    const insertFav = db.prepare(`
      INSERT OR IGNORE INTO favorites (user_id, property_id, created_at)
      VALUES (?, ?, ?)
    `);
    const nowIso = new Date().toISOString();
    for (const propId of seed.favorites) {
      insertFav.run("usr-client-1", propId, nowIso);
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function getDb(): DatabaseSyncType {
  if (globalForSqlite.__actuhomeSqlite) {
    return globalForSqlite.__actuhomeSqlite;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const DatabaseSync = getDatabaseSyncCtor();
  const db = new DatabaseSync(SQLITE_PATH);
  initializeSchema(db);

  const row = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as {
    cnt: number;
  };
  if (row.cnt === 0) {
    seedSqlite(db, createInitialSeedData());
  }

  globalForSqlite.__actuhomeSqlite = db;
  return db;
}

type Row = Record<string, unknown>;

function mapUserRow(r: Row): UserProfile {
  return {
    id: String(r.id),
    email: String(r.email),
    fullName: String(r.full_name),
    avatarUrl: String(r.avatar_url),
    phoneWhatsapp: String(r.phone_whatsapp || ""),
    whatsappVerified: Boolean(r.whatsapp_verified),
    role: r.role as UserProfile["role"],
    city: String(r.city || "Kinshasa"),
    authProvider: (r.auth_provider as "email" | "google") || "email",
    googleSub: r.google_sub ? String(r.google_sub) : undefined,
    emailVerified: Boolean(r.email_verified),
    hasPassword: Boolean(r.password_hash),
    lastLoginAt: r.last_login_at ? String(r.last_login_at) : undefined,
    passwordHash: r.password_hash ? String(r.password_hash) : undefined,
    createdAt: String(r.created_at),
  };
}

function mapAgencyRow(r: Row): Agency {
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    name: String(r.name),
    slug: String(r.slug),
    accountType: r.account_type as Agency["accountType"],
    logoUrl: String(r.logo_url),
    coverUrl: String(r.cover_url),
    bio: String(r.bio),
    city: String(r.city),
    neighborhood: String(r.neighborhood),
    whatsappNumber: String(r.whatsapp_number),
    isVerified: Boolean(r.is_verified),
    verificationStatus: r.verification_status as Agency["verificationStatus"],
    reactivityScore: Number(r.reactivity_score),
    responseTimeLabel: String(r.response_time_label),
    isSuspended: Boolean(r.is_suspended),
    createdAt: String(r.created_at),
  };
}

function mapPropertyRow(r: Row): Property {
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
    images: JSON.parse(String(r.images_json || "[]")) as string[],
    videoUrl: r.video_url ? String(r.video_url) : undefined,
    reelCaption: r.reel_caption ? String(r.reel_caption) : undefined,
    features: JSON.parse(String(r.features_json || "[]")) as string[],
    status: r.status as PropertyStatus,
    isSponsored: Boolean(r.is_sponsored),
    viewsCount: Number(r.views_count),
    whatsappClicksCount: Number(r.whatsapp_clicks_count),
    favoritesCount: Number(r.favorites_count),
    createdAt: String(r.created_at),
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
    isSponsored: Boolean(r.is_sponsored),
    expiresAt: String(r.expires_at),
    createdAt: String(r.created_at),
  };
}

function mapCampaignRow(r: Row): AdCampaign {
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
    status: r.status as AdCampaign["status"],
    impressions: Number(r.impressions),
    detailClicks: Number(r.detail_clicks),
    whatsappClicks: Number(r.whatsapp_clicks),
    startsAt: String(r.starts_at),
    endsAt: String(r.ends_at),
    createdAt: String(r.created_at),
  };
}

function mapVerificationRow(r: Row): VerificationRequest {
  return {
    id: String(r.id),
    agencyId: String(r.agency_id),
    idDocumentName: String(r.id_document_name),
    registryDocumentName: r.registry_document_name
      ? String(r.registry_document_name)
      : undefined,
    addressProofName: String(r.address_proof_name),
    registrationNumber: r.registration_number
      ? String(r.registration_number)
      : undefined,
    notes: r.notes ? String(r.notes) : undefined,
    status: r.status as VerificationRequest["status"],
    rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    createdAt: String(r.created_at),
    reviewedAt: r.reviewed_at ? String(r.reviewed_at) : undefined,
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
    createdAt: String(r.created_at),
  };
}

function mapReviewRow(r: Row): AgencyReview {
  return {
    id: String(r.id),
    agencyId: String(r.agency_id),
    authorName: String(r.author_name),
    rating: Number(r.rating),
    comment: String(r.comment),
    verifiedWhatsappContact: Boolean(r.verified_whatsapp_contact),
    createdAt: String(r.created_at),
  };
}

export const sqliteRepo = {
  readFullSnapshot(sessionUserId?: string | null): ActuHomeDatabase {
    const db = getDb();
    const users = (db.prepare("SELECT * FROM users").all() as Row[]).map(mapUserRow);
    const agencies = (
      db.prepare("SELECT * FROM agencies ORDER BY created_at DESC").all() as Row[]
    ).map(mapAgencyRow);
    const properties = (
      db.prepare("SELECT * FROM properties ORDER BY created_at DESC").all() as Row[]
    ).map(mapPropertyRow);
    const stories = (
      db.prepare("SELECT * FROM stories ORDER BY created_at DESC").all() as Row[]
    ).map(mapStoryRow);
    const adCampaigns = (
      db.prepare("SELECT * FROM ad_campaigns ORDER BY created_at DESC").all() as Row[]
    ).map(mapCampaignRow);
    const verificationRequests = (
      db
        .prepare("SELECT * FROM verification_requests ORDER BY created_at DESC")
        .all() as Row[]
    ).map(mapVerificationRow);
    const reports = (
      db.prepare("SELECT * FROM reports ORDER BY created_at DESC").all() as Row[]
    ).map(mapReportRow);
    const reviews = (
      db.prepare("SELECT * FROM agency_reviews ORDER BY created_at DESC").all() as Row[]
    ).map(mapReviewRow);

    const favUserId = sessionUserId || "usr-client-1";
    const favorites = (
      db
        .prepare("SELECT property_id FROM favorites WHERE user_id = ?")
        .all(favUserId) as Row[]
    ).map((r) => String(r.property_id));

    return {
      users,
      agencies,
      properties,
      stories,
      adCampaigns,
      verificationRequests,
      reports,
      reviews,
      favorites,
    };
  },

  resetAll(): ActuHomeDatabase {
    const db = getDb();
    db.exec(`
      DELETE FROM analytics_events;
      DELETE FROM agency_reviews;
      DELETE FROM reports;
      DELETE FROM verification_requests;
      DELETE FROM favorites;
      DELETE FROM ad_campaigns;
      DELETE FROM stories;
      DELETE FROM properties;
      DELETE FROM agencies;
      DELETE FROM sessions;
      DELETE FROM users;
    `);
    seedSqlite(db, createInitialSeedData());
    return this.readFullSnapshot(null);
  },

  // --- USERS & AUTH ---
  findUserByEmail(email: string): UserProfile | null {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM users WHERE lower(email) = lower(?)")
      .get(email.trim()) as Row | undefined;
    return row ? mapUserRow(row) : null;
  },

  findUserById(id: string): UserProfile | null {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(id) as Row | undefined;
    return row ? mapUserRow(row) : null;
  },

  findAgencyByOwnerId(ownerId: string): Agency | null {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM agencies WHERE owner_id = ?")
      .get(ownerId) as Row | undefined;
    return row ? mapAgencyRow(row) : null;
  },

  insertUser(user: UserProfile) {
    const db = getDb();
    db.prepare(`
      INSERT INTO users (id, email, full_name, avatar_url, phone_whatsapp, whatsapp_verified, auth_provider, google_sub, email_verified, password_hash, role, city, last_login_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      user.id,
      user.email.toLowerCase(),
      user.fullName,
      user.avatarUrl,
      user.phoneWhatsapp,
      user.whatsappVerified ? 1 : 0,
      user.authProvider ?? "email",
      user.googleSub ?? null,
      user.emailVerified ? 1 : 0,
      user.passwordHash ?? null,
      user.role,
      user.city,
      user.lastLoginAt ?? new Date().toISOString(),
      user.createdAt
    );
  },

  linkGoogleToUser(
    userId: string,
    googleSub: string | undefined,
    avatarUrl?: string
  ) {
    const db = getDb();
    db.prepare(`
      UPDATE users
      SET google_sub = COALESCE(google_sub, ?),
          email_verified = 1,
          avatar_url = COALESCE(?, avatar_url),
          last_login_at = ?
      WHERE id = ?
    `).run(googleSub ?? null, avatarUrl ?? null, new Date().toISOString(), userId);
  },

  touchLastLogin(userId: string) {
    const db = getDb();
    db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      userId
    );
  },

  updateUserProfile(
    userId: string,
    patch: {
      fullName?: string;
      city?: string;
      phoneWhatsapp?: string;
      whatsappVerified?: boolean;
      role?: UserProfile["role"];
      passwordHash?: string;
    }
  ): UserProfile | null {
    const db = getDb();
    const current = this.findUserById(userId);
    if (!current) return null;

    db.prepare(`
      UPDATE users
      SET full_name = ?,
          city = ?,
          phone_whatsapp = ?,
          whatsapp_verified = ?,
          role = ?,
          password_hash = COALESCE(?, password_hash)
      WHERE id = ?
    `).run(
      patch.fullName ?? current.fullName,
      patch.city ?? current.city,
      patch.phoneWhatsapp ?? current.phoneWhatsapp,
      typeof patch.whatsappVerified === "boolean"
        ? patch.whatsappVerified
          ? 1
          : 0
        : current.whatsappVerified
        ? 1
        : 0,
      patch.role ?? current.role,
      patch.passwordHash ?? null,
      userId
    );
    return this.findUserById(userId);
  },

  // --- SESSIONS ---
  createSession(params: {
    userId: string;
    tokenHash: string;
    authProvider: "email" | "google";
    userAgent: string;
    expiresAt: string;
  }) {
    const db = getDb();
    const id = `sess-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    db.prepare(`
      INSERT INTO sessions (id, token_hash, user_id, auth_provider, user_agent, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.tokenHash,
      params.userId,
      params.authProvider,
      params.userAgent,
      params.expiresAt,
      new Date().toISOString()
    );
    return id;
  },

  findValidSessionUserId(tokenHash: string): string | null {
    const db = getDb();
    const row = db
      .prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?")
      .get(tokenHash) as { user_id: string; expires_at: string } | undefined;
    if (!row) return null;
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
      return null;
    }
    return row.user_id;
  },

  deleteSessionByTokenHash(tokenHash: string) {
    const db = getDb();
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
  },

  listUserSessions(userId: string, currentTokenHash: string): UserSessionInfo[] {
    const db = getDb();
    const rows = db
      .prepare(
        "SELECT id, token_hash, auth_provider, user_agent, expires_at, created_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC"
      )
      .all(userId) as Row[];

    const now = Date.now();
    return rows
      .filter((r) => new Date(String(r.expires_at)).getTime() > now)
      .map((r) => ({
        id: String(r.id),
        authProvider: (r.auth_provider as "email" | "google") || "email",
        userAgent: String(r.user_agent || "Navigateur web"),
        expiresAt: String(r.expires_at),
        createdAt: String(r.created_at),
        isCurrent: String(r.token_hash) === currentTokenHash,
      }));
  },

  revokeOtherSessions(userId: string, currentTokenHash: string) {
    const db = getDb();
    db.prepare(
      "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?"
    ).run(userId, currentTokenHash);
  },

  // --- FAVORITES ---
  toggleFavorite(userId: string, propertyId: string): string[] {
    const db = getDb();
    const exists = db
      .prepare(
        "SELECT 1 FROM favorites WHERE user_id = ? AND property_id = ?"
      )
      .get(userId, propertyId);

    if (exists) {
      db.prepare(
        "DELETE FROM favorites WHERE user_id = ? AND property_id = ?"
      ).run(userId, propertyId);
      db.prepare(
        "UPDATE properties SET favorites_count = MAX(0, favorites_count - 1) WHERE id = ?"
      ).run(propertyId);
    } else {
      db.prepare(
        "INSERT OR IGNORE INTO favorites (user_id, property_id, created_at) VALUES (?, ?, ?)"
      ).run(userId, propertyId, new Date().toISOString());
      db.prepare(
        "UPDATE properties SET favorites_count = favorites_count + 1 WHERE id = ?"
      ).run(propertyId);
    }

    return (
      db
        .prepare("SELECT property_id FROM favorites WHERE user_id = ?")
        .all(userId) as Row[]
    ).map((r) => String(r.property_id));
  },

  mergeGuestFavorites(userId: string, propertyIds: string[]) {
    if (!propertyIds || propertyIds.length === 0) return;
    const db = getDb();
    const stmt = db.prepare(
      "INSERT OR IGNORE INTO favorites (user_id, property_id, created_at) VALUES (?, ?, ?)"
    );
    const nowIso = new Date().toISOString();
    for (const pid of propertyIds) {
      const propExists = db
        .prepare("SELECT 1 FROM properties WHERE id = ?")
        .get(pid);
      if (propExists) {
        stmt.run(userId, pid, nowIso);
      }
    }
  },

  // --- AGENCIES ---
  insertAgency(a: Agency) {
    const db = getDb();
    db.prepare(`
      INSERT INTO agencies (id, owner_id, name, slug, account_type, logo_url, cover_url, bio, city, neighborhood, whatsapp_number, is_verified, verification_status, reactivity_score, response_time_label, is_suspended, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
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
      a.isVerified ? 1 : 0,
      a.verificationStatus,
      a.reactivityScore,
      a.responseTimeLabel,
      a.isSuspended ? 1 : 0,
      a.createdAt
    );
  },

  updateAgency(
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
  ): Agency | null {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM agencies WHERE id = ?")
      .get(id) as Row | undefined;
    if (!row) return null;
    const cur = mapAgencyRow(row);

    db.prepare(`
      UPDATE agencies
      SET name = ?, account_type = ?, city = ?, neighborhood = ?, whatsapp_number = ?, bio = ?, is_verified = ?, verification_status = ?, is_suspended = ?
      WHERE id = ?
    `).run(
      patch.name ?? cur.name,
      patch.accountType ?? cur.accountType,
      patch.city ?? cur.city,
      patch.neighborhood ?? cur.neighborhood,
      patch.whatsappNumber ?? cur.whatsappNumber,
      patch.bio ?? cur.bio,
      typeof patch.isVerified === "boolean"
        ? patch.isVerified
          ? 1
          : 0
        : cur.isVerified
        ? 1
        : 0,
      patch.verificationStatus ?? cur.verificationStatus,
      typeof patch.isSuspended === "boolean"
        ? patch.isSuspended
          ? 1
          : 0
        : cur.isSuspended
        ? 1
        : 0,
      id
    );

    if (patch.isSuspended) {
      db.prepare("UPDATE properties SET status = 'suspended' WHERE agency_id = ?").run(id);
    }

    const updated = db
      .prepare("SELECT * FROM agencies WHERE id = ?")
      .get(id) as Row;
    return mapAgencyRow(updated);
  },

  // --- PROPERTIES ---
  insertProperty(p: Property) {
    const db = getDb();
    db.prepare(`
      INSERT INTO properties (id, ref_code, agency_id, title, description, transaction_type, property_type, price, currency, price_period, surface_m2, rooms, bedrooms, bathrooms, city, neighborhood, address_hint, latitude, longitude, images_json, video_url, reel_caption, features_json, status, is_sponsored, views_count, whatsapp_clicks_count, favorites_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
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
      p.isSponsored ? 1 : 0,
      p.viewsCount,
      p.whatsappClicksCount,
      p.favoritesCount,
      p.createdAt
    );
  },

  findPropertyById(id: string): Property | null {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM properties WHERE id = ?")
      .get(id) as Row | undefined;
    return row ? mapPropertyRow(row) : null;
  },

  listProperties(): Property[] {
    const db = getDb();
    return (
      db.prepare("SELECT * FROM properties ORDER BY created_at DESC").all() as Row[]
    ).map(mapPropertyRow);
  },

  updateProperty(
    id: string,
    patch: { status?: PropertyStatus; isSponsored?: boolean }
  ): Property | null {
    const db = getDb();
    const cur = this.findPropertyById(id);
    if (!cur) return null;
    db.prepare(
      "UPDATE properties SET status = ?, is_sponsored = ? WHERE id = ?"
    ).run(
      patch.status ?? cur.status,
      typeof patch.isSponsored === "boolean"
        ? patch.isSponsored
          ? 1
          : 0
        : cur.isSponsored
        ? 1
        : 0,
      id
    );
    return this.findPropertyById(id);
  },

  // --- STORIES ---
  listActiveStories(): Story[] {
    const db = getDb();
    const nowIso = new Date().toISOString();
    return (
      db
        .prepare("SELECT * FROM stories WHERE expires_at > ? ORDER BY created_at DESC")
        .all(nowIso) as Row[]
    ).map(mapStoryRow);
  },

  insertStory(s: Story) {
    const db = getDb();
    db.prepare(`
      INSERT INTO stories (id, agency_id, property_id, media_url, media_type, caption, tag, views_count, whatsapp_clicks_count, is_sponsored, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      s.id,
      s.agencyId,
      s.propertyId ?? null,
      s.mediaUrl,
      s.mediaType,
      s.caption,
      s.tag,
      s.viewsCount,
      s.whatsappClicksCount,
      s.isSponsored ? 1 : 0,
      s.expiresAt,
      s.createdAt
    );
  },

  // --- CAMPAIGNS ---
  listCampaigns(): AdCampaign[] {
    const db = getDb();
    return (
      db
        .prepare("SELECT * FROM ad_campaigns ORDER BY created_at DESC")
        .all() as Row[]
    ).map(mapCampaignRow);
  },

  insertCampaign(c: AdCampaign) {
    const db = getDb();
    db.prepare(`
      INSERT INTO ad_campaigns (id, agency_id, target_type, property_id, story_id, objective, target_city, target_property_type, budget_tier, duration_days, budget_amount, payment_method, payment_operator, status, impressions, detail_clicks, whatsapp_clicks, starts_at, ends_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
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
      c.createdAt
    );
    if (c.targetType === "property" && c.propertyId) {
      db.prepare("UPDATE properties SET is_sponsored = 1 WHERE id = ?").run(
        c.propertyId
      );
    }
    if (c.targetType === "story" && c.storyId) {
      db.prepare("UPDATE stories SET is_sponsored = 1 WHERE id = ?").run(c.storyId);
    }
  },

  updateCampaignStatus(
    id: string,
    status: AdCampaign["status"]
  ): AdCampaign | null {
    const db = getDb();
    db.prepare("UPDATE ad_campaigns SET status = ? WHERE id = ?").run(status, id);
    const row = db
      .prepare("SELECT * FROM ad_campaigns WHERE id = ?")
      .get(id) as Row | undefined;
    return row ? mapCampaignRow(row) : null;
  },

  // --- VERIFICATIONS ---
  listVerifications(): VerificationRequest[] {
    const db = getDb();
    return (
      db
        .prepare("SELECT * FROM verification_requests ORDER BY created_at DESC")
        .all() as Row[]
    ).map(mapVerificationRow);
  },

  insertVerification(v: VerificationRequest) {
    const db = getDb();
    db.prepare(
      "DELETE FROM verification_requests WHERE agency_id = ? AND status = 'pending'"
    ).run(v.agencyId);
    db.prepare(`
      INSERT INTO verification_requests (id, agency_id, id_document_name, registry_document_name, address_proof_name, registration_number, notes, status, rejection_reason, created_at, reviewed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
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
      v.reviewedAt ?? null
    );
    db.prepare(
      "UPDATE agencies SET verification_status = 'pending' WHERE id = ?"
    ).run(v.agencyId);
  },

  moderateVerification(
    id: string,
    decision: "approved" | "rejected",
    rejectionReason?: string
  ): VerificationRequest | null {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM verification_requests WHERE id = ?")
      .get(id) as Row | undefined;
    if (!row) return null;

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE verification_requests
      SET status = ?, reviewed_at = ?, rejection_reason = ?
      WHERE id = ?
    `).run(decision, nowIso, rejectionReason ?? null, id);

    db.prepare(
      "UPDATE agencies SET verification_status = ?, is_verified = ? WHERE id = ?"
    ).run(decision, decision === "approved" ? 1 : 0, String(row.agency_id));

    const updated = db
      .prepare("SELECT * FROM verification_requests WHERE id = ?")
      .get(id) as Row;
    return mapVerificationRow(updated);
  },

  // --- REPORTS ---
  listReports(): PropertyReport[] {
    const db = getDb();
    return (
      db.prepare("SELECT * FROM reports ORDER BY created_at DESC").all() as Row[]
    ).map(mapReportRow);
  },

  insertReport(r: PropertyReport) {
    const db = getDb();
    db.prepare(`
      INSERT INTO reports (id, property_id, agency_id, reporter_name, reason, details, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      r.id,
      r.propertyId,
      r.agencyId,
      r.reporterName,
      r.reason,
      r.details,
      r.status,
      r.createdAt
    );
  },

  moderateReport(
    id: string,
    action: "dismiss" | "suspend_property" | "suspend_agency" | "revoke_badge"
  ) {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM reports WHERE id = ?")
      .get(id) as Row | undefined;
    if (!row) return;

    if (action === "dismiss") {
      db.prepare("UPDATE reports SET status = 'dismissed' WHERE id = ?").run(id);
      return;
    }

    db.prepare("UPDATE reports SET status = 'resolved' WHERE id = ?").run(id);
    if (action === "suspend_property") {
      db.prepare("UPDATE properties SET status = 'suspended' WHERE id = ?").run(
        String(row.property_id)
      );
    } else if (action === "suspend_agency") {
      db.prepare(
        "UPDATE agencies SET is_suspended = 1, is_verified = 0 WHERE id = ?"
      ).run(String(row.agency_id));
      db.prepare(
        "UPDATE properties SET status = 'suspended' WHERE agency_id = ?"
      ).run(String(row.agency_id));
    } else if (action === "revoke_badge") {
      db.prepare(
        "UPDATE agencies SET is_verified = 0, verification_status = 'rejected' WHERE id = ?"
      ).run(String(row.agency_id));
    }
  },

  // --- REVIEWS ---
  insertReview(rv: AgencyReview) {
    const db = getDb();
    db.prepare(`
      INSERT INTO agency_reviews (id, agency_id, author_name, rating, comment, verified_whatsapp_contact, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      rv.id,
      rv.agencyId,
      rv.authorName,
      rv.rating,
      rv.comment,
      rv.verifiedWhatsappContact ? 1 : 0,
      rv.createdAt
    );
    const avgRow = db
      .prepare(
        "SELECT AVG(rating) as avg_rating FROM agency_reviews WHERE agency_id = ?"
      )
      .get(rv.agencyId) as { avg_rating: number };
    if (avgRow?.avg_rating) {
      db.prepare("UPDATE agencies SET reactivity_score = ? WHERE id = ?").run(
        Number(avgRow.avg_rating.toFixed(2)),
        rv.agencyId
      );
    }
  },

  // --- ANALYTICS ---
  recordAnalyticsEvent(params: {
    eventType: string;
    propertyId?: string;
    storyId?: string;
    source?: string;
  }) {
    const db = getDb();
    const { eventType, propertyId, storyId, source } = params;

    db.prepare(`
      INSERT INTO analytics_events (id, event_type, property_id, story_id, source, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      `ev-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      eventType,
      propertyId ?? null,
      storyId ?? null,
      source ?? "feed",
      new Date().toISOString()
    );

    let updatedProperty: Property | null = null;
    let updatedStory: Story | null = null;

    if (propertyId) {
      if (
        eventType === "whatsapp_click" ||
        eventType === "story_whatsapp_click"
      ) {
        db.prepare(
          "UPDATE properties SET whatsapp_clicks_count = whatsapp_clicks_count + 1 WHERE id = ?"
        ).run(propertyId);
        db.prepare(
          "UPDATE ad_campaigns SET whatsapp_clicks = whatsapp_clicks + 1 WHERE property_id = ? AND status = 'active'"
        ).run(propertyId);
      } else if (
        eventType === "property_view" ||
        eventType === "detail_click" ||
        eventType === "reel_view"
      ) {
        db.prepare(
          "UPDATE properties SET views_count = views_count + 1 WHERE id = ?"
        ).run(propertyId);
        if (eventType === "detail_click") {
          db.prepare(
            "UPDATE ad_campaigns SET detail_clicks = detail_clicks + 1 WHERE property_id = ? AND status = 'active'"
          ).run(propertyId);
        } else {
          db.prepare(
            "UPDATE ad_campaigns SET impressions = impressions + 1 WHERE property_id = ? AND status = 'active'"
          ).run(propertyId);
        }
      }
      updatedProperty = this.findPropertyById(propertyId);
    }

    if (storyId) {
      if (eventType === "story_view") {
        db.prepare(
          "UPDATE stories SET views_count = views_count + 1 WHERE id = ?"
        ).run(storyId);
      } else if (
        eventType === "story_whatsapp_click" ||
        eventType === "whatsapp_click"
      ) {
        db.prepare(
          "UPDATE stories SET whatsapp_clicks_count = whatsapp_clicks_count + 1 WHERE id = ?"
        ).run(storyId);
        db.prepare(
          "UPDATE ad_campaigns SET whatsapp_clicks = whatsapp_clicks + 1 WHERE story_id = ? AND status = 'active'"
        ).run(storyId);
      }
      const stRow = db
        .prepare("SELECT * FROM stories WHERE id = ?")
        .get(storyId) as Row | undefined;
      updatedStory = stRow ? mapStoryRow(stRow) : null;
    }

    return { property: updatedProperty, story: updatedStory };
  },
};
