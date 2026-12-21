import { describe, expect, it } from "vitest";
import { buildWelcomeEmail } from "./app-emails";
import { DEFAULT_SITE_SETTINGS } from "./site-settings";

describe("mail de bienvenue", () => {
  it("accueille un chercheur de logement par son prénom", () => {
    const mail = buildWelcomeEmail({ fullName: "Grace Kahindo", role: "client" }, DEFAULT_SITE_SETTINGS);
    expect(mail.subject).toBe("Bienvenue sur ActuHome, Grace !");
    expect(mail.html).toContain("Découvrir les annonces");
    expect(mail.html).toContain("https://actuhome.com/email/actuhome-logo-v2.png");
    expect(mail.html).toContain("ne versez jamais d&#39;argent");
    expect(mail.text).toContain("1. Recherchez");
  });

  it("guide un vendeur vers sa première annonce", () => {
    const mail = buildWelcomeEmail({ fullName: "Immo Pro", role: "agency" }, DEFAULT_SITE_SETTINGS);
    expect(mail.html).toContain("Publier ma première annonce");
    expect(mail.html).toContain("/publier");
    expect(mail.text).toContain("espace vendeur est prêt");
  });

  it("échappe le nom saisi par l'utilisateur", () => {
    const mail = buildWelcomeEmail({ fullName: "<b>Jo</b>", role: "client" }, DEFAULT_SITE_SETTINGS);
    expect(mail.html).not.toContain("<b>Jo</b>");
  });
});
