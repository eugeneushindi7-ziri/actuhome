import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Carte des biens immobiliers en RDC",
  description:
    "Explorez sur la carte les maisons, appartements, studios et parcelles à louer ou à vendre en RDC, quartier par quartier, et contactez l'annonceur sur WhatsApp.",
  alternates: { canonical: "/carte" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
