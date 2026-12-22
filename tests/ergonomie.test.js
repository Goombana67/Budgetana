// Aides à l'affichage et à la saisie (valeurs fictives).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as C from '../js/calculs.js';
import * as D from '../js/donnees.js';
import { TRACES, iconeDuTexte, choisirIcone } from '../js/icones.js';

const moisExemple = () => ({
  cle: '2026-12', paye: 200000, loisirsBudget: 60000, payeDate: null, nbSemaines: null, categories: [],
  lignes: [
    { id: 'env', libelle: 'Courses', type: 'enveloppe', prevu: 10000, mouvements: [{ id: 'a', montant: 2000, date: '2026-12-02', note: 'Marché' }] },
    { id: 'deb', libelle: 'Loyer', type: 'debit', prevu: 50000, jour: 5, mouvements: [] },
  ],
  loisirs: [{ id: 'b', montant: 5000, date: '2026-12-03', note: 'Cinéma' }, { id: 'c', montant: 1250, date: '2026-12-08', note: '' }],
});

test('dates dites simplement', () => {
  const auj = '2026-12-22';
  assert.equal(C.dateRelative('2026-12-22', auj), 'aujourd\'hui');
  assert.equal(C.dateRelative('2026-12-21', auj), 'hier');
  assert.equal(C.dateRelative('2026-12-23', auj), 'demain');
  assert.equal(C.dateRelative('2026-12-18', auj), 'ven. 18/12');
  assert.equal(C.dateRelative('2026-12-28', auj, { avenir: true }), 'dans 6 jours');
  assert.equal(C.dateRelative('2026-12-19', auj, { avenir: true }), 'il y a 3 jours');
});

test('budget par jour : arrondi à l\'euro du dessous, rien si le budget est épuisé', () => {
  assert.deepEqual(C.parJour(11310, '2026-12-22', '2026-12-31'), { jours: 10, montant: 1100 });
  assert.deepEqual(C.parJour(5000, '2026-12-31', '2026-12-31'), { jours: 1, montant: 5000 });
  assert.equal(C.parJour(0, '2026-12-22', '2026-12-31'), null);
  assert.equal(C.parJour(-500, '2026-12-22', '2026-12-31'), null);
  assert.equal(C.parJour(500, '2027-01-02', '2026-12-31'), null);
});

test('simuler une dépense ne modifie pas le mois et donne le même résultat que l\'enregistrer', () => {
  const m = moisExemple();
  const avant = JSON.stringify(m);
  const s = C.simulerDepense(m, { montant: 3000, date: '2026-12-08' });
  assert.equal(JSON.stringify(m), avant);
  assert.equal(C.montantsMois(s).loisirsRestants, C.montantsMois(m).loisirsRestants - 3000);
  const e = C.simulerDepense(m, { montant: 9000, date: '2026-12-08', ligneId: 'env' });
  assert.equal(C.restantLigne(e.lignes[0]), -1000);
});

test('simuler la modification d\'une dépense compte sa nouvelle valeur une seule fois, même déplacée', () => {
  const m = moisExemple();
  assert.equal(C.montantsMois(C.simulerDepense(m, { montant: 6000, date: '2026-12-03', remplace: 'b' })).loisirsDepenses, 7250);
  const s = C.simulerDepense(m, { montant: 5000, date: '2026-12-03', ligneId: 'env', remplace: 'b' });
  assert.equal(C.montantsMois(s).loisirsDepenses, 1250);
  assert.equal(C.depenseLigne(s.lignes[0]), 7000);
});

test('déplacer une dépense ne change pas le solde attendu', () => {
  const m = moisExemple();
  const solde = C.montantsMois(m).soldeAttendu;
  assert.equal(D.deplacerMouvement(m, 'b', '', 'env'), true);
  assert.equal(m.loisirs.length, 1);
  assert.equal(m.lignes[0].mouvements.length, 2);
  assert.equal(C.montantsMois(m).soldeAttendu, solde);
  assert.equal(D.deplacerMouvement(m, 'b', 'env', ''), true);
  assert.equal(m.loisirs.length, 2);
  assert.equal(D.deplacerMouvement(m, 'inconnu', '', 'env'), false);
  assert.equal(D.deplacerMouvement(m, 'b', '', 'ligne-absente'), false);
  assert.equal(m.loisirs.length, 2);
});

test('recherche par nom (sans accents) ou par montant, et regroupement par jour', () => {
  const tous = C.mouvementsDuMois(moisExemple());
  assert.deepEqual(C.filtrerMouvements(tous, 'cinema').map((m) => m.id), ['b']);
  assert.deepEqual(C.filtrerMouvements(tous, 'courses').map((m) => m.id), ['a']);
  assert.deepEqual(C.filtrerMouvements(tous, '12,5').map((m) => m.id), ['c']);
  assert.deepEqual(C.filtrerMouvements(tous, '12.50 €').map((m) => m.id), ['c']);
  assert.equal(C.filtrerMouvements(tous, '').length, 3);
  assert.equal(C.filtrerMouvements(tous, 'zzz').length, 0);
  const jours = C.regrouperParJour([...tous, { ...tous[2], id: 'd' }]);
  assert.deepEqual(jours.map((j) => [j.date, j.total]), [['2026-12-08', 1250], ['2026-12-03', 5000], ['2026-12-02', 4000]]);
});

test('icônes reconnues d\'après le libellé, sinon icône par défaut', () => {
  assert.equal(iconeDuTexte('Électricité'), 'eclair');
  assert.equal(iconeDuTexte('Restaurant italien'), 'couverts');
  assert.equal(iconeDuTexte('Cadeaux de Noël'), 'projets');
  assert.equal(iconeDuTexte('Baskets'), 'tshirt');
  assert.equal(iconeDuTexte('Barbecue'), null); // « bar » doit être le mot entier
  assert.equal(choisirIcone(['', 'xyz'], 'loisirs'), 'loisirs');
  assert.equal(choisirIcone(['xyz', 'Essence'], 'enveloppe'), 'voiture');
  for (const nom of ['Loyer', 'Coiffeur', 'Tabac', 'Internet', 'Sport', 'Courses']) assert.ok(TRACES[iconeDuTexte(nom)], nom);
});

test('tous les scripts de l\'appli sont disponibles hors ligne', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../js/', import.meta.url))) assert.ok(sw.includes(`'./js/${f}'`), f);
});
