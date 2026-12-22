// Données de l'appli : structure, migration, création de mois, export / import.
// Les fonctions sont pures, sauf charger() et enregistrer() qui touchent au stockage.

import {
  lignesPourMois, moisSuivant, periodeMois, aujourdhuiISO, projetsDuMois as projetsDuMoisCalc, reglesCompletes,
} from './calculs.js';

export const SCHEMA = 3;
export const CLE_STOCKAGE = 'budget.donnees.v1';

export function genId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().slice(0, 12);
  }
  return Math.random().toString(36).slice(2, 14);
}

export function donneesVides() {
  return {
    schema: SCHEMA,
    modele: { categories: [], lignes: [] },
    mois: [],
    projets: [],
    regles: reglesCompletes(null),
    derniereSauvegarde: null,
    modeleModifieLe: null,
  };
}

/** Met des données de n'importe quelle version au format actuel, sans rien perdre. */
export function migrer(brut) {
  if (!brut || typeof brut !== 'object') return donneesVides();
  const d = JSON.parse(JSON.stringify(brut));
  if (!d.schema) d.schema = 1;
  // Schéma 2 : ajout des projets (budgets à part), vides par défaut.
  if (d.schema === 1) { d.projets = []; d.schema = 2; }
  // Schéma 3 : règles du mois réglables. Les données existantes gardent exactement les règles d'origine.
  if (d.schema === 2) {
    d.regles = reglesCompletes(null);
    for (const m of d.mois || []) m.regles = reglesCompletes(null);
    d.schema = 3;
  }
  // Futures migrations : if (d.schema === 3) { …; d.schema = 4; }
  d.modele = d.modele || {};
  d.modele.categories = Array.isArray(d.modele.categories) ? d.modele.categories : [];
  d.modele.lignes = Array.isArray(d.modele.lignes) ? d.modele.lignes : [];
  d.mois = Array.isArray(d.mois) ? d.mois : [];
  for (const m of d.mois) {
    m.lignes = Array.isArray(m.lignes) ? m.lignes : [];
    m.loisirs = Array.isArray(m.loisirs) ? m.loisirs : [];
    m.categories = Array.isArray(m.categories) ? m.categories : [];
    for (const l of m.lignes) l.mouvements = Array.isArray(l.mouvements) ? l.mouvements : [];
  }
  d.mois.sort((a, b) => (a.cle < b.cle ? -1 : 1));
  d.projets = Array.isArray(d.projets) ? d.projets : [];
  d.regles = reglesCompletes(d.regles);
  for (const m of d.mois) m.regles = reglesCompletes(m.regles);
  for (const p of d.projets) {
    p.postes = Array.isArray(p.postes) ? p.postes : [];
    p.mois = Array.isArray(p.mois) ? p.mois : [];
    if (!['apart', 'enveloppe', 'cote'].includes(p.mode)) p.mode = 'apart';
  }
  if (d.derniereSauvegarde === undefined) d.derniereSauvegarde = null;
  if (d.modeleModifieLe === undefined) d.modeleModifieLe = null;
  return d;
}

export function charger(stockage = globalThis.localStorage) {
  try {
    const texte = stockage.getItem(CLE_STOCKAGE);
    return texte ? migrer(JSON.parse(texte)) : donneesVides();
  } catch (e) {
    return donneesVides();
  }
}

export function enregistrer(donnees, stockage = globalThis.localStorage) {
  stockage.setItem(CLE_STOCKAGE, JSON.stringify(donnees));
}

// ---------- Mois ----------

export function moisEnCours(d) {
  return d.mois.length ? d.mois[d.mois.length - 1] : null;
}
export function trouverMois(d, cle) {
  return d.mois.find((m) => m.cle === cle) || null;
}
/** Jour de paye saisi à la main pour le mois qui suit (sert à fixer la fin de période). */
export function payeDateSuivant(d, cle) {
  const suivant = trouverMois(d, moisSuivant(cle));
  return suivant ? suivant.payeDate || null : null;
}
/** Règle du jour de paye d'un mois : la sienne s'il existe, sinon celle des Réglages (prochains mois). */
export function reglePayeDe(d, cle) {
  const mois = trouverMois(d, cle);
  return reglesCompletes(mois ? mois.regles : d.regles).paye;
}
export function periodeDe(d, mois) {
  return periodeParCle(d, mois.cle);
}

/** Période d'un mois par sa clé (règles du mois et jours de paye saisis à la main). */
export function periodeParCle(d, cle) {
  const mois = trouverMois(d, cle);
  // Fin du mois = paye du mois suivant. Tant que ce mois suivant n'est pas créé, on garde la règle
  // de ce mois-ci : changer les règles des prochains mois ne raccourcit pas le mois en cours.
  const regle = reglePayeDe(d, cle);
  const regleSuivante = trouverMois(d, moisSuivant(cle)) ? reglePayeDe(d, moisSuivant(cle)) : (mois ? regle : null);
  return periodeMois(cle, mois ? mois.payeDate : null, payeDateSuivant(d, cle), regle, regleSuivante);
}

/** Parts des projets intégrés au mois (vide si aucun projet n'y est intégré). */
export function projetsDuMois(d, cle, aujourdhui = aujourdhuiISO()) {
  return projetsDuMoisCalc(d.projets || [], cle, (c) => periodeParCle(d, c), aujourdhui);
}

/** Mois proposé pour « Nouveau mois » : le suivant du dernier, ou celui dont la période contient aujourd'hui. */
export function cleProposee(d, maintenant = new Date()) {
  const dernier = moisEnCours(d);
  if (dernier) return moisSuivant(dernier.cle);
  const auj = aujourdhuiISO(maintenant);
  const cleAuj = auj.slice(0, 7);
  const suivant = moisSuivant(cleAuj);
  // Si la paye du mois suivant est déjà tombée (vendredi avant un 1er en week-end), c'est déjà lui.
  return periodeMois(suivant, null, null, reglesCompletes(d.regles).paye).debut <= auj ? suivant : cleAuj;
}

/** Valeurs préremplies : celles du mois précédent. */
export function valeursProposees(d) {
  const dernier = moisEnCours(d);
  return { paye: dernier ? dernier.paye : 0, loisirsBudget: dernier ? dernier.loisirsBudget : 0 };
}

/**
 * Crée un mois à partir du modèle et clôture le précédent.
 * Renvoie { donnees, moisClos } où moisClos est la clé du mois clôturé (ou null).
 */
export function creerMois(d, { cle, paye, loisirsBudget, payeDate = null, maintenant = new Date(), id = genId }) {
  if (trouverMois(d, cle)) throw new Error('Ce mois existe déjà.');
  const nouv = JSON.parse(JSON.stringify(d));
  let moisClos = null;
  for (const m of nouv.mois) {
    if (!m.clos && m.cle < cle) { m.clos = true; moisClos = m.cle; }
  }
  nouv.mois.push({
    cle,
    paye,
    loisirsBudget,
    payeDate: payeDate || null,
    regles: reglesCompletes(d.regles),
    nbSemaines: null,
    clos: false,
    creeLe: new Date(maintenant).toISOString(),
    categories: nouv.modele.categories.map((c) => ({ ...c })),
    lignes: lignesPourMois(nouv.modele, cle, id),
    loisirs: [],
  });
  nouv.mois.sort((a, b) => (a.cle < b.cle ? -1 : 1));
  return { donnees: nouv, moisClos };
}

/** Range une dépense ailleurs dans le même mois (une ligne, ou les loisirs si l'identifiant est vide). */
export function deplacerMouvement(mois, id, deLigneId, versLigneId) {
  const liste = (ligneId) => (ligneId ? (mois.lignes.find((l) => l.id === ligneId) || {}).mouvements : mois.loisirs);
  const de = liste(deLigneId);
  const vers = liste(versLigneId);
  const m = de && de.find((x) => x.id === id);
  if (!m || !vers || de === vers) return false;
  de.splice(de.indexOf(m), 1);
  vers.push(m);
  return true;
}

// ---------- Export / import ----------

export function preparerExport(d, version, maintenant = new Date()) {
  const date = aujourdhuiISO(maintenant);
  const contenu = JSON.stringify({
    app: 'Budget',
    version,
    exporteLe: new Date(maintenant).toISOString(),
    donnees: d,
  }, null, 2);
  return { nomFichier: `budget-sauvegarde-${date}.json`, contenu };
}

/** Lit un fichier de sauvegarde : { ok, donnees, apercu: { nbMois, exporteLe, dernierMois } } ou { ok: false, erreur }. */
export function lireImport(texte) {
  let obj;
  try {
    obj = JSON.parse(texte);
  } catch (e) {
    return { ok: false, erreur: 'Ce fichier n\'est pas une sauvegarde lisible.' };
  }
  if (!obj || obj.app !== 'Budget' || !obj.donnees || typeof obj.donnees !== 'object') {
    return { ok: false, erreur: 'Ce fichier n\'est pas une sauvegarde de l\'appli Budget.' };
  }
  const donnees = migrer(obj.donnees);
  const dernier = moisEnCours(donnees);
  return {
    ok: true,
    donnees,
    apercu: {
      nbMois: donnees.mois.length,
      nbLignesModele: donnees.modele.lignes.length,
      nbProjets: donnees.projets.length,
      exporteLe: obj.exporteLe || null,
      dernierMois: dernier ? dernier.cle : null,
    },
  };
}

