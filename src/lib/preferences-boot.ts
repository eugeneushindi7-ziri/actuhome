/**
 * Partagé entre le serveur (layout) et le client : pas de "use client" ici,
 * sinon le layout recevrait une référence client au lieu du texte du script.
 */
export const PREFERENCES_STORAGE_KEY = "actuhome:preferences";

/**
 * Exécuté dans <head> avant l'affichage : impose le thème clair (jamais de mode sombre, quel que soit
 * le réglage du téléphone), applique couleur, taille du texte et animations, et signale l'application
 * mobile ActuHome (user agent « ActuHomeApp »). Aucun écran de démarrage : la page s'affiche directement.
 */
export const PREFERENCES_BOOT_SCRIPT = `(function(){try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(
  PREFERENCES_STORAGE_KEY
)})||"{}");var r=document.documentElement;r.dataset.theme="light";r.style.colorScheme="light";r.dataset.accent=["emerald","violet","terracotta"].indexOf(p.accent)>=0?p.accent:"navy";r.dataset.text=p.textSize==="large"?"large":"normal";r.dataset.motion=p.motion==="reduced"?"reduced":"full";}catch(e){}try{var d=document.documentElement;if(/ActuHomeApp/.test(navigator.userAgent)){d.dataset.app="native";if(navigator.userAgent.indexOf("ActuHomeApp/1.")>=0)d.dataset.appNav="native";}}catch(e){}})();`;
