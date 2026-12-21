"use client";

import { useSiteSettings } from "@/lib/use-site-settings";

/** Adresse d'assistance définie par l'administrateur (Personnalisation → Contact). */
export function SupportEmailLink({ className }: { className?: string }) {
  const { contact } = useSiteSettings();
  return (
    <a className={className} href={`mailto:${contact.supportEmail}`}>
      {contact.supportEmail}
    </a>
  );
}
