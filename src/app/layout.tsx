import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ActuHomeProvider } from "@/context/ActuHomeContext";
import { NetworkStatus } from "@/components/system/NetworkStatus";
import { PreferencesSync } from "@/components/system/PreferencesSync";
import { PushNotificationPrompt } from "@/components/system/PushNotificationPrompt";
import { VisitTracker } from "@/components/analytics/VisitTracker";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { PREFERENCES_BOOT_SCRIPT } from "@/lib/preferences-boot";
import { CANONICAL_SITE_URL } from "@/lib/site-url";

// Polices hébergées avec l'application, sans préchargement : sur une connexion lente, la feuille de style
// (et donc le texte) passe en premier ; la police remplace ensuite la police système, aux mêmes dimensions.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap", preload: false });
// Titres et prix : serif de prestige.
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap", preload: false });

const DEFAULT_TITLE = "ActuHome – Maisons, appartements et parcelles à louer ou à vendre en RDC";
const DEFAULT_DESCRIPTION =
  "Trouvez une maison, un appartement, un studio, une parcelle ou une colocation en RDC (Kinshasa, Goma, Lubumbashi…). Annonces avec photos et vidéos, contact direct du propriétaire ou de l'agence sur WhatsApp.";

export const metadata: Metadata = {
  // Adresse officielle : toutes les URL canoniques et de partage pointent vers actuhome.com.
  metadataBase: new URL(CANONICAL_SITE_URL),
  title: { default: DEFAULT_TITLE, template: "%s | ActuHome" },
  description: DEFAULT_DESCRIPTION,
  applicationName: "ActuHome",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "any" },
      { url: "/favicon-32.png?v=2", type: "image/png", sizes: "32x32" },
      { url: "/icon.svg?v=2", type: "image/svg+xml" },
      { url: "/actuhome-icone-192.png?v=2", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico?v=2",
    apple: { url: "/apple-touch-icon.png?v=2", sizes: "180x180" },
  },
  formatDetection: { telephone: false },
  openGraph: {
    siteName: "ActuHome",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    type: "website",
    locale: "fr_CD",
  },
  twitter: { card: "summary_large_image" },
  // Codes de vérification Google Search Console / Bing Webmaster Tools (variables Vercel, facultatives).
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } } : {}),
  },
};

export const viewport: Viewport = {
  themeColor: "#0B1F3A",
  // Mode clair uniquement : le navigateur ne doit jamais proposer ni appliquer de thème sombre.
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Thème clair imposé ; couleur, taille du texte et animations sont posées par le script avant l'hydratation.
    <html
      lang="fr"
      data-theme="light"
      style={{ colorScheme: "light" }}
      className={`${inter.variable} ${jakarta.variable} ${playfair.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFERENCES_BOOT_SCRIPT }} />
      </head>
      <body className="antialiased bg-[#FAF8F5] text-[#0F172A]">
        <PreferencesSync />
        <ActuHomeProvider>{children}</ActuHomeProvider>
        <NetworkStatus />
        <PushNotificationPrompt />
        <VisitTracker />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
