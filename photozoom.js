/* Ancien module de zoom (retiré : le zoom de la page et de la carte est revenu au comportement du navigateur).
 * Ce fichier ne fait plus rien ; il reste seulement pour qu'une ancienne page encore en cache ne plante pas. */
window.PhotoZoom = { attach() { return { reset() {}, scale() { return 1; } }; } };
window.MapGestures = { attach() {} };
