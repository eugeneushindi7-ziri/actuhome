import { serializeJsonLd } from "@/lib/seo/structured-data";

/** Données structurées schema.org, rendues côté serveur dans le HTML. */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
