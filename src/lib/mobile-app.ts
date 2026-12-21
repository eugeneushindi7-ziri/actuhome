/**
 * Application Android ActuHome (APK publié sur le site, hors Play Store).
 * À chaque nouvelle version : copier ActuHome.apk dans public/downloads/ puis mettre à jour ces valeurs.
 */
export const ANDROID_APP = {
  url: "/downloads/ActuHome.apk",
  fileName: "ActuHome.apk",
  version: "2.0.3",
  releasedAt: "16 décembre 2026",
  sizeLabel: "410 Ko",
  minAndroid: "Android 8.0",
  sha256: "d497cb0f6dbc9f5f4ca49b42b33cfeef4d52e9805b8056952608c239b99a90b4",
} as const;

/** Clé locale : bandeau « Télécharger l'application » masqué par l'utilisateur. */
export const APP_BANNER_DISMISS_KEY = "actuhome:app-banner-dismissed";
