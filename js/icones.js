// Icônes de l'appli (tracés simples, grille 24 × 24) et choix automatique d'après le libellé.
// Module pur : aucun accès au DOM ni au stockage. Aucune image externe.
import { normaliser } from './calculs.js';

export const TRACES = {
  accueil: 'M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z',
  frais: 'M5.5 3.5h13v17l-2.6-1.7-1.95 1.7L12 18.8l-1.95 1.7-1.95-1.7-2.6 1.7zM9 8.5h6M9 12.5h6',
  loisirs: 'M7 3.5h10l-.8 6.2a4.2 4.2 0 0 1-8.4 0zM12 14v6M8.5 20.5h7',
  projets: 'M4.5 11h15v9.5h-15zM3.5 7.5h17V11h-17zM12 7.5v13M12 7.5C10.5 4 7 3 7 5.4S10 7.5 12 7.5zM12 7.5C13.5 4 17 3 17 5.4S14 7.5 12 7.5z',
  mois: 'M4 5.5h16v15H4zM4 10h16M8.5 3v4.5M15.5 3v4.5',
  reglages: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.4-1.4.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L5.8 7.3 4 7 3 10l2 1v2l-2 1 1 3 2-.3 1.4 1.4-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.4-1.4 2 .3 1-3-2-1z',
  enveloppe: 'M3.5 7.5a2 2 0 0 1 2-2H17v3M3.5 7.5v10a2 2 0 0 0 2 2h15v-11h-15a2 2 0 0 1-2-1zM16.5 14h.01',
  modele: 'M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4.5',
  regles: 'M4 7.5h8M17 7.5h3M4 16.5h3M12 16.5h8M14.5 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  nuage: 'M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 10a4.2 4.2 0 0 1-.5 8.5zM12 16.5v-5M9.5 13.5 12 11l2.5 2.5',
  restaurer: 'M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4v4h4M12 8v4.3l2.8 1.7',
  plus: 'M12 5v14M5 12h14',
  croix: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  loupe: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2 20.5 20.5',
  piece: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM15 9.3a3.7 3.7 0 1 0 0 5.4M7.8 11h5M7.8 13.2h4.5',
  coche: 'M5 12.5 10 17.5 19.5 7',
  // Dépenses courantes
  panier: 'M3 4h2.5l2.2 11h10l2-8H6.3M9 19.8h.01M16.5 19.8h.01',
  couverts: 'M7 3.5v17M4.5 3.5V8a2.5 2.5 0 0 0 5 0V3.5M17 20.5v-7M17 13.5c-2 0-2.5-2-2.5-4.5s1-5.5 2.5-5.5z',
  cafe: 'M5 9h11v6a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 15zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5v2M12.5 3.5v2',
  ticket: 'M3.5 7h17v3.3a1.8 1.8 0 0 0 0 3.5V17h-17v-3.2a1.8 1.8 0 0 0 0-3.5zM14 7v2M14 11v2M14 15v2',
  musique: 'M9 18V5.5l10-2V16M6.5 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM16.5 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  manette: 'M7.5 7h9a5 5 0 0 1 4.7 6.2l-.7 2.8a2.3 2.3 0 0 1-4.1.7L15 15H9l-1.4 1.7A2.3 2.3 0 0 1 3.5 16l-.7-2.8A5 5 0 0 1 7.5 7zM8 9.5v3M6.5 11h3M16 11h.01',
  tshirt: 'M8.5 4 3.5 7l2 4 2-1v10h9V10l2 1 2-4-5-3a3.5 3.5 0 0 1-7 0z',
  voiture: 'M4 16.5v-4l2-5.5a1.5 1.5 0 0 1 1.4-1h9.2a1.5 1.5 0 0 1 1.4 1l2 5.5v4zM4 12.5h16M6 16.5v2M18 16.5v2M7.5 14.5h.01M16.5 14.5h.01',
  train: 'M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v9.5a2.5 2.5 0 0 1-2.5 2.5H8a2.5 2.5 0 0 1-2.5-2.5V5A1.5 1.5 0 0 1 7 3.5zM5.5 10.5h13M8 17l-2 3.5M16 17l2 3.5M9 13.7h.01M15 13.7h.01',
  avion: 'M10.5 13.5 3 11.5l1.5-1.5 7 .5 4.5-4.5c1-1 3-1.5 3.7-.8s.3 2.7-.7 3.7l-4.5 4.5.5 7-1.5 1.5-2-7.5-3 3v2L7 21l-1.5-2.5L3 17l1.5-1.5h2z',
  maison: 'M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM10 20.5v-6h4v6',
  eclair: 'M13 3 5 13.5h6L10.5 21 19 10.5h-6z',
  telephone: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3zM11 18h2',
  wifi: 'M3.5 9.5a12.5 12.5 0 0 1 17 0M6.5 13a8 8 0 0 1 11 0M9.5 16.3a3.7 3.7 0 0 1 5 0M12 19.5h.01',
  sante: 'M12 20 4.7 12.7a4.6 4.6 0 0 1 6.5-6.5l.8.8.8-.8a4.6 4.6 0 0 1 6.5 6.5z',
  ciseaux: 'M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.6 7.8 20 17M8.6 16.2 20 7',
  sport: 'M7 7v10M4 9.5v5M17 7v10M20 9.5v5M7 12h10',
  livre: 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20',
  tabac: 'M3 14h13v4H3zM12 14v4M19 14v4M19 11c0-2-2.5-1.5-2.5-3.5S18 5.5 18 4',
  bouclier: 'M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 11.8l2.2 2.2 4-4.3',
  carte: 'M3.5 6h17v12.5h-17zM3.5 10h17M7 14.5h3',
  ecran: 'M3.5 5h17v11.5h-17zM8.5 20h7M12 16.5V20',
  patte: 'M12 12.5c2.5 0 5 2.5 5 5 0 1.5-1.2 2.2-2.5 2-1-.2-1.7-.5-2.5-.5s-1.5.3-2.5.5c-1.3.2-2.5-.5-2.5-2 0-2.5 2.5-5 5-5zM5.5 11.5h.01M9.3 7.5h.01M14.7 7.5h.01M18.5 11.5h.01',
};

// Ordre important : le premier mot reconnu gagne. Mots courts (3 lettres ou moins) : égalité stricte.
const MOTS = [
  ['ciseaux', 'coiffeur coiffeuse coiffure barbier'],
  ['tabac', 'tabac cig cigarette vape vapoteuse'],
  ['eclair', 'electricite elec edf engie gaz energie'],
  ['bouclier', 'assurance'],
  ['sante', 'mutuelle pharmacie medecin docteur dentiste sante kine opticien'],
  ['wifi', 'internet fibre wifi box'],
  ['telephone', 'telephone mobile forfait sosh'],
  ['maison', 'loyer appart maison logement meuble ikea bricolage castorama leroy'],
  ['voiture', 'essence plein carburant gasoil diesel voiture auto parking peage garage uber taxi'],
  ['train', 'train sncf bus metro tram navigo'],
  ['avion', 'vacances voyage avion hotel airbnb week-end weekend montagne ski mer'],
  ['sport', 'sport salle foot football fitness basic tennis piscine escalade velo'],
  ['ticket', 'cinema cine film theatre spectacle musee parc netflix disney canal'],
  ['musique', 'musique concert festival spotify deezer'],
  ['manette', 'jeu jeux steam playstation xbox nintendo switch console gaming'],
  ['tshirt', 'vetement basket chaussure pull jean robe veste zara shopping vinted'],
  ['livre', 'livre bd manga librairie journal ecole'],
  ['couverts', 'restaurant resto pizza burger mcdo macdo kebab sushi tacos repas dejeuner diner brunch deliveroo'],
  ['cafe', 'cafe boulangerie croissant gouter'],
  ['loisirs', 'bar biere apero verre soiree pub boite'],
  ['panier', 'course supermarche marche carrefour leclerc lidl auchan intermarche monoprix alimentation'],
  ['projets', 'cadeau noel anniversaire'],
  ['ecran', 'television tele ordinateur ecran youtube logiciel abonnement'],
  ['patte', 'chat chien veterinaire croquette'],
  ['carte', 'pret credit virement banque impot'],
].map(([icone, mots]) => [icone, mots.split(' ')]);

/** Nom de l'icône qui correspond au texte, ou null si aucun mot n'est reconnu. */
export function iconeDuTexte(texte) {
  const mots = normaliser(texte).split(/[^a-z0-9-]+/).filter(Boolean);
  for (const [icone, liste] of MOTS) {
    if (liste.some((cle) => mots.some((m) => (cle.length <= 4 ? m === cle || m === `${cle}s` : m.startsWith(cle))))) return icone;
  }
  return null;
}

/** Première icône trouvée dans les textes donnés (note, puis libellé), sinon l'icône par défaut. */
export function choisirIcone(textes, defaut) {
  for (const t of textes) {
    const i = t && iconeDuTexte(t);
    if (i) return i;
  }
  return defaut;
}

export function svg(nom) {
  return `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRACES[nom] || TRACES.carte}"/></svg>`;
}
