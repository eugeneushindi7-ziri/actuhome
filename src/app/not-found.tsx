import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "Page introuvable",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <AppShell>
      <main className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
        <SearchX className="h-12 w-12 text-[var(--color-primary,#2563eb)]" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold">Cette page est introuvable</h1>
        <p className="mt-2 text-sm opacity-75">
          L&apos;annonce ou le profil que vous cherchez a peut-être été retiré, vendu ou loué.
        </p>
        <nav aria-label="Liens utiles" className="mt-8 flex flex-wrap justify-center gap-3 text-sm font-semibold">
          <Link href="/" className="rounded-full bg-blue-600 px-5 py-2.5 text-white hover:bg-blue-700">
            Voir les annonces
          </Link>
          <Link href="/carte" className="rounded-full border px-5 py-2.5 hover:bg-black/5">
            Explorer la carte
          </Link>
          <Link href="/publier" className="rounded-full border px-5 py-2.5 hover:bg-black/5">
            Publier une annonce
          </Link>
        </nav>
      </main>
    </AppShell>
  );
}
