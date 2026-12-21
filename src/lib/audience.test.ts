import { describe, expect, it } from "vitest";
import { classifySource, deviceOf, isBotUserAgent, pageGroup } from "./audience";

const ownHosts = ["actuhome.com", "actuhome.vercel.app"];

describe("classifySource", () => {
  it("reconnaît les moteurs de recherche", () => {
    expect(classifySource({ referrer: "https://www.google.cd/", ownHosts })).toEqual({ kind: "search", source: "Google" });
    expect(classifySource({ referrer: "https://www.bing.com/search?q=x", ownHosts })).toEqual({ kind: "search", source: "Bing" });
  });
  it("distingue les assistants IA de Google Search", () => {
    expect(classifySource({ referrer: "https://gemini.google.com/app", ownHosts }).kind).toBe("ai");
    expect(classifySource({ referrer: "https://chatgpt.com/", ownHosts })).toEqual({ kind: "ai", source: "ChatGPT" });
    expect(classifySource({ referrer: "https://www.perplexity.ai/search", ownHosts }).source).toBe("Perplexity");
  });
  it("donne la priorité au lien suivi utm_source", () => {
    expect(classifySource({ referrer: "https://www.google.com/", utmSource: "chatgpt.com", ownHosts }).source).toBe("ChatGPT");
    expect(classifySource({ utmSource: "Affiche-Goma", ownHosts })).toEqual({ kind: "campaign", source: "affiche-goma" });
    expect(classifySource({ utmSource: "<script>", ownHosts }).source).toBe("autre campagne");
  });
  it("classe accès direct, interne, application et autres sites", () => {
    expect(classifySource({ referrer: "", ownHosts }).kind).toBe("direct");
    expect(classifySource({ referrer: "https://www.actuhome.com/carte", ownHosts }).kind).toBe("internal");
    expect(classifySource({ referrer: "https://google.com", isApp: true, ownHosts }).kind).toBe("app");
    expect(classifySource({ referrer: "https://blog.exemple.cd/article", ownHosts })).toEqual({ kind: "referral", source: "blog.exemple.cd" });
    expect(classifySource({ referrer: "javascript:alert(1)", ownHosts }).kind).toBe("direct");
  });
});

describe("pageGroup", () => {
  it("regroupe les pages publiques et ignore les espaces privés", () => {
    expect(pageGroup("/")).toBe("Accueil");
    expect(pageGroup("/biens/abc")).toBe("Fiches annonces");
    expect(pageGroup("/agences/x?tab=1")).toBe("Profils vendeurs");
    expect(pageGroup("/admin")).toBeNull();
    expect(pageGroup("/profil")).toBeNull();
  });
});

describe("appareil et robots", () => {
  it("détecte mobile et robots", () => {
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14) Mobile")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0)")).toBe("ordinateur");
    expect(isBotUserAgent("Googlebot/2.1")).toBe(true);
    expect(isBotUserAgent("")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/130")).toBe(false);
  });
});
