// Tests des données : création de mois, migration, export / import. Valeurs fictives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as D from '../js/donnees.js';
import { VERSION } from '../js/version.js';

function donneesExemple() {
  const d = D.donneesVides();
  d.modele.categories.push({ id: 'c1', nom: 'Abonnements' });
  d.modele.lignes.push(
    { id: 'l1', libelle: 'Box', type: 'debit', prevu: 3000, categorieId: 'c1', jour: 10, ordre: 0 },
    { id: 'l2', libelle: 'Achat', type: 'echelonne', prevu: 5000, nbEcheances: 2, moisDepart: '2026-12', ordre: 1 },
  );
  return d;
}

test('créer un mois copie le modèle et préremplit depuis le mois précédent', () => {
  let d = donneesExemple();
  const r1 = D.creerMois(d, { cle: '2026-12', paye: 200000, loisirsBudget: 40000, maintenant: new Date('2026-12-01T08:00:00Z') });
  d = r1.donnees;
  assert.equal(r1.moisClos, null);
  assert.equal(d.mois[0].lignes.length, 2);
  assert.deepEqual(D.valeursProposees(d), { paye: 200000, loisirsBudget: 40000 });
  assert.equal(D.cleProposee(d), '2027-01');
});

test('créer un nouveau mois clôture le précédent', () => {
  let d = D.creerMois(donneesExemple(), { cle: '2026-12', paye: 1, loisirsBudget: 1 }).donnees;
  const r = D.creerMois(d, { cle: '2027-01', paye: 1, loisirsBudget: 1 });
  assert.equal(r.moisClos, '2026-12');
  assert.equal(r.donnees.mois[0].clos, true);
  assert.equal(r.donnees.mois[1].clos, false);
  assert.equal(r.donnees.mois[1].lignes.length, 2); // échéance 2/2
  const r2 = D.creerMois(r.donnees, { cle: '2027-02', paye: 1, loisirsBudget: 1 });
  assert.equal(r2.donnees.mois[2].lignes.length, 1); // l'échelonné a disparu
  assert.throws(() => D.creerMois(r2.donnees, { cle: '2027-02', paye: 1, loisirsBudget: 1 }));
});

test('le mois proposé au premier lancement est celui de la période en cours', () => {
  const vide = D.donneesVides();
  assert.equal(D.cleProposee(vide, new Date(2026, 11, 7, 12)), '2026-12');
  // Vendredi 30/10/2026 : la paye de novembre est tombée.
  assert.equal(D.cleProposee(vide, new Date(2026, 9, 30, 12)), '2026-11');
});

test('la fin de période suit le jour de paye saisi pour le mois suivant', () => {
  let d = D.creerMois(D.donneesVides(), { cle: '2026-12', paye: 1, loisirsBudget: 1 }).donnees;
  d = D.creerMois(d, { cle: '2027-01', paye: 1, loisirsBudget: 1 }).donnees;
  d.mois[1].payeDate = '2026-12-31';
  assert.equal(D.periodeDe(d, d.mois[0]).fin, '2026-12-31');
});

test('migration : des données incomplètes sont réparées sans perte', () => {
  const m = D.migrer({ mois: [{ cle: '2026-12', paye: 5, lignes: [{ id: 'a' }] }] });
  assert.equal(m.schema, D.SCHEMA);
  assert.deepEqual(m.mois[0].loisirs, []);
  assert.deepEqual(m.mois[0].lignes[0].mouvements, []);
  assert.equal(m.mois[0].paye, 5);
  assert.deepEqual(D.migrer(null), D.donneesVides());
});

test('export puis import restituent les mêmes données', () => {
  const d = D.creerMois(donneesExemple(), { cle: '2026-12', paye: 1000, loisirsBudget: 500 }).donnees;
  const { nomFichier, contenu } = D.preparerExport(d, VERSION, new Date(2026, 11, 7, 12));
  assert.equal(nomFichier, 'budget-sauvegarde-2026-12-07.json');
  const lu = D.lireImport(contenu);
  assert.equal(lu.ok, true);
  assert.equal(lu.apercu.nbMois, 1);
  assert.deepEqual(lu.donnees, d);
  assert.equal(D.lireImport('pas du json').ok, false);
  assert.equal(D.lireImport('{"autre":1}').ok, false);
});

test('stockage : charger relit ce qui a été enregistré', () => {
  const memoire = new Map();
  const stockage = { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v) };
  assert.deepEqual(D.charger(stockage), D.donneesVides());
  const d = donneesExemple();
  D.enregistrer(d, stockage);
  assert.deepEqual(D.charger(stockage), d);
});

test('la version du service worker suit celle de l\'appli', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, new RegExp(`const VERSION = '${VERSION.replace(/\./g, '\\.')}'`));
});

test('migration vers le schéma 2 : projets vides, rien d\'autre ne change', () => {
  const v1 = { schema: 1, modele: { categories: [], lignes: [] }, mois: [{ cle: '2026-12', paye: 5, lignes: [], loisirs: [] }], derniereSauvegarde: null };
  const m = D.migrer(v1);
  assert.equal(m.schema, D.SCHEMA);
  assert.deepEqual(m.projets, []);
  assert.equal(m.mois[0].paye, 5);
});

test('les projets du mois utilisent les jours de paye saisis à la main', () => {
  let d = D.creerMois(D.donneesVides(), { cle: '2026-12', paye: 1, loisirsBudget: 1 }).donnees;
  d = D.creerMois(d, { cle: '2027-01', paye: 1, loisirsBudget: 1 }).donnees;
  d.mois[1].payeDate = '2026-12-30';
  d.projets.push({ id: 'p', nom: 'Fête', mode: 'enveloppe', mois: ['2026-12', '2027-01'],
    postes: [{ id: 'a', libelle: 'Salle', prevu: 1000, paiement: { montant: 1000, date: '2026-12-30' } }] });
  // Le 30/12 appartient à Janvier (paye avancée au 30/12).
  assert.equal(D.projetsDuMois(d, '2027-01')[0].depense, 1000);
  assert.equal(D.projetsDuMois(d, '2026-12')[0].depense, 0);
});

test('migration vers le schéma 3 : règles d\'origine pour les données existantes', () => {
  const v2 = { schema: 2, modele: { categories: [], lignes: [] }, projets: [], mois: [{ cle: '2026-12', paye: 5, lignes: [], loisirs: [] }] };
  const m = D.migrer(v2);
  assert.equal(m.schema, 3);
  assert.deepEqual(m.regles, { paye: { type: 'premier', jour: 25 }, nonDepense: 'mois', depassement: 'suivante' });
  assert.deepEqual(m.mois[0].regles, m.regles);
});

test('un nouveau mois copie les règles des Réglages et garde le jour de paye saisi', () => {
  const d = D.donneesVides();
  d.regles = { paye: { type: 'jour', jour: 25 }, nonDepense: 'repartir', depassement: 'repartir' };
  const r = D.creerMois(d, { cle: '2026-12', paye: 1, loisirsBudget: 1, payeDate: '2026-11-27' });
  const m = r.donnees.mois[0];
  assert.equal(m.regles.nonDepense, 'repartir');
  assert.equal(m.payeDate, '2026-11-27');
  assert.deepEqual(D.periodeDe(r.donnees, m), { debut: '2026-11-27', fin: '2026-12-25' });
  // Changer les Réglages ensuite ne change pas les règles du mois déjà créé.
  r.donnees.regles.nonDepense = 'mois';
  assert.equal(r.donnees.mois[0].regles.nonDepense, 'repartir');
});

test('changer la règle de paye pour les prochains mois ne raccourcit pas le mois en cours', () => {
  let d = D.creerMois(D.donneesVides(), { cle: '2026-12', paye: 1, loisirsBudget: 1 }).donnees;
  d.regles = { paye: { type: 'jour', jour: 25 }, nonDepense: 'mois', depassement: 'suivante' };
  assert.deepEqual(D.periodeDe(d, d.mois[0]), { debut: '2026-12-01', fin: '2027-01-01' });
  // Quand janvier est créé avec la nouvelle règle (paye le 25/12), décembre se termine le 24/12.
  d = D.creerMois(d, { cle: '2027-01', paye: 1, loisirsBudget: 1 }).donnees;
  assert.deepEqual(D.periodeDe(d, d.mois[0]), { debut: '2026-12-01', fin: '2026-12-25' });
  assert.deepEqual(D.periodeDe(d, d.mois[1]), { debut: '2026-12-25', fin: '2027-01-25' });
});
