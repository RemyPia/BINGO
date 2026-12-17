/** Événement interne : l'état de l'installation a changé. */
export const INSTALL_CHANGE = "installation";

/**
 * Le navigateur peut proposer l'installation avant que React soit prêt :
 * ce script, posé en haut de la page par le layout racine, garde l'événement de côté.
 */
export const INSTALL_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__installation=e;dispatchEvent(new Event("${INSTALL_CHANGE}"))});addEventListener("appinstalled",function(){window.__installation=null;dispatchEvent(new Event("${INSTALL_CHANGE}"))});`;
