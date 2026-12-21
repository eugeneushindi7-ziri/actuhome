/**
 * Fin de la connexion Google lancée depuis l'application Android.
 * La page s'affiche dans l'onglet Chrome ouvert par l'application et renvoie vers celle-ci
 * (lien intent:// réservé au paquet com.actuhome.app : aucune autre application ne peut le recevoir).
 */
export const APP_GOOGLE_COOKIE = "actuhome_google_app";
const ANDROID_PACKAGE = "com.actuhome.app";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function appAuthReturnResponse(params: { code?: string; next?: string; error?: string }): Response {
  const query = new URLSearchParams();
  if (params.code) query.set("code", params.code);
  if (params.next) query.set("next", params.next);
  if (params.error) query.set("error", params.error);
  const intentUrl = `intent://auth?${query.toString()}#Intent;scheme=actuhome;package=${ANDROID_PACKAGE};end`;
  const title = params.error ? "Connexion Google interrompue" : "Connexion réussie";
  const text = params.error
    ? "Revenez dans l'application ActuHome pour réessayer."
    : "Vous êtes connecté. Retour dans l'application ActuHome…";
  const safeUrl = escapeHtml(intentUrl);

  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} — ActuHome</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0B1F3A;color:#fff;text-align:center;padding:24px;box-sizing:border-box}
.card{max-width:360px}
img{display:block;width:220px;height:auto;margin:0 auto}
h1{font-size:22px;margin:20px 0 8px}
p{margin:0 0 24px;color:rgba(255,255,255,.8);line-height:1.5}
a{display:block;background:#F5821F;color:#0B1F3A;font-weight:800;text-decoration:none;padding:16px;border-radius:16px}
</style></head>
<body><div class="card">
<img src="/actuhome-logo-fond-sombre.svg" alt="ActuHome" width="220" height="48">
<h1>${title}</h1>
<p>${text}</p>
<a id="back" href="${safeUrl}">Revenir à l'application</a>
</div>
<script>setTimeout(function(){location.href=document.getElementById("back").href},300)</script>
</body></html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
