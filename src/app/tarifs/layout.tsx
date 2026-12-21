import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tarifs : Badge Bleu, Boost et Premium",
  description:
    "Publier une annonce sur ActuHome est gratuit. Découvrez les options Badge Bleu, Boost et Premium pour gagner en visibilité et en confiance, sans renouvellement automatique.",
  alternates: { canonical: "/tarifs" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
