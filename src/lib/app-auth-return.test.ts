import { describe, expect, it } from "vitest";
import { appAuthReturnResponse } from "./app-auth-return";

describe("appAuthReturnResponse", () => {
  it("renvoie vers l'application ActuHome avec le code et la page suivante", async () => {
    const res = appAuthReturnResponse({ code: "abc_123", next: "/vendeur" });
    const html = await res.text();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(html).toContain(
      "intent://auth?code=abc_123&amp;next=%2Fvendeur#Intent;scheme=actuhome;package=com.actuhome.app;end"
    );
    expect(html).toContain("Connexion réussie");
  });

  it("transmet une erreur sans code", async () => {
    const html = await appAuthReturnResponse({ error: "google_oauth" }).text();
    expect(html).toContain("intent://auth?error=google_oauth#Intent");
    expect(html).not.toContain("code=");
    expect(html).toContain("Connexion Google interrompue");
  });

  it("n'injecte pas de HTML via les paramètres", async () => {
    const html = await appAuthReturnResponse({ code: '"><script>alert(1)</script>', next: "/" }).text();
    expect(html).not.toContain("<script>alert(1)</script>");
  });
});
