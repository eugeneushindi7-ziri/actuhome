import type { Metadata } from "next";
import { CityPage, cityMetadata } from "@/components/seo/listing-routes";

// Comme les annonces : mise en cache, régénérée au plus toutes les 5 minutes et après chaque publication.
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ ville: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { ville } = await params;
  return cityMetadata(ville);
}

export default async function Page({ params }: Params) {
  const { ville } = await params;
  return <CityPage villeSlug={ville} />;
}
