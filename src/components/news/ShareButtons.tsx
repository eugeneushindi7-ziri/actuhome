"use client";

import { useEffect, useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";

/** Partage : menu natif du téléphone si disponible, sinon WhatsApp, Facebook, X et copie du lien. */
export function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  // Détecté après l'affichage, pour que le rendu serveur et le rendu navigateur soient identiques.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);
  const encoded = encodeURIComponent(url);
  const text = encodeURIComponent(`${title} ${url}`);

  const nativeShare = async () => {
    try {
      await navigator.share({ title, url });
    } catch {
      /* partage annulé */
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers indisponible */
    }
  };

  const linkClass =
    "inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-[#1E3A5F] hover:bg-slate-50";
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Partager l'article">
      {canShare && (
        <button type="button" onClick={() => void nativeShare()} className={linkClass}>
          <Share2 className="h-4 w-4" aria-hidden="true" /> Partager
        </button>
      )}
      <a className={linkClass} href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer">
        WhatsApp
      </a>
      <a className={linkClass} href={`https://www.facebook.com/sharer/sharer.php?u=${encoded}`} target="_blank" rel="noopener noreferrer">
        Facebook
      </a>
      <a className={linkClass} href={`https://x.com/intent/post?url=${encoded}&text=${encodeURIComponent(title)}`} target="_blank" rel="noopener noreferrer">
        X
      </a>
      <button type="button" onClick={() => void copy()} className={linkClass}>
        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
        {copied ? "Lien copié" : "Copier le lien"}
      </button>
    </div>
  );
}
