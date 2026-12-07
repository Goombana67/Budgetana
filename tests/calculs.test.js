// Tests des règles de calcul (cahier des charges, section 5). Lancer : node --test
// Valeurs fictives uniquement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calculs.js';

const e = (euros) => Math.round(euros * 100); // euros → centimes

// ---------- Montants ----------

test('lecture et affichage des montants', () => {
  assert.equal(C.parseMontant('12'), 1200);
  assert.equal(C.parseMontant('12,5'), 1250);
  assert.equal(C.parseMontant('12.05'), 1205);
  assert.equal(C.parseMontant('1 234,56 €'), 123456);
  assert.equal(C.parseMontant('-5'), -500);
  assert.equal(C.parseMontant(''), null);
  assert.equal(C.parseMontant('abc'), null);
  assert.equal(C.parseMontant('1,234'), null);
  assert.equal(C.formatMontant(123456), '1 234,56 €');
  assert.equal(C.formatMontant(-3000), '−30,00 €');
  assert.equal(C.formatMontant(5), '0,05 €');
  assert.equal(C.montantPourSaisie(123456), '1234,56');
});

// ---------- Jour de paye, période, semaines ----------

test('jour de paye : le 1er, ou le vendredi avant si week-end', () => {
  assert.equal(C.jourDePayeParDefaut('2026-10'), '2026-10-01'); // jeudi
  assert.equal(C.jourDePayeParDefaut('2026-11'), '2026-10-30'); // 1er = dimanche
  assert.equal(C.jourDePayeParDefaut('2026-08'), '2026-07-31'); // 1er = samedi
  assert.equal(C.jourDePayeParDefaut('2026-12'), '2026-12-01');
});

test('Octobre 2026 : 01/10 → 30/10 exclu, 4 semaines', () => {
  const p = C.periodeMois('2026-10');
  assert.deepEqual(p, { debut: '2026-10-01', fin: '2026-10-30' });
  assert.equal(C.compterSamedis(p.debut, p.fin), 4);
  const { semaines } = C.decouperSemaines(p.debut, p.fin);
  assert.deepEqual(semaines.map((s) => [s.debut, s.fin]), [
    ['2026-10-01', '2026-10-04'],
    ['2026-10-05', '2026-10-11'],
    ['2026-10-12', '2026-10-18'],
    ['2026-10-19', '2026-10-29'], // jours après le dernier dimanche → dernière semaine
  ]);
});

test('Novembre 2026 : paye le vendredi 30/10, jusqu\'au 01/12 exclu, 5 semaines', () => {
  const p = C.periodeMois('2026-11');
  assert.deepEqual(p, { debut: '2026-10-30', fin: '2026-12-01' });
  assert.equal(C.compterSamedis(p.debut, p.fin), 5);
  const { semaines } = C.decouperSemaines(p.debut, p.fin);
  assert.deepEqual(semaines.map((s) => [s.debut, s.fin]), [
    ['2026-10-30', '2026-11-01'],
    ['2026-11-02', '2026-11-08'],
    ['2026-11-09', '2026-11-15'],
    ['2026-11-16', '2026-11-22'],
    ['2026-11-23', '2026-11-30'],
  ]);
});

test('Décembre 2026 : 01/12 → 01/01/2027 exclu, 4 semaines', () => {
  const p = C.periodeMois('2026-12');
  assert.deepEqual(p, { debut: '2026-12-01', fin: '2027-01-01' });
  const { semaines, nbAuto } = C.decouperSemaines(p.debut, p.fin);
  assert.equal(nbAuto, 4);
  assert.equal(semaines.length, 4);
  assert.equal(semaines[0].fin, '2026-12-06');
  assert.equal(semaines[3].debut, '2026-12-21');
  assert.equal(semaines[3].fin, '2026-12-31');
});

test('Janvier 2027 : 01/01 → 01/02 exclu, 5 semaines', () => {
  const p = C.periodeMois('2027-01');
  assert.deepEqual(p, { debut: '2027-01-01', fin: '2027-02-01' });
  const { semaines } = C.decouperSemaines(p.debut, p.fin);
  assert.equal(semaines.length, 5);
  assert.deepEqual([semaines[0].debut, semaines[0].fin], ['2027-01-01', '2027-01-03']);
  assert.deepEqual([semaines[4].debut, semaines[4].fin], ['2027-01-25', '2027-01-31']);
});

test('jour de paye et nombre de semaines modifiables à la main', () => {
  // Paye du mois suivant avancée à la main : la période se raccourcit.
  const p = C.periodeMois('2026-12', null, '2026-12-31');
  assert.equal(p.fin, '2026-12-31');
  const trois = C.decouperSemaines('2026-12-01', '2027-01-01', 3);
  assert.equal(trois.semaines.length, 3);
  assert.equal(trois.semaines[2].debut, '2026-12-14');
  assert.equal(trois.semaines[2].fin, '2026-12-31');
  // Au-delà des découpages possibles, le nombre est borné.
  const trop = C.decouperSemaines('2026-12-01', '2027-01-01', 9);
  assert.equal(trop.semaines.length, trop.nbMax);
});

test('rattachement d\'une date à sa semaine', () => {
  const { semaines } = C.decouperSemaines('2026-12-01', '2027-01-01');
  assert.equal(C.indexSemaine(semaines, '2026-12-06'), 0); // dimanche : fin de semaine 1
  assert.equal(C.indexSemaine(semaines, '2026-12-07'), 1);
  assert.equal(C.indexSemaine(semaines, '2026-12-31'), 3);
  assert.equal(C.indexSemaine(semaines, '2026-11-20'), 0); // avant la période
  assert.equal(C.indexSemaine(semaines, '2027-01-05'), 3); // après la période
});

// ---------- Budget loisirs par semaine ----------

test('report des dépassements : exemple du cahier des charges', () => {
  const r = C.budgetsSemaines(e(600), 4, [e(180), e(100), e(200), 0]);
  assert.deepEqual(r.map((s) => s.budget), [e(150), e(120), e(150), e(100)]);
  assert.deepEqual(r.map((s) => s.restant), [e(-30), e(20), e(-50), e(100)]);
  assert.deepEqual(r.map((s) => s.report), [0, e(30), 0, e(50)]); // dépassement retiré de la semaine
});

test('report des dépassements : variante avec budget négatif', () => {
  const r = C.budgetsSemaines(e(600), 4, [e(180), e(300), 0, 0]);
  assert.deepEqual(r.map((s) => s.budget), [e(150), e(120), e(-30), e(120)]);
});

test('dépassement de la dernière semaine = dépassement du mois', () => {
  const mois = {
    cle: '2026-12', loisirsBudget: e(400), lignes: [],
    loisirs: [{ montant: e(130), date: '2026-12-28' }],
  };
  const l = C.etatLoisirs(mois, null, '2026-12-29');
  assert.equal(l.semaines[3].budget, e(100));
  assert.equal(l.depassementMois, e(30));
  assert.equal(l.indexCourant, 3);
});

test('base non divisible : les centimes sont répartis, le total est exact', () => {
  const r = C.budgetsSemaines(10000, 3, []);
  assert.deepEqual(r.map((s) => s.budget), [3334, 3333, 3333]);
  assert.equal(C.somme(r, (s) => s.budget), 10000);
});

// ---------- Montants du mois et solde attendu ----------

function moisExemple() {
  return {
    cle: '2026-12',
    paye: e(2500),
    loisirsBudget: e(400),
    categories: [{ id: 'c1', nom: 'Logement' }],
    lignes: [
      { id: 'a', libelle: 'Loyer', type: 'debit', prevu: e(700), jour: 5, categorieId: 'c1', mouvements: [] },
      { id: 'b', libelle: 'Coiffeur', type: 'enveloppe', prevu: e(80), mouvements: [{ montant: e(20), date: '2026-12-03' }] },
      { id: 'c', libelle: 'Téléphone', type: 'debit', prevu: e(20), jour: 2, mouvements: [{ montant: e(25), date: '2026-12-02' }] },
    ],
    loisirs: [{ montant: e(50), date: '2026-12-02' }, { montant: e(30), date: '2026-12-08' }],
  };
}

test('frais prévus, reste prévu, loisirs restants, solde attendu', () => {
  const t = C.montantsMois(moisExemple());
  assert.equal(t.fraisPrevus, e(800));
  assert.equal(t.restePrevu, e(2500 - 800 - 400));
  assert.equal(t.loisirsRestants, e(320));
  // restants : loyer 700 + coiffeur 60 + téléphone −5 (dépassement) ; + loisirs 320
  assert.equal(t.soldeAttendu, e(700 + 60 - 5 + 320));
});

test('restant d\'une ligne négatif en cas de dépassement', () => {
  assert.equal(C.restantLigne(moisExemple().lignes[2]), e(-5));
});

test('alerte « À vérifier » : débit dont le jour est passé sans être débité', () => {
  const m = moisExemple();
  assert.equal(C.aVerifier(m, '2026-12-05').length, 0); // le jour même : pas encore
  const av = C.aVerifier(m, '2026-12-06');
  assert.equal(av.length, 1);
  assert.equal(av[0].ligne.libelle, 'Loyer');
});

test('jour de débit ramené au dernier jour d\'un mois court', () => {
  assert.equal(C.dateDebitPrevue('2027-02', 31), '2027-02-28');
});

test('regroupement par catégorie avec sous-totaux', () => {
  const g = C.regrouperParCategorie(moisExemple());
  assert.equal(g.length, 2);
  assert.equal(g[0].categorie.nom, 'Logement');
  assert.equal(g[0].prevu, e(700));
  assert.equal(g[1].categorie, null);
  assert.equal(g[1].restant, e(55));
});

test('10 derniers mouvements, du plus récent au plus ancien', () => {
  const liste = C.derniersMouvements(moisExemple(), 10);
  assert.equal(liste.length, 4);
  assert.equal(liste[0].date, '2026-12-08');
  assert.equal(liste[0].destination, 'Loisirs');
});

// ---------- Paiements échelonnés et copie du modèle ----------

test('paiement échelonné : présent dans ses seuls mois, « échéance k/n »', () => {
  const l = { id: 'x', type: 'echelonne', prevu: e(100), nbEcheances: 3, moisDepart: '2026-11' };
  assert.equal(C.echeanceDansMois(l, '2026-10'), null);
  assert.deepEqual(C.echeanceDansMois(l, '2026-11'), { numero: 1, total: 3 });
  assert.deepEqual(C.echeanceDansMois(l, '2027-01'), { numero: 3, total: 3 });
  assert.equal(C.echeanceDansMois(l, '2027-02'), null);
});

test('copie du modèle dans un mois', () => {
  let n = 0;
  const modele = {
    lignes: [
      { id: 'm2', libelle: 'B', type: 'enveloppe', prevu: e(50), ordre: 1 },
      { id: 'm1', libelle: 'A', type: 'debit', prevu: e(30), ordre: 0, sousPostes: [{ libelle: 's', montant: e(30) }] },
      { id: 'm3', libelle: 'C', type: 'echelonne', prevu: e(40), ordre: 2, nbEcheances: 2, moisDepart: '2027-01' },
    ],
  };
  const dec = C.lignesPourMois(modele, '2026-12', () => `id${n++}`);
  assert.deepEqual(dec.map((l) => l.libelle), ['A', 'B']);
  assert.equal(dec[0].modeleId, 'm1');
  // Copie indépendante : modifier le modèle ne change pas le mois.
  modele.lignes[1].sousPostes[0].montant = 1;
  assert.equal(dec[0].sousPostes[0].montant, e(30));
  const jan = C.lignesPourMois(modele, '2027-01', () => `id${n++}`);
  assert.deepEqual(jan[2].echeance, { numero: 1, total: 2 });
});

// ---------- Bilan ----------

test('bilan de mois : reste réel = paye − total des mouvements', () => {
  const b = C.bilanMois(moisExemple());
  assert.equal(b.fraisDebites, e(45));
  assert.equal(b.loisirsDepenses, e(80));
  assert.equal(b.resteReel, e(2500 - 45 - 80));
  assert.deepEqual(b.nonDebitees.map((l) => l.libelle), ['Loyer']);
});

// ---------- Rappel de sauvegarde ----------

test('rappel de sauvegarde', () => {
  const maintenant = '2026-12-07T10:00:00.000Z';
  assert.equal(C.rappelSauvegarde({ aDesDonnees: false }, maintenant), false);
  assert.equal(C.rappelSauvegarde({ aDesDonnees: true, derniereSauvegarde: null }, maintenant), true);
  assert.equal(C.rappelSauvegarde({ aDesDonnees: true, derniereSauvegarde: '2026-11-01T10:00:00.000Z' }, maintenant), true);
  assert.equal(C.rappelSauvegarde({
    aDesDonnees: true, derniereSauvegarde: '2026-12-02T10:00:00.000Z', dernierMoisCreeLe: '2026-12-01T09:00:00.000Z',
  }, maintenant), false);
  assert.equal(C.rappelSauvegarde({
    aDesDonnees: true, derniereSauvegarde: '2026-12-02T10:00:00.000Z', dernierMoisCreeLe: '2026-12-03T09:00:00.000Z',
  }, maintenant), true);
});

test('écran Frais : débits à venir triés par jour, débités en bas', () => {
  const m = moisExemple();
  m.lignes.push({ id: 'd', libelle: 'Box', type: 'debit', prevu: e(40), jour: 4, mouvements: [] });
  const s = C.sectionsFrais(m);
  assert.deepEqual(s.aDebiter.map((l) => l.libelle), ['Box', 'Loyer']);
  assert.deepEqual(s.enveloppes.map((l) => l.libelle), ['Coiffeur']);
  assert.deepEqual(s.debites.map((l) => l.libelle), ['Téléphone']);
  assert.equal(s.totalADebiter, e(740));
  assert.equal(s.restantEnveloppes, e(60));
  assert.equal(s.ecartDebites, e(-5));
  // Les trois parties redonnent les frais restants du solde attendu.
  assert.equal(s.totalADebiter + s.restantEnveloppes + s.ecartDebites, C.montantsMois(m).fraisRestants);
});

test('aperçu d\'un nouveau mois : frais, échéances, reste prévu, loisirs par semaine', () => {
  const modele = {
    lignes: [
      { id: 'a', libelle: 'Loyer', type: 'debit', prevu: e(700), ordre: 0 },
      { id: 'b', libelle: 'Courses', type: 'enveloppe', prevu: e(200), ordre: 1 },
      { id: 'c', libelle: 'Télé', type: 'echelonne', prevu: e(150), ordre: 2, nbEcheances: 3, moisDepart: '2026-11' },
    ],
  };
  const a = C.apercuNouveauMois(modele, '2026-12', e(2500), e(600));
  assert.equal(a.fraisPrevus, e(1050));
  assert.deepEqual(a.echeances, [{ libelle: 'Télé', prevu: e(150), numero: 2, total: 3 }]);
  assert.equal(a.restePrevu, e(2500 - 1050 - 600));
  assert.equal(a.nbSemaines, 4);
  assert.equal(a.loisirsParSemaine, e(150));
  const fev = C.apercuNouveauMois(modele, '2027-02', e(1000), e(500));
  assert.equal(fev.echeances.length, 0);
  assert.equal(fev.restePrevu, e(1000 - 900 - 500)); // négatif : à corriger avant de créer
});

test('modèle rangé : débits puis enveloppes, du plus gros au plus petit montant', () => {
  const r = C.modeleRange({ lignes: [
    { libelle: 'A', type: 'debit', prevu: e(10) },
    { libelle: 'B', type: 'enveloppe', prevu: e(80) },
    { libelle: 'C', type: 'debit', prevu: e(700) },
    { libelle: 'D', type: 'enveloppe', prevu: e(200) },
    { libelle: 'E', type: 'echelonne', prevu: e(150) },
  ] });
  assert.deepEqual(r.debits.map((l) => l.libelle), ['C', 'A']);
  assert.deepEqual(r.enveloppes.map((l) => l.libelle), ['D', 'B']);
  assert.equal(r.totalDebits, e(710));
  assert.equal(r.totalEnveloppes, e(280));
  assert.equal(r.totalEchelonnes, e(150));
});

// ---------- Projets (budgets à part) ----------

function projetNoel(mode, mois) {
  return {
    id: 'p1', nom: 'Cadeaux de Noël', mode, mois,
    postes: [
      { id: 'a', libelle: 'Mathieu', prevu: e(50), paiement: null },
      { id: 'b', libelle: 'Florian', prevu: e(50), paiement: null },
      { id: 'c', libelle: 'Manon', prevu: e(50), paiement: null },
      { id: 'd', libelle: 'Noélie', prevu: e(50), paiement: null },
    ],
  };
}

test('projet : total, payé, restant', () => {
  const p = projetNoel('apart', []);
  p.postes[0].paiement = { montant: e(47), date: '2026-12-05' };
  assert.deepEqual(C.etatProjet(p), { total: e(200), paye: e(47), restant: e(153), nbPostes: 4, nbPayes: 1 });
});

test('projet à part : ne touche à aucun calcul du mois', () => {
  const p = projetNoel('apart', ['2026-12']);
  assert.deepEqual(C.projetsDuMois([p], '2026-12'), []);
  const p2 = projetNoel('enveloppe', []);
  assert.deepEqual(C.projetsDuMois([p2], '2026-12'), []);
  const m = moisExemple();
  assert.deepEqual(C.montantsMois(m, C.projetsDuMois([p, p2], '2026-12')), C.montantsMois(m));
});

test('projet en enveloppe sur un mois : frais, reste prévu et solde attendu', () => {
  const p = projetNoel('enveloppe', ['2026-12']);
  p.postes[0].paiement = { montant: e(50), date: '2026-12-05' };
  const extras = C.projetsDuMois([p], '2026-12');
  assert.deepEqual(extras.map((x) => [x.part, x.depense, x.restant]), [[e(200), e(50), e(150)]]);
  const sans = C.montantsMois(moisExemple());
  const avec = C.montantsMois(moisExemple(), extras);
  assert.equal(avec.fraisPrevus, sans.fraisPrevus + e(200));
  assert.equal(avec.restePrevu, sans.restePrevu - e(200));
  assert.equal(avec.soldeAttendu, sans.soldeAttendu + e(150));
  assert.equal(C.bilanMois(moisExemple(), extras).resteReel, C.bilanMois(moisExemple()).resteReel - e(50));
  assert.ok(C.mouvementsDuMois(moisExemple(), extras).some((m) => m.destination === 'Cadeaux de Noël' && m.montant === e(50)));
});

test('projet mis de côté : baisse seulement le reste prévu', () => {
  const p = projetNoel('cote', ['2026-12']);
  p.postes[0].paiement = { montant: e(50), date: '2026-12-05' };
  const sans = C.montantsMois(moisExemple());
  const avec = C.montantsMois(moisExemple(), C.projetsDuMois([p], '2026-12'));
  assert.equal(avec.restePrevu, sans.restePrevu - e(200));
  assert.equal(avec.fraisPrevus, sans.fraisPrevus);
  assert.equal(avec.soldeAttendu, sans.soldeAttendu);
  assert.equal(avec.misDeCote, e(200));
});

test('projet sur plusieurs mois : parts égales, le non-dépensé passe au mois suivant une fois le mois terminé', () => {
  const p = projetNoel('enveloppe', ['2027-01', '2026-12']);
  const enDec = '2026-12-15';
  const enJanv = '2027-01-05';
  let r = C.repartitionProjet(p, undefined, enDec);
  assert.deepEqual(r.map((x) => [x.cle, x.part]), [['2026-12', e(100)], ['2027-01', e(100)]]);
  // Décembre : 60 € dépensés. Tant que Décembre est en cours, Janvier garde 100 € ; une fois terminé, 140 €.
  p.postes[0].paiement = { montant: e(60), date: '2026-12-10' };
  assert.equal(C.repartitionProjet(p, undefined, enDec)[1].part, e(100));
  r = C.repartitionProjet(p, undefined, enJanv);
  assert.deepEqual(r.map((x) => [x.part, x.depense]), [[e(100), e(60)], [e(140), 0]]);
  // Décembre : 130 € dépensés (dépassement) → Janvier n'a plus que 70 €, tout de suite.
  p.postes[1].paiement = { montant: e(70), date: '2026-12-12' };
  assert.equal(C.repartitionProjet(p, undefined, enDec)[1].part, e(70));
  assert.equal(C.repartitionProjet(p, undefined, enJanv)[1].part, e(70));
  // Un achat daté hors des mois choisis va au mois choisi suivant, sinon au dernier.
  p.postes[2].paiement = { montant: e(10), date: '2026-11-15' };
  p.postes[3].paiement = { montant: e(10), date: '2027-03-01' };
  r = C.repartitionProjet(p, undefined, enJanv);
  assert.equal(r[0].depense, e(140));
  assert.equal(r[1].depense, e(10));
});

test('projet sur 3 mois : centimes répartis, total exact', () => {
  const p = projetNoel('cote', ['2026-12', '2027-01', '2027-02']);
  p.postes = [{ id: 'x', libelle: 'Total', prevu: 10000, paiement: null }];
  const r = C.repartitionProjet(p);
  assert.deepEqual(r.map((x) => x.part), [3333, 3333, 3334]);
});

test('aperçu d\'un nouveau mois avec un projet intégré', () => {
  const modele = { lignes: [{ id: 'a', libelle: 'Loyer', type: 'debit', prevu: e(700), ordre: 0 }] };
  const a = C.apercuNouveauMois(modele, '2026-12', e(2000), e(400), [
    { nom: 'Noël', mode: 'enveloppe', part: e(200) }, { nom: 'Vacances', mode: 'cote', part: e(100) }]);
  assert.equal(a.fraisPrevus, e(900));
  assert.equal(a.misDeCote, e(100));
  assert.equal(a.restePrevu, e(2000 - 900 - 400 - 100));
});

test('rappel de sauvegarde du modèle', () => {
  assert.equal(C.modeleASauvegarder({ modeleModifieLe: null, derniereSauvegarde: null }), false);
  assert.equal(C.modeleASauvegarder({ modeleModifieLe: '2026-12-07T10:00:00.000Z', derniereSauvegarde: null }), true);
  assert.equal(C.modeleASauvegarder({ modeleModifieLe: '2026-12-07T10:00:00.000Z', derniereSauvegarde: '2026-12-07T09:00:00.000Z' }), true);
  assert.equal(C.modeleASauvegarder({ modeleModifieLe: '2026-12-07T10:00:00.000Z', derniereSauvegarde: '2026-12-07T11:00:00.000Z' }), false);
});

// ---------- Règles du mois réglables ----------

test('jour de paye : le N du mois précédent, ou le dernier jour du mois précédent (vendredi d\'avant si week-end)', () => {
  assert.equal(C.jourDePayeParDefaut('2026-12', { type: 'jour', jour: 25 }), '2026-11-25'); // mercredi
  assert.equal(C.jourDePayeParDefaut('2027-01', { type: 'jour', jour: 26 }), '2026-12-25'); // 26/12 = samedi → vendredi 25
  assert.equal(C.jourDePayeParDefaut('2026-12', { type: 'dernierOuvre' }), '2026-11-30'); // lundi
  assert.equal(C.jourDePayeParDefaut('2027-02', { type: 'dernierOuvre' }), '2027-01-29'); // 31/01 = dimanche → vendredi 29
  assert.equal(C.jourDePayeParDefaut('2027-03', { type: 'jour', jour: 31 }), '2027-02-26'); // 28/02 = dimanche → vendredi 26
  assert.equal(C.jourDePayeParDefaut('2026-11'), '2026-10-30'); // règle d'origine inchangée
  const p = C.periodeMois('2026-12', null, null, { type: 'jour', jour: 25 });
  assert.deepEqual(p, { debut: '2026-11-25', fin: '2026-12-25' });
});

test('non-dépensé : reste dans le mois (règle d\'origine)', () => {
  const r = C.budgetsSemaines(e(400), 4, [e(80), 0, 0, 0], { nonDepense: 'mois', depassement: 'suivante' });
  assert.deepEqual(r.map((s) => s.budget), [e(100), e(100), e(100), e(100)]);
});

test('non-dépensé : passe à la semaine suivante', () => {
  const r = C.budgetsSemaines(e(400), 4, [e(80), e(100), 0, 0], { nonDepense: 'suivante', depassement: 'suivante' });
  assert.deepEqual(r.map((s) => s.budget), [e(100), e(120), e(120), e(220)]);
  assert.equal(r[1].ajustement, e(20));
});

test('non-dépensé : réparti sur les semaines restantes', () => {
  const r = C.budgetsSemaines(e(400), 4, [e(70), 0, 0, 0], { nonDepense: 'repartir', depassement: 'suivante' });
  assert.deepEqual(r.map((s) => s.budget), [e(100), e(110), e(110) + e(55), e(110) + e(55) + e(165)]);
});

test('dépassement : réparti sur les semaines restantes', () => {
  const r = C.budgetsSemaines(e(400), 4, [e(130), e(90), 0, 0], { nonDepense: 'mois', depassement: 'repartir' });
  assert.deepEqual(r.map((s) => s.budget), [e(100), e(90), e(90), e(90)]);
  assert.equal(r[1].report, e(10));
});

test('dépassement réparti : centimes exacts', () => {
  const r = C.budgetsSemaines(e(300), 3, [e(110), 0, 0], { nonDepense: 'mois', depassement: 'repartir' });
  assert.deepEqual(r.map((s) => s.budget), [e(100), e(95), e(95)]);
  const r2 = C.budgetsSemaines(10000, 4, [10001, 0, 0, 0], { nonDepense: 'mois', depassement: 'repartir' });
  // 7 501 de dépassement pour 7 500 restants : il manque 1 centime, qui reste dû jusqu'à la dernière semaine.
  assert.deepEqual(r2.slice(1).map((s) => s.budget), [-1, -1, -1]);
  assert.equal(r2[3].depassement, 1);
});

test('débit prévu quand le mois commence le 25 du mois précédent', () => {
  const periode = { debut: '2026-11-25', fin: '2026-12-25' };
  assert.equal(C.dateDebitPrevue('2026-12', 28, periode), '2026-11-28');
  assert.equal(C.dateDebitPrevue('2026-12', 5, periode), '2026-12-05');
  const m = { cle: '2026-12', regles: { paye: { type: 'jour', jour: 25 } }, lignes: [
    { id: 'a', libelle: 'Box', type: 'debit', prevu: 100, jour: 28, mouvements: [] }] };
  assert.equal(C.aVerifier(m, '2026-11-29', periode).length, 1);
});

test('loisirs du mois avec les règles du mois', () => {
  const mois = {
    cle: '2026-12', loisirsBudget: e(400), lignes: [],
    regles: { paye: { type: 'premier' }, nonDepense: 'suivante', depassement: 'suivante' },
    loisirs: [{ montant: e(60), date: '2026-12-02' }],
  };
  const l = C.etatLoisirs(mois, null, '2026-12-08');
  assert.equal(l.semaines[1].budget, e(140));
});
