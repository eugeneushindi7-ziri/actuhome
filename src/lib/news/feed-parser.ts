/**
 * Lecture des flux RSS 2.0 et Atom, sans dépendance. Ne garde que ce que l'éditeur publie lui-même
 * dans son flux : titre, lien, date, extrait, image. Le texte intégral n'est jamais conservé.
 */

export type FeedItem = {
  guid: string;
  title: string;
  link: string;
  publishedAt: string | null;
  /** Extrait en texte brut, limité (droits d'auteur : jamais l'article complet). */
  excerpt: string;
  imageUrl: string | null;
  categories: string[];
};

export const EXCERPT_MAX = 700;

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç",
  ecirc: "ê", ocirc: "ô", icirc: "î", ucirc: "û", acirc: "â", euml: "ë", iuml: "ï", laquo: "«", raquo: "»",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

function unwrapCdata(text: string): string {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

/** HTML → texte brut lisible. */
export function htmlToText(raw: string): string {
  // Certains flux encodent leur HTML (« &lt;p&gt; ») : on le décode d'abord pour pouvoir retirer les balises.
  const html = /&lt;\/?[a-z]/i.test(raw) ? decodeEntities(raw) : raw;
  return decodeEntities(
    html
      .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/(p|div|li|h\d)>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\[(?:…|&#8230;|\.\.\.)\]/g, "…")
    .replace(/\s+/g, " ")
    .trim();
}

/** Retire la mention automatique de WordPress en fin d'extrait (« The post … appeared first on … »). */
export function stripFeedFooter(text: string): string {
  return text
    .replace(/\s*(?:The post|L[’']article)\s.+?\s(?:appeared first on|est apparu en premier sur)\s.+$/i, "")
    .trim();
}

export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

function tag(block: string, name: string): string | null {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i");
  const m = block.match(re);
  return m ? unwrapCdata(m[1]).trim() : null;
}

function attr(block: string, tagName: string, attrName: string): string | null {
  const re = new RegExp(`<${tagName}\\b[^>]*\\b${attrName}=["']([^"']+)["']`, "i");
  return block.match(re)?.[1] ?? null;
}

function firstImageInHtml(html: string): string | null {
  const decoded = decodeEntities(unwrapCdata(html));
  return decoded.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1] ?? null;
}

function toIso(value: string | null): string | null {
  if (!value) return null;
  const d = new Date(value.trim());
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function absolute(url: string | null, base: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(decodeEntities(url.trim()), base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Lit un flux RSS ou Atom. `baseUrl` sert à rendre absolus les liens relatifs. */
export function parseFeed(xml: string, baseUrl: string): FeedItem[] {
  const isAtom = /<feed\b[^>]*xmlns=["']http:\/\/www\.w3\.org\/2005\/Atom/i.test(xml) && !/<item\b/i.test(xml);
  const blocks = xml.match(isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi) ?? [];
  const items: FeedItem[] = [];

  for (const block of blocks) {
    const title = htmlToText(tag(block, "title") ?? "");
    let link: string | null;
    if (isAtom) {
      link = block.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)?.[1] ?? attr(block, "link", "href");
    } else {
      link = tag(block, "link") ?? attr(block, "link", "href");
    }
    const url = absolute(link, baseUrl);
    if (!title || !url) continue;

    const rawBody =
      (isAtom ? tag(block, "summary") ?? tag(block, "content") : tag(block, "description")) ??
      tag(block, "content:encoded") ??
      "";
    // L'extrait ne doit pas répéter le titre (certains flux commencent la description par lui).
    let excerpt = stripFeedFooter(htmlToText(rawBody));
    if (excerpt.startsWith(title)) excerpt = excerpt.slice(title.length).trim();

    const image =
      attr(block, "media:content", "url") ??
      attr(block, "media:thumbnail", "url") ??
      (/<enclosure\b[^>]*type=["']image\//i.test(block) ? attr(block, "enclosure", "url") : null) ??
      firstImageInHtml(rawBody) ??
      firstImageInHtml(tag(block, "content:encoded") ?? "");

    const categories = [...block.matchAll(/<category\b[^>]*?(?:term=["']([^"']+)["'][^>]*\/?>|>([\s\S]*?)<\/category>)/gi)]
      .map((m) => htmlToText(unwrapCdata(m[1] ?? m[2] ?? "")))
      .filter(Boolean)
      .slice(0, 15);

    items.push({
      guid: htmlToText(tag(block, isAtom ? "id" : "guid") ?? "") || url,
      title: clip(title, 300),
      link: url,
      publishedAt: toIso(tag(block, "pubDate") ?? tag(block, "published") ?? tag(block, "updated") ?? tag(block, "dc:date")),
      excerpt: clip(excerpt, EXCERPT_MAX),
      imageUrl: absolute(image, url),
      categories,
    });
  }
  return items;
}

/** Métadonnées publiques d'une page (balises Open Graph / meta), comme pour un aperçu de lien. */
export type PageMeta = {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  publishedAt: string | null;
};

export function parsePageMeta(html: string, pageUrl: string): PageMeta {
  const head = html.slice(0, 200_000);
  const meta = (key: string) => {
    const re1 = new RegExp(`<meta\\b[^>]*(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`, "i");
    const re2 = new RegExp(`<meta\\b[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`, "i");
    const m = head.match(re1) ?? head.match(re2);
    return m ? decodeEntities(m[1]).trim() || null : null;
  };
  const titleTag = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return {
    title: meta("og:title") ?? (titleTag ? htmlToText(titleTag) : null),
    description: meta("og:description") ?? meta("description"),
    imageUrl: absolute(meta("og:image") ?? meta("twitter:image"), pageUrl),
    publishedAt: toIso(meta("article:published_time") ?? meta("og:article:published_time") ?? meta("date")),
  };
}
