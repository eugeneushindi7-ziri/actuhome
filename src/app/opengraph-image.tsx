import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "ActuHome – Maisons, appartements et parcelles à louer ou à vendre en RDC";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Image de partage par défaut (réseaux sociaux, WhatsApp, messageries) : logo sur le bleu nuit de la marque. */
export default async function OpengraphImage() {
  const logo = await readFile(join(process.cwd(), "public", "actuhome-logo-fond-sombre.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "#0B1F3A",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <img src={logoSrc} alt="" width={480} height={106} style={{ marginLeft: -12 }} />
        <div style={{ display: "flex", marginTop: 40, fontSize: 48, fontWeight: 700, lineHeight: 1.2 }}>
          Maisons, appartements et parcelles à louer ou à vendre en RDC
        </div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 30, color: "rgba(255,255,255,0.8)" }}>
          Annonces avec photos, vidéos et contact direct WhatsApp
        </div>
        <div style={{ display: "flex", marginTop: "auto", fontSize: 30, fontWeight: 700, color: "#F5821F" }}>
          actuhome.com
        </div>
      </div>
    ),
    size
  );
}
