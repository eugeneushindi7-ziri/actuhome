import type { Metadata } from "next";
import { CategoryPage, categoryMetadata } from "@/components/seo/listing-routes";

// Comme les annonces : mise en cache, régénérée au plus toutes les 5 minutes et après chaque publication.
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ type: string; ville: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { type, ville } = await params;
  return categoryMetadata("acheter", type, ville);
}

export default async function Page({ params }: Params) {
  const { type, ville } = await params;
  return <CategoryPage intent="acheter" typeSlug={type} villeSlug={ville} />;
}
