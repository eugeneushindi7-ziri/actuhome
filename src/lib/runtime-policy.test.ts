import { describe, expect, it } from "vitest";
import { assertSafeDatabaseTarget, isDemoDataEnabled } from "./runtime-policy";

describe("demo data safeguards", () => {
  const localDevelopment = {
    NODE_ENV: "development",
    ACTUHOME_SEED_DEMO_DATA: "true",
    DATABASE_URL: "postgresql://localhost:5432/actuhome",
  };

  it("allows explicit demo data only for a local development database", () => {
    expect(isDemoDataEnabled(localDevelopment)).toBe(true);
  });

  it("does not seed a production database even when the flag is set", () => {
    expect(
      isDemoDataEnabled({ ...localDevelopment, NODE_ENV: "production" })
    ).toBe(false);
  });

  it("does not seed a remote database from development", () => {
    expect(
      isDemoDataEnabled({
        ...localDevelopment,
        DATABASE_URL: "postgresql://db.example.com:5432/actuhome",
      })
    ).toBe(false);
  });

  it("requires the explicit opt-in flag", () => {
    expect(
      isDemoDataEnabled({
        ...localDevelopment,
        ACTUHOME_SEED_DEMO_DATA: "false",
      })
    ).toBe(false);
  });
});

describe("assertSafeDatabaseTarget", () => {
  const remote = "postgresql://u:p@ep-example.eu-central-1.aws.neon.tech/db?sslmode=require";
  it("blocks a remote database during local development", () => {
    expect(() => assertSafeDatabaseTarget({ NODE_ENV: "development", DATABASE_URL: remote })).toThrow(/distante/);
  });
  it("allows a local database in development", () => {
    expect(() =>
      assertSafeDatabaseTarget({ NODE_ENV: "development", DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/actuhome" })
    ).not.toThrow();
  });
  it("allows the remote database in production and on Vercel", () => {
    expect(() => assertSafeDatabaseTarget({ NODE_ENV: "production", DATABASE_URL: remote })).not.toThrow();
    expect(() => assertSafeDatabaseTarget({ NODE_ENV: "development", VERCEL: "1", DATABASE_URL: remote })).not.toThrow();
  });
  it("allows an explicit override", () => {
    expect(() =>
      assertSafeDatabaseTarget({ NODE_ENV: "development", ACTUHOME_ALLOW_REMOTE_DB: "true", DATABASE_URL: remote })
    ).not.toThrow();
  });
});
