import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Visites vidéo de biens immobiliers",
  description:
    "Visitez en vidéo des maisons et appartements à louer ou à vendre en RDC avant de vous déplacer, puis contactez directement l'annonceur sur WhatsApp.",
  alternates: { canonical: "/reels" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
