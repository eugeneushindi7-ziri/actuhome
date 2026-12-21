import { afterEach, describe, expect, it, vi } from "vitest";
import { parseFeed, parsePageMeta, htmlToText } from "./feed-parser";
import {
  canonicalUrl,
  classifyByRules,
  detectPlace,
  extractNumbers,
  isPlaceMentioned,
  newsSlug,
  titleKey,
  titleSimilarity,
  unsupportedNumbers,
  urlHash,
} from "./classify";
import { isPathAllowed, parseRobots } from "./http";
import { parseSourceInput } from "./source-input";
import { buildSitemapEntries, renderSitemap } from "../seo/sitemap";

const RSS = `<?xml version="1.0"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Média test</title>
<item>
  <title><![CDATA[Kinshasa : le cadastre lance la numérisation des titres fonciers]]></title>
  <link>https://media.cd/2026/12/cadastre?utm_source=rss</link>
  <guid isPermaLink="false">123 at https://media.cd</guid>
  <pubDate>Tue, 15 Dec 2026 09:00:00 +0000</pubDate>
  <category><![CDATA[Économie]]></category>
  <description>&lt;p&gt;Le ministère des Affaires foncières a annoncé la numérisation de 35,3 millions de documents &amp;amp; titres.&lt;/p&gt;&lt;img src="/img/a.jpg"&gt;</description>
</item>
<item><title>Sans lien</title></item>
</channel></rss>`;

const ATOM = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Atom</title>
<entry><title>Goma : nouveau pont sur la route de Sake</title><link rel="alternate" href="https://atom.cd/pont"/>
<id>tag:atom.cd,2026:1</id><published>2026-12-14T08:00:00Z</published><summary>Les travaux du pont commencent.</summary></entry></feed>`;

describe("lecture des flux", () => {
  it("lit un flux RSS : titre, lien, date, extrait en texte brut, image absolue", () => {
    const [item, ...rest] = parseFeed(RSS, "https://media.cd/rss.xml");
    expect(rest).toHaveLength(0); // l'élément sans lien est ignoré
    expect(item.title).toBe("Kinshasa : le cadastre lance la numérisation des titres fonciers");
    expect(item.link).toBe("https://media.cd/2026/12/cadastre?utm_source=rss");
    expect(item.guid).toBe("123 at https://media.cd");
    expect(item.publishedAt).toBe("2026-12-15T09:00:00.000Z");
    expect(item.excerpt).toBe("Le ministère des Affaires foncières a annoncé la numérisation de 35,3 millions de documents & titres.");
    expect(item.imageUrl).toBe("https://media.cd/img/a.jpg");
    expect(item.categories).toEqual(["Économie"]);
  });

  it("lit un flux Atom", () => {
    const [item] = parseFeed(ATOM, "https://atom.cd/feed");
    expect(item).toMatchObject({ title: "Goma : nouveau pont sur la route de Sake", link: "https://atom.cd/pont", publishedAt: "2026-12-14T08:00:00.000Z" });
  });

  it("limite l'extrait (jamais l'article complet)", () => {
    const long = `<rss><channel><item><title>T</title><link>https://x.cd/a</link><description>${"mot ".repeat(1000)}</description></item></channel></rss>`;
    expect(parseFeed(long, "https://x.cd")[0].excerpt.length).toBeLessThanOrEqual(700);
  });

  it("lit les métadonnées publiques d'une page", () => {
    const meta = parsePageMeta(
      `<html><head><meta property="og:title" content="Titre &amp; sous-titre"><meta content="Résumé" name="description"><meta property="og:image" content="/i.jpg"></head></html>`,
      "https://site.cd/article"
    );
    expect(meta).toEqual({ title: "Titre & sous-titre", description: "Résumé", imageUrl: "https://site.cd/i.jpg", publishedAt: null });
    expect(htmlToText("<p>a&nbsp;b</p><script>x()</script>")).toBe("a b");
  });
});

describe("tri par règles", () => {
  it("repère un article immobilier en RDC et sa catégorie", () => {
    const r = classifyByRules("Kinshasa : le cadastre lance la numérisation des titres fonciers", "Le ministère des Affaires foncières…");
    expect(r.category).toBe("foncier");
    expect(r.score).toBeGreaterThan(0.5);
    expect(r.inDrc).toBe(true);
    expect(r.city).toBe("Kinshasa");
  });

  it("donne 0 à un article sans rapport", () => {
    const r = classifyByRules("Les Léopards battent le Maroc 2-1", "Match de football à Kinshasa.");
    expect(r.score).toBe(0);
    expect(r.category).toBeNull();
  });

  it("ne déduit jamais un lieu absent du texte", () => {
    expect(detectPlace("Goma : un nouveau pont")).toEqual({ city: "Goma", province: null });
    expect(detectPlace("Le Nord-Kivu et Goma")).toEqual({ city: "Goma", province: "Nord-Kivu" });
    expect(isPlaceMentioned("Bukavu", "Travaux à Goma")).toBe(false);
  });
});

describe("doublons", () => {
  it("normalise les adresses (suivi, www, fragment)", () => {
    expect(canonicalUrl("http://www.media.cd/a/?utm_source=x&id=2#top")).toBe("https://media.cd/a/?id=2");
    expect(urlHash("https://media.cd/a?utm_medium=rss")).toBe(urlHash("https://www.media.cd/a"));
  });

  it("reconnaît le même sujet repris par deux médias", () => {
    const a = "Kinshasa : le cadastre lance la numérisation des titres fonciers";
    const b = "RDC : à Kinshasa, le cadastre lance la numérisation des titres fonciers";
    expect(titleSimilarity(a, b)).toBeGreaterThanOrEqual(0.72);
    expect(titleSimilarity(a, "Goma : un nouveau pont sur la route de Sake")).toBeLessThan(0.2);
    expect(titleKey("Le Cadastre, à Kinshasa")).toBe("cadastre kinshasa");
  });

  it("crée une adresse lisible et unique", () => {
    expect(newsSlug("Kinshasa : le cadastre numérise !", "abcd1234-0000-4000-8000-000000000000")).toBe("kinshasa-le-cadastre-numerise-abcd1234");
  });
});

describe("garde-fous contre l'invention", () => {
  it("lit les nombres écrits à la française", () => {
    expect(extractNumbers("35,3 millions USD, 4.178 ménages et 75 ouvrages en 2026")).toEqual(["35.3", "4178", "75", "2026"]);
  });

  it("signale un chiffre du résumé absent de la source", () => {
    const source = "L'ANSER a mobilisé 35,3 millions USD pour 75 ouvrages.";
    expect(unsupportedNumbers("35,3 millions USD et 75 ouvrages", source)).toEqual([]);
    expect(unsupportedNumbers("40 millions USD", source)).toEqual(["40"]);
  });
});

describe("robots.txt", () => {
  const rules = parseRobots(`User-agent: *\nDisallow: /admin\nAllow: /admin/public\n\nUser-agent: GPTBot\nDisallow: /`);
  it("applique le groupe « * » à ActuHomeBot, avec la règle la plus précise", () => {
    expect(isPathAllowed(rules, "/actualites/a")).toBe(true);
    expect(isPathAllowed(rules, "/admin/x")).toBe(false);
    expect(isPathAllowed(rules, "/admin/public/y")).toBe(true);
  });
  it("respecte un groupe qui vise ActuHomeBot", () => {
    const named = parseRobots(`User-agent: *\nDisallow:\n\nUser-agent: ActuHomeBot\nDisallow: /`);
    expect(isPathAllowed(named, "/rss.xml")).toBe(false);
  });
});

describe("validation des sources", () => {
  it("accepte une source RSS complète", () => {
    const r = parseSourceInput({ name: "Média", kind: "rss", url: "https://media.cd/rss.xml" }, false);
    expect(r.ok).toBe(true);
  });
  it("refuse une adresse invalide, un motif cassé, ou l'auto-publication sans confiance", () => {
    expect(parseSourceInput({ name: "M", kind: "rss", url: "ftp://x" }, false).ok).toBe(false);
    expect(parseSourceInput({ name: "Média", kind: "html", url: "https://a.cd", linkPattern: "([" }, false).ok).toBe(false);
    expect(parseSourceInput({ name: "Média", kind: "html", url: "https://a.cd" }, false).ok).toBe(false);
    expect(parseSourceInput({ autoPublish: true, trusted: false }, true).ok).toBe(false);
  });
});

describe("plan du site", () => {
  it("ajoute la page Actualités et les articles indexables", () => {
    const xml = renderSitemap(buildSitemapEntries([], [], [{ slug: "cadastre-abc", updatedAt: "2026-12-16T10:00:00.000Z" }]));
    expect(xml).toContain("<loc>https://actuhome.com/actualites</loc><lastmod>2026-12-16T10:00:00.000Z</lastmod>");
    expect(xml).toContain("<loc>https://actuhome.com/actualites/cadastre-abc</loc>");
  });
});

describe("analyse par l'IA (réponse simulée)", () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock("@anthropic-ai/sdk");
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  async function analyzeWith(parsed: Record<string, unknown>, stop = "end_turn") {
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    vi.doMock("@anthropic-ai/sdk", () => ({
      default: class {
        beta = { messages: { parse: async () => ({ stop_reason: stop, parsed_output: parsed }) } };
      },
    }));
    const { analyzeArticle } = await import("./ai");
    return analyzeArticle({
      title: "Goma : l'ANSER mobilise 35,3 millions USD pour l'électrification",
      excerpt: "75 ouvrages lancés au Nord-Kivu.",
      sourceName: "Test",
    });
  }

  const base = {
    relevant: true,
    relevance_score: 0.9,
    relevance_reason: "Infrastructures urbaines",
    category: "infrastructures",
    title: "Goma : 35,3 millions USD pour l'électrification",
    summary: "L'ANSER mobilise 35,3 millions USD ; 75 ouvrages sont lancés au Nord-Kivu.",
    city: "Goma",
    province: "Nord-Kivu",
    topics: ["électricité"],
  };

  it("garde un résumé fidèle sans avertissement", async () => {
    const r = await analyzeWith(base);
    expect(r.warnings).toEqual([]);
    expect(r.city).toBe("Goma");
  });

  it("signale un chiffre inventé et retire un lieu non cité", async () => {
    const r = await analyzeWith({ ...base, summary: "50 millions USD investis.", city: "Bukavu" });
    expect(r.warnings.join(" ")).toMatch(/Chiffres absents de la source : 50/);
    expect(r.city).toBeNull();
  });

  it("traite un refus du modèle comme une erreur", async () => {
    await expect(analyzeWith(base, "refusal")).rejects.toThrow(/refusée/);
  });
});

describe("nettoyage des extraits WordPress", () => {
  it("retire la mention « appeared first on » / « est apparu en premier sur »", async () => {
    const { stripFeedFooter } = await import("./feed-parser");
    expect(stripFeedFooter("Le gouvernement lance 145 écoles. The post Kananga: travaux appeared first on BETO .")).toBe("Le gouvernement lance 145 écoles.");
    expect(stripFeedFooter("Un atelier national. L’article Forêt : alertes est apparu en premier sur environews-rdc.net .")).toBe("Un atelier national.");
    expect(stripFeedFooter("Texte normal sans mention.")).toBe("Texte normal sans mention.");
  });
});

describe("garde-fou phrase par phrase", () => {
  it("retire une phrase d'interprétation absente de la source (cas réel observé)", async () => {
    const { unsupportedSentences } = await import("./classify");
    const source =
      "Électrification en RDC : 35,3 millions USD mobilisés par l'ANSER, 75 ouvrages lancés et 4.178 ménages déjà raccordés. L'accès à l'électricité dans les zones rurales et périurbaines de la RD Congo pourrait connaître une nouvelle accélération.";
    const summary =
      "L'ANSER a mobilisé 35,3 millions USD pour l'électrification rurale et périurbaine en RDC. 75 ouvrages ont été lancés et 4 178 ménages sont raccordés. Cette initiative vise à améliorer les conditions de vie et le développement économique des populations concernées.";
    expect(unsupportedSentences(summary, source)).toEqual([
      "Cette initiative vise à améliorer les conditions de vie et le développement économique des populations concernées.",
    ]);
  });
});

describe("analyse par Groq (réponse simulée)", () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const input = {
    title: "Goma : l'ANSER mobilise 35,3 millions USD pour l'électrification",
    excerpt: "75 ouvrages lancés au Nord-Kivu pour raccorder les ménages de Goma.",
    sourceName: "Test",
  };

  function stubGroq(status: number, content: unknown, headers: Record<string, string> = {}) {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "gsk_test");
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), { status, headers });
    });
    return calls;
  }

  it("appelle Groq en JSON et applique les garde-fous", async () => {
    const calls = stubGroq(200, {
      relevant: true,
      relevance_score: 0.85,
      relevance_reason: "Infrastructures",
      category: "infrastructures",
      title: "Goma : 35,3 millions USD pour l'électrification",
      summary: "L'ANSER mobilise 35,3 millions USD pour l'électrification à Goma. 75 ouvrages sont lancés au Nord-Kivu pour raccorder les ménages. Le projet s'inscrit dans une stratégie nationale ambitieuse de modernisation durable.",
      city: "Goma",
      province: "Nord-Kivu",
      topics: ["électricité"],
    });
    const { analyzeArticle, newsAiProvider } = await import("./ai");
    expect(newsAiProvider()).toBe("groq");
    const r = await analyzeArticle(input);
    expect(calls[0].url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(calls[0].body.model).toBe("openai/gpt-oss-120b");
    expect(calls[0].body.response_format).toEqual({ type: "json_object" });
    expect(r.summary).not.toMatch(/stratégie nationale/);
    expect(r.warnings.join(" ")).toMatch(/Phrase\(s\) retirée\(s\)/);
    expect(r.city).toBe("Goma");
  });

  it("signale un quota atteint (429) par une erreur dédiée", async () => {
    stubGroq(429, {}, { "retry-after": "30" });
    const { analyzeArticle, NewsAiRateLimitError } = await import("./ai");
    await expect(analyzeArticle(input)).rejects.toBeInstanceOf(NewsAiRateLimitError);
  });

  it("rejette une réponse incomplète", async () => {
    stubGroq(200, { relevant: true });
    const { analyzeArticle } = await import("./ai");
    await expect(analyzeArticle(input)).rejects.toThrow(/incomplète/);
  });
});

describe("finitions des résultats de l'IA", () => {
  it("rétablit l'orthographe officielle des lieux et signale un résumé incomplet", async () => {
    const { checkAnalysis } = await import("./ai");
    const r = checkAnalysis(
      {
        relevant: true, relevance_score: 0.9, relevance_reason: "x", category: "construction",
        title: "Bukavu : un immeuble s'effondre",
        summary: "Un immeuble de cinq niveaux en construction s'est effondré à Bukavu dans le…",
        city: "Bukavu", province: "Sud\u2011Kivu", topics: [],
      },
      { title: "Bukavu : un immeuble de cinq niveaux s'effondre en construction", excerpt: "Au Sud-Kivu, à Bukavu, chantier." }
    );
    expect(r.province).toBe("Sud-Kivu");
    expect(r.warnings.join(" ")).toMatch(/incomplet/);
  });
});

describe("publication sans intervention humaine", () => {
  const goodAnalysis = {
    relevant: true, relevanceScore: 0.9, relevanceReason: "", category: "foncier" as const,
    title: "t", summary: "s".repeat(100), city: null, province: null, topics: [], warnings: [] as string[],
  };
  const plainSource = { trusted: false, autoPublish: false, drcFocused: true };

  it("publie seule si la validation par l'IA est activée et que tout est conforme", async () => {
    const { decideStatus } = await import("./collector");
    const on = { aiAutoValidate: true };
    expect(decideStatus({ source: plainSource, settings: on, analysis: goodAnalysis, inDrc: true, summaryOk: true })).toEqual({ status: "published", auto: true });
    // Un seul garde-fou déclenché, ou une pertinence moyenne : l'article attend une validation humaine.
    expect(decideStatus({ source: plainSource, settings: on, analysis: { ...goodAnalysis, warnings: ["x"] }, inDrc: true, summaryOk: true }).status).toBe("pending");
    expect(decideStatus({ source: plainSource, settings: on, analysis: { ...goodAnalysis, relevanceScore: 0.7 }, inDrc: true, summaryOk: true }).status).toBe("pending");
    expect(decideStatus({ source: plainSource, settings: on, analysis: goodAnalysis, inDrc: true, summaryOk: false }).status).toBe("pending");
    expect(decideStatus({ source: { ...plainSource, drcFocused: false }, settings: on, analysis: goodAnalysis, inDrc: false, summaryOk: true }).status).toBe("pending");
    expect(decideStatus({ source: plainSource, settings: on, analysis: null, inDrc: true, summaryOk: true }).status).toBe("pending");
  });

  it("sans le réglage, seule une source fiable en publication automatique le permet", async () => {
    const { decideStatus } = await import("./collector");
    const off = { aiAutoValidate: false };
    expect(decideStatus({ source: plainSource, settings: off, analysis: goodAnalysis, inDrc: true, summaryOk: true }).status).toBe("pending");
    expect(decideStatus({ source: { trusted: true, autoPublish: true, drcFocused: true }, settings: off, analysis: goodAnalysis, inDrc: true, summaryOk: true }).status).toBe("published");
  });
});

describe("copie des images", () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.doUnmock("@vercel/blob");
  });

  async function copyWith(contentType: string, bytes: number) {
    vi.resetModules();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test");
    const puts: string[] = [];
    vi.doMock("@vercel/blob", () => ({
      put: async (path: string) => {
        puts.push(path);
        return { url: `https://store.public.blob.vercel-storage.com/${path}` };
      },
    }));
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": contentType } }));
    const { copyNewsImage } = await import("./images");
    return { url: await copyNewsImage("abc", "https://media.cd/photo.jpg"), puts };
  }

  it("copie une image valide dans le dossier news/", async () => {
    const r = await copyWith("image/jpeg", 1000);
    expect(r.puts).toEqual(["news/abc.jpg"]);
    expect(r.url).toMatch(/^https:\/\/store\.public\.blob/);
  });
  it("refuse un fichier qui n'est pas une image, ou trop lourd", async () => {
    expect((await copyWith("text/html", 1000)).url).toBeNull();
    expect((await copyWith("image/png", 3_000_000)).url).toBeNull();
  });
});
