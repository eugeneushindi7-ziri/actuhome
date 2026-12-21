import { describe, expect, it } from "vitest";
import { analyzeDeliverability } from "./email-deliverability";

const clean = {
  subject: "{prenom}, une nouveauté pour vos annonces",
  preheader: "Publiez plus vite depuis votre téléphone.",
  headline: "Bonjour {prenom}",
  body:
    "Nous avons simplifié la publication d'une annonce sur ActuHome.\n\nVous pouvez désormais ajouter vos photos et votre vidéo en une seule étape, même avec une connexion lente. Vos brouillons sont gardés automatiquement.\n\nMerci de votre confiance.",
  ctaUrl: "/publier",
};

describe("analyzeDeliverability", () => {
  it("note très bien un e-mail sobre et personnalisé", () => {
    const report = analyzeDeliverability(clean);
    expect(report.grade).toBe("excellent");
    expect(report.issues).toEqual([]);
    expect(report.score).toBe(100);
  });

  it("repère un objet criard (majuscules, !!, %)", () => {
    const report = analyzeDeliverability({ ...clean, subject: "PROMO -50% SUR LE BADGE !!" });
    const ids = report.issues.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["subject_caps", "subject_bangs", "subject_money"]));
    expect(report.grade).toBe("risky");
  });

  it("repère les expressions de spam, même avec accents", () => {
    const report = analyzeDeliverability({ ...clean, body: `${clean.body}\n\nOffre limitée, c'est GRATUIT, dernière chance !` });
    const issue = report.issues.find((i) => i.id === "spam_words");
    expect(issue?.level).toBe("high");
    expect(issue?.message).toContain("gratuit");
  });

  it("ne confond pas un mot qui contient une expression (cashback ≠ cash)", () => {
    const report = analyzeDeliverability({ ...clean, body: `${clean.body} Le cashback arrive bientôt.` });
    expect(report.issues.find((i) => i.id === "spam_words")).toBeUndefined();
  });

  it("signale message court, image dominante et lien raccourci", () => {
    const report = analyzeDeliverability({
      ...clean,
      body: "Voir https://bit.ly/abc",
      imageUrl: "https://example.com/a.jpg",
    });
    const ids = report.issues.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["body_short", "image_ratio", "shortener"]));
    expect(report.issues[0].level).toBe("high");
  });

  it("conseille la personnalisation et le texte d'aperçu", () => {
    const report = analyzeDeliverability({ ...clean, subject: "Une nouveauté", headline: "Bonjour", preheader: "" });
    const ids = report.issues.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["no_personalization", "no_preheader"]));
    expect(report.grade).toBe("excellent");
  });
});
