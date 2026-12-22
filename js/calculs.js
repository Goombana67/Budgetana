// Calculs de l'appli Budget — module pur : aucun accès au DOM ni au stockage.
// Montants en centimes (entiers). Dates au format 'AAAA-MM-JJ', mois au format 'AAAA-MM'.
// Voir docs/cahier-des-charges.md, section 5.

const MS_JOUR = 86400000;

export const TYPES = {
  debit: 'Débit unique',
  enveloppe: 'Enveloppe',
  echelonne: 'Paiement échelonné',
};

const NOMS_MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet',
  'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const NOMS_JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

// ---------- Montants ----------

/** Lit un montant saisi (« 12 », « 12,5 », « 1 234,56 », « -5 ») et le rend en centimes, ou null. */
export function parseMontant(texte) {
  if (texte === null || texte === undefined) return null;
  let s = String(texte).trim().replace(/[\s  €]/g, '').replace('−', '-');
  if (s === '') return null;
  s = s.replace(',', '.');
  if (!/^-?\d+(\.\d{0,2})?$/.test(s) && !/^-?\.\d{1,2}$/.test(s)) return null;
  const negatif = s.startsWith('-');
  if (negatif) s = s.slice(1);
  const [ent, dec = ''] = s.split('.');
  const cents = Number(ent || '0') * 100 + Number((dec + '00').slice(0, 2));
  return negatif ? -cents : cents;
}

/** Affiche des centimes au format français : 1 234,56 € (moins typographique si négatif). */
export function formatMontant(cents, { symbole = true } = {}) {
  const c = Math.round(Number(cents) || 0);
  const negatif = c < 0;
  const abs = Math.abs(c);
  const euros = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const dec = String(abs % 100).padStart(2, '0');
  return (negatif ? '−' : '') + euros + ',' + dec + (symbole ? ' €' : '');
}

/** Centimes → texte modifiable dans un champ (« 12,50 »). */
export function montantPourSaisie(cents) {
  if (cents === null || cents === undefined) return '';
  return formatMontant(cents, { symbole: false }).replace(/ /g, '').replace('−', '-');
}

export function somme(liste, f = (x) => x) {
  return liste.reduce((t, x) => t + (Number(f(x)) || 0), 0);
}

// ---------- Dates ----------

export function versDate(iso) {
  const [a, m, j] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j));
}
export function versISO(d) {
  return d.toISOString().slice(0, 10);
}
export function ajouterJours(iso, n) {
  return versISO(new Date(versDate(iso).getTime() + n * MS_JOUR));
}
/** 0 = dimanche … 6 = samedi */
export function jourSemaine(iso) {
  return versDate(iso).getUTCDay();
}
export function ecartJours(a, b) {
  return Math.round((versDate(b) - versDate(a)) / MS_JOUR);
}
/** Date du jour en heure locale de l'appareil. */
export function aujourdhuiISO(maintenant = new Date()) {
  const a = maintenant.getFullYear();
  const m = String(maintenant.getMonth() + 1).padStart(2, '0');
  const j = String(maintenant.getDate()).padStart(2, '0');
  return `${a}-${m}-${j}`;
}
export function formatDateCourte(iso) {
  if (!iso) return '';
  const [, m, j] = iso.split('-');
  return `${j}/${m}`;
}
export function formatDateLongue(iso) {
  if (!iso) return '';
  const [a, m, j] = iso.split('-');
  return `${NOMS_JOURS[jourSemaine(iso)]} ${j}/${m}/${a}`;
}

/** Date dite simplement par rapport à aujourd'hui : « aujourd'hui », « hier », « dans 6 jours », sinon « lun. 21/12 ». */
export function dateRelative(iso, aujourdhui, { avenir = false } = {}) {
  if (!iso) return '';
  const n = ecartJours(aujourdhui, iso);
  if (n === 0) return 'aujourd\'hui';
  if (n === -1) return 'hier';
  if (n === 1) return 'demain';
  if (avenir) return n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`;
  return formatDateLongue(iso).slice(0, -5);
}

// ---------- Mois ----------

export function moisSuivant(cle) {
  let [a, m] = cle.split('-').map(Number);
  m += 1;
  if (m > 12) { m = 1; a += 1; }
  return `${a}-${String(m).padStart(2, '0')}`;
}
export function moisPrecedent(cle) {
  let [a, m] = cle.split('-').map(Number);
  m -= 1;
  if (m < 1) { m = 12; a -= 1; }
  return `${a}-${String(m).padStart(2, '0')}`;
}
/** Nombre de mois de a vers b (b − a). */
export function ecartMois(a, b) {
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return (yb - ya) * 12 + (mb - ma);
}
export function libelleMois(cle) {
  const [a, m] = cle.split('-').map(Number);
  return `${NOMS_MOIS[m - 1]} ${a}`;
}
export function joursDansMois(cle) {
  const [a, m] = cle.split('-').map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

// ---------- Règles du mois ----------

/**
 * Règles réglables (Réglages → Règles du mois). Les valeurs par défaut sont les règles d'origine.
 * - paye : quand commence le mois.
 *   { type: 'premier' } = le 1er du mois ; { type: 'jour', jour: N } = le N du mois précédent ;
 *   { type: 'dernierOuvre' } = le dernier jour du mois précédent. Week-end → le vendredi d'avant.
 * - nonDepense : ce que devient le budget non dépensé d'une semaine :
 *   'mois' (reste dans le mois), 'suivante' (passe à la semaine suivante), 'repartir' (réparti sur les semaines restantes).
 * - depassement : ce que devient un dépassement : 'suivante' (retiré de la semaine suivante) ou 'repartir'.
 */
export const REGLES_DEFAUT = Object.freeze({
  paye: Object.freeze({ type: 'premier', jour: 25 }),
  nonDepense: 'mois',
  depassement: 'suivante',
});

export function reglesCompletes(regles) {
  const r = regles || {};
  const paye = { ...REGLES_DEFAUT.paye, ...(r.paye || {}) };
  if (!['premier', 'jour', 'dernierOuvre'].includes(paye.type)) paye.type = 'premier';
  paye.jour = Math.min(31, Math.max(1, Math.round(Number(paye.jour) || 25)));
  return {
    paye,
    nonDepense: ['mois', 'suivante', 'repartir'].includes(r.nonDepense) ? r.nonDepense : REGLES_DEFAUT.nonDepense,
    depassement: ['suivante', 'repartir'].includes(r.depassement) ? r.depassement : REGLES_DEFAUT.depassement,
  };
}

// ---------- Période de paye et semaines ----------

function avantWeekEnd(iso) {
  const js = jourSemaine(iso);
  if (js === 6) return ajouterJours(iso, -1);
  if (js === 0) return ajouterJours(iso, -2);
  return iso;
}

/**
 * Jour de paye du mois selon la règle (voir REGLES_DEFAUT). Par défaut : le 1er du mois ;
 * s'il tombe un samedi ou un dimanche, le vendredi qui précède.
 */
export function jourDePayeParDefaut(cle, reglePaye = REGLES_DEFAUT.paye) {
  const r = reglePaye || REGLES_DEFAUT.paye;
  if (r.type === 'jour' || r.type === 'dernierOuvre') {
    const prec = moisPrecedent(cle);
    const dernier = joursDansMois(prec);
    const j = r.type === 'dernierOuvre' ? dernier : Math.min(Math.max(1, r.jour || 25), dernier);
    return avantWeekEnd(`${prec}-${String(j).padStart(2, '0')}`);
  }
  return avantWeekEnd(`${cle}-01`);
}

/**
 * Période du mois : du jour de paye de M (inclus) au jour de paye de M+1 (exclu).
 * payeDate / payeDateSuivant : jour de paye saisi à la main (ou null).
 * reglePaye / reglePayeSuivant : règle du jour de paye de M et de M+1 (par défaut celle de M).
 */
export function periodeMois(cle, payeDate = null, payeDateSuivant = null, reglePaye = REGLES_DEFAUT.paye, reglePayeSuivant = null) {
  return {
    debut: payeDate || jourDePayeParDefaut(cle, reglePaye),
    fin: payeDateSuivant || jourDePayeParDefaut(moisSuivant(cle), reglePayeSuivant || reglePaye),
  };
}

export function compterSamedis(debut, fin) {
  let n = 0;
  for (let d = debut; d < fin; d = ajouterJours(d, 1)) if (jourSemaine(d) === 6) n += 1;
  return n;
}

/**
 * Découpe la période en semaines. La semaine 1 commence le jour de paye ; chaque semaine
 * se termine le dimanche qui suit son samedi ; les jours après le dernier dimanche
 * rejoignent la dernière semaine.
 * nbManuel : nombre de semaines saisi à la main (ou null) — borné aux découpages possibles.
 * Renvoie { semaines: [{numero, debut, fin (inclus)}], nbAuto, nbMax }.
 */
export function decouperSemaines(debut, fin, nbManuel = null) {
  const nbAuto = Math.max(1, compterSamedis(debut, fin));
  const coupures = [];
  for (let d = debut; d < fin; d = ajouterJours(d, 1)) {
    const lendemain = ajouterJours(d, 1);
    if (jourSemaine(d) === 0 && ajouterJours(d, -1) >= debut && lendemain < fin) coupures.push(d);
  }
  const nbMax = coupures.length + 1;
  let nb = nbManuel ? Math.round(nbManuel) : nbAuto;
  nb = Math.min(Math.max(1, nb), nbMax);
  const semaines = [];
  let depart = debut;
  for (let i = 0; i < nb - 1; i += 1) {
    semaines.push({ numero: i + 1, debut: depart, fin: coupures[i] });
    depart = ajouterJours(coupures[i], 1);
  }
  semaines.push({ numero: nb, debut: depart, fin: ajouterJours(fin, -1) });
  return { semaines, nbAuto, nbMax };
}

/** Index (0…) de la semaine d'une date ; une date hors période va à la première ou dernière semaine. */
export function indexSemaine(semaines, date) {
  if (date < semaines[0].debut) return 0;
  for (let i = 0; i < semaines.length; i += 1) if (date <= semaines[i].fin) return i;
  return semaines.length - 1;
}

/** Partage un montant (centimes, signe conservé) en n parts ; les centimes restants vont aux premières parts. */
function partager(montant, n) {
  const signe = montant < 0 ? -1 : 1;
  const abs = Math.abs(montant);
  const part = Math.floor(abs / n);
  const reste = abs - part * n;
  return Array.from({ length: n }, (_, i) => signe * (part + (i < reste ? 1 : 0)));
}

/**
 * Budgets loisirs par semaine. Base = budget ÷ nombre de semaines (centimes restants
 * répartis sur les premières semaines). Écart d'une semaine = son budget − ses dépenses :
 * - écart positif (non dépensé) selon regles.nonDepense : 'mois' rien, 'suivante' +écart à la semaine suivante,
 *   'repartir' +écart partagé entre les semaines restantes ;
 * - écart négatif (dépassement) selon regles.depassement : 'suivante' −dépassement à la semaine suivante,
 *   'repartir' −dépassement partagé entre les semaines restantes.
 * La dernière semaine ne reporte rien : son dépassement est le dépassement du mois.
 * Règles par défaut : budget(n) = base − max(0, dépenses(n−1) − budget(n−1)).
 */
export function budgetsSemaines(budgetLoisirs, nb, depenses, regles = REGLES_DEFAUT) {
  const r = reglesCompletes(regles);
  const bases = partager(budgetLoisirs, nb);
  const ajustements = Array(nb).fill(0);
  const resultat = [];
  for (let i = 0; i < nb; i += 1) {
    const budget = bases[i] + ajustements[i];
    const depense = depenses[i] || 0;
    const ecart = budget - depense;
    const depassement = Math.max(0, -ecart);
    resultat.push({
      base: bases[i],
      ajustement: ajustements[i],
      report: Math.max(0, -ajustements[i]),
      budget,
      depense,
      restant: ecart,
      depassement,
    });
    const restantes = nb - i - 1;
    if (!restantes || ecart === 0) continue;
    const regle = ecart > 0 ? r.nonDepense : r.depassement;
    if (regle === 'suivante') ajustements[i + 1] += ecart;
    else if (regle === 'repartir') partager(ecart, restantes).forEach((v, k) => { ajustements[i + 1 + k] += v; });
  }
  return resultat;
}

// ---------- Lignes ----------

export function depenseLigne(ligne) {
  return somme(ligne.mouvements || [], (m) => m.montant);
}
export function restantLigne(ligne) {
  return (ligne.prevu || 0) - depenseLigne(ligne);
}
export function estDebitee(ligne) {
  return (ligne.mouvements || []).length > 0;
}
export function estTypeDebit(ligne) {
  return ligne.type === 'debit' || ligne.type === 'echelonne';
}
export function prevuDepuisSousPostes(sousPostes) {
  return somme(sousPostes || [], (s) => s.montant);
}

/** Échéance d'un paiement échelonné pour un mois donné : { numero, total } ou null. */
export function echeanceDansMois(ligne, cle) {
  if (ligne.type !== 'echelonne' || !ligne.moisDepart || !ligne.nbEcheances) return null;
  const k = ecartMois(ligne.moisDepart, cle);
  if (k < 0 || k >= ligne.nbEcheances) return null;
  return { numero: k + 1, total: ligne.nbEcheances };
}

/** État d'un paiement échelonné par rapport à un mois : 'a-venir', 'en-cours' ou 'termine'. */
export function etatEchelonne(ligne, cle) {
  const k = ecartMois(ligne.moisDepart, cle);
  if (k < 0) return 'a-venir';
  if (k >= ligne.nbEcheances) return 'termine';
  return 'en-cours';
}

/** Lignes du modèle à copier dans un mois (les échelonnés seulement pour leurs mois). */
export function lignesPourMois(modele, cle, genId) {
  const res = [];
  const lignes = [...(modele.lignes || [])].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
  for (const l of lignes) {
    let echeance = null;
    if (l.type === 'echelonne') {
      echeance = echeanceDansMois(l, cle);
      if (!echeance) continue;
    }
    res.push({
      id: genId(),
      modeleId: l.id,
      libelle: l.libelle,
      type: l.type,
      prevu: l.prevu,
      categorieId: l.categorieId || null,
      jour: l.jour || null,
      sousPostes: (l.sousPostes || []).map((s) => ({ ...s })),
      echeance,
      ordre: res.length,
      mouvements: [],
    });
  }
  return res;
}

/**
 * Date prévue du débit : le jour J du mois (ramené au dernier jour si le mois est plus court).
 * Quand le mois commence dans le mois précédent (règle « jour » ou « dernier jour »), et qu'une période
 * est donnée, c'est le jour J qui tombe dans la période (ex. période du 25/11 au 24/12 : le 28 → 28/11).
 */
export function dateDebitPrevue(cle, jour, periode = null) {
  if (!jour) return null;
  const date = (c) => `${c}-${String(Math.min(Math.max(1, jour), joursDansMois(c))).padStart(2, '0')}`;
  if (periode && periode.debut.slice(0, 7) < cle) {
    const avant = date(periode.debut.slice(0, 7));
    if (avant >= periode.debut && avant < periode.fin) return avant;
  }
  return date(cle);
}

/** Règle du jour de paye qui fait commencer le mois avant le 1er ? */
export function moisDecale(mois) {
  return reglesCompletes(mois && mois.regles).paye.type !== 'premier';
}

// ---------- Montants du mois ----------

/**
 * Montants du mois. `projets` : parts des projets intégrés à ce mois (voir projetsDuMois) ;
 * vide par défaut, car un projet reste à part tant que l'utilisateur ne l'intègre pas.
 * - mode « enveloppe » : la part compte comme une ligne de frais (prévu = part, dépenses = achats du mois) ;
 * - mode « cote » (mis de côté) : la part baisse seulement le reste prévu.
 */
export function montantsMois(mois, projets = []) {
  const lignes = mois.lignes || [];
  const enveloppes = projets.filter((p) => p.mode === 'enveloppe');
  const deCote = projets.filter((p) => p.mode === 'cote');
  const fraisPrevus = somme(lignes, (l) => l.prevu) + somme(enveloppes, (p) => p.part);
  const fraisDepenses = somme(lignes, depenseLigne) + somme(enveloppes, (p) => p.depense);
  const restantsLignes = somme(lignes, restantLigne) + somme(enveloppes, (p) => p.restant);
  const misDeCote = somme(deCote, (p) => p.part);
  const loisirsBudget = mois.loisirsBudget || 0;
  const loisirsDepenses = somme(mois.loisirs || [], (m) => m.montant);
  const loisirsRestants = loisirsBudget - loisirsDepenses;
  return {
    paye: mois.paye || 0,
    fraisPrevus,
    fraisDepenses,
    fraisRestants: restantsLignes,
    misDeCote,
    loisirsBudget,
    loisirsDepenses,
    loisirsRestants,
    restePrevu: (mois.paye || 0) - fraisPrevus - loisirsBudget - misDeCote,
    soldeAttendu: restantsLignes + loisirsRestants,
  };
}

/** Lignes regroupées par catégorie (ordre des catégories du mois, « Sans catégorie » à la fin). */
export function regrouperParCategorie(mois) {
  const cats = mois.categories || [];
  const lignes = [...(mois.lignes || [])].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
  const groupes = cats.map((c) => ({ categorie: c, lignes: [] }));
  const sans = { categorie: null, lignes: [] };
  for (const l of lignes) {
    const g = groupes.find((x) => x.categorie.id === l.categorieId);
    (g || sans).lignes.push(l);
  }
  if (sans.lignes.length) groupes.push(sans);
  return groupes
    .filter((g) => g.lignes.length)
    .map((g) => ({
      ...g,
      prevu: somme(g.lignes, (l) => l.prevu),
      depense: somme(g.lignes, depenseLigne),
      restant: somme(g.lignes, restantLigne),
    }));
}

/**
 * Lignes du mois réparties pour l'écran Frais : débits à venir (triés par jour), enveloppes,
 * puis débits déjà passés en bas. Totaux de chaque partie.
 */
export function sectionsFrais(mois) {
  const lignes = [...(mois.lignes || [])].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
  const parJour = (a, b) => (a.jour || 99) - (b.jour || 99) || (a.ordre ?? 0) - (b.ordre ?? 0);
  const aDebiter = lignes.filter((l) => estTypeDebit(l) && !estDebitee(l)).sort(parJour);
  const enveloppes = lignes.filter((l) => !estTypeDebit(l));
  const debites = lignes.filter((l) => estTypeDebit(l) && estDebitee(l)).sort(parJour);
  return {
    aDebiter,
    enveloppes,
    debites,
    totalADebiter: somme(aDebiter, restantLigne),
    restantEnveloppes: somme(enveloppes, restantLigne),
    totalDebite: somme(debites, depenseLigne),
    ecartDebites: somme(debites, restantLigne),
  };
}

/** Débits uniques dont le jour prévu est passé sans être marqués débités. */
export function aVerifier(mois, aujourdhui, periode = null) {
  const p = moisDecale(mois) ? periode : null;
  return (mois.lignes || [])
    .filter((l) => estTypeDebit(l) && l.jour && !estDebitee(l))
    .map((l) => ({ ligne: l, date: dateDebitPrevue(mois.cle, l.jour, p) }))
    .filter((x) => aujourdhui > x.date)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Tous les mouvements du mois (lignes, loisirs et achats des projets intégrés en enveloppe), du plus récent au plus ancien. */
export function mouvementsDuMois(mois, projets = []) {
  const tous = [];
  for (const p of projets.filter((x) => x.mode === 'enveloppe')) {
    for (const a of p.achats || []) {
      tous.push({ id: a.posteId, montant: a.montant, date: a.date, note: a.libelle, ligneId: null, projetId: p.id, destination: p.nom });
    }
  }
  for (const l of mois.lignes || []) {
    for (const m of l.mouvements || []) tous.push({ ...m, ligneId: l.id, destination: l.libelle });
  }
  for (const m of mois.loisirs || []) tous.push({ ...m, ligneId: null, destination: 'Loisirs' });
  return tous.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.creeLe || '') < (a.creeLe || '') ? -1 : 1;
  });
}
export function derniersMouvements(mois, n = 10, projets = []) {
  return mouvementsDuMois(mois, projets).slice(0, n);
}

/** Mouvements (déjà triés) regroupés par jour, avec le total de chaque jour. */
export function regrouperParJour(mouvements) {
  const jours = [];
  for (const m of mouvements) {
    let j = jours[jours.length - 1];
    if (!j || j.date !== m.date) { j = { date: m.date, mouvements: [] }; jours.push(j); }
    j.mouvements.push(m);
  }
  return jours.map((j) => ({ ...j, total: somme(j.mouvements, (m) => m.montant) }));
}

/** Texte sans accents ni majuscules, pour comparer. */
export function normaliser(texte) {
  return String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Recherche dans les mouvements : note, destination ou montant (« 12,5 » trouve 12,50 €). */
export function filtrerMouvements(mouvements, recherche) {
  const q = normaliser(recherche);
  if (!q) return mouvements;
  const chiffres = q.replace(/[\s€]/g, '').replace('.', ',');
  const montant = /^\d+(,\d{0,2})?$/.test(chiffres);
  return mouvements.filter((m) => normaliser(`${m.note || ''} ${m.destination || ''}`).includes(q)
    || (montant && montantPourSaisie(Math.abs(m.montant)).startsWith(chiffres)));
}

/**
 * Le mois tel qu'il serait avec une dépense de plus, sans rien enregistrer (aperçu pendant la saisie).
 * `remplace` : identifiant du mouvement en cours de modification, compté à sa nouvelle valeur.
 */
export function simulerDepense(mois, { montant, date, ligneId = null, remplace = null }) {
  const sans = (liste) => (liste || []).filter((m) => m.id !== remplace);
  const mvt = { id: 'simulation', montant, date, note: '' };
  return {
    ...mois,
    lignes: (mois.lignes || []).map((l) => ({
      ...l, mouvements: l.id === ligneId ? [...sans(l.mouvements), mvt] : sans(l.mouvements),
    })),
    loisirs: ligneId ? sans(mois.loisirs) : [...sans(mois.loisirs), mvt],
  };
}

// ---------- Loisirs par semaine ----------

/** Ce qu'on peut dépenser par jour, d'aujourd'hui à la fin (incluse), arrondi à l'euro du dessous. Null s'il ne reste rien. */
export function parJour(restant, aujourdhui, fin) {
  const jours = ecartJours(aujourdhui, fin) + 1;
  if (restant <= 0 || jours < 1) return null;
  return { jours, montant: Math.floor(restant / jours / 100) * 100 };
}

/**
 * État des loisirs du mois : semaines avec budget, dépensé, restant, mouvements,
 * semaine en cours (index ou null si la période est terminée) et dépassement du mois.
 */
export function etatLoisirs(mois, payeDateSuivant, aujourdhui, periodeConnue = null) {
  const regles = reglesCompletes(mois.regles);
  const periode = periodeConnue || periodeMois(mois.cle, mois.payeDate, payeDateSuivant, regles.paye);
  const { semaines, nbAuto, nbMax } = decouperSemaines(periode.debut, periode.fin, mois.nbSemaines);
  const mouvementsParSemaine = semaines.map(() => []);
  for (const m of mois.loisirs || []) mouvementsParSemaine[indexSemaine(semaines, m.date)].push(m);
  const depenses = mouvementsParSemaine.map((liste) => somme(liste, (m) => m.montant));
  const budgets = budgetsSemaines(mois.loisirsBudget || 0, semaines.length, depenses, regles);
  let indexCourant = null;
  if (aujourdhui < periode.debut) indexCourant = 0;
  else if (aujourdhui < periode.fin) indexCourant = indexSemaine(semaines, aujourdhui);
  const liste = semaines.map((s, i) => ({
    ...s,
    ...budgets[i],
    mouvements: [...mouvementsParSemaine[i]].sort((a, b) => (a.date < b.date ? 1 : -1)),
  }));
  return {
    periode,
    regles,
    semaines: liste,
    nbAuto,
    nbMax,
    indexCourant,
    depassementMois: liste[liste.length - 1].depassement,
  };
}

// ---------- Modèle ----------

/** Lignes du modèle rangées pour l'affichage : débits, enveloppes, paiements échelonnés, chacun du plus gros au plus petit montant. */
export function modeleRange(modele) {
  const parMontant = (a, b) => (b.prevu || 0) - (a.prevu || 0) || String(a.libelle).localeCompare(String(b.libelle), 'fr');
  const lignes = modele.lignes || [];
  const debits = lignes.filter((l) => l.type === 'debit').sort(parMontant);
  const enveloppes = lignes.filter((l) => l.type === 'enveloppe').sort(parMontant);
  const echelonnes = lignes.filter((l) => l.type === 'echelonne').sort(parMontant);
  return {
    debits,
    enveloppes,
    echelonnes,
    totalDebits: somme(debits, (l) => l.prevu),
    totalEnveloppes: somme(enveloppes, (l) => l.prevu),
    totalEchelonnes: somme(echelonnes, (l) => l.prevu),
  };
}

// ---------- Aperçu d'un nouveau mois ----------

/**
 * Ce que donnera un mois avant de le créer : frais prévus copiés du modèle (dont les
 * paiements échelonnés du mois), reste prévu, et budget loisirs par semaine.
 */
export function apercuNouveauMois(modele, cle, paye, loisirsBudget, projets = [], regles = REGLES_DEFAUT, payeDate = null) {
  const lignes = lignesPourMois(modele, cle, () => '');
  const projEnveloppe = projets.filter((p) => p.mode === 'enveloppe');
  const projCote = projets.filter((p) => p.mode === 'cote');
  const fraisPrevus = somme(lignes, (l) => l.prevu) + somme(projEnveloppe, (p) => p.part);
  const misDeCote = somme(projCote, (p) => p.part);
  const r = reglesCompletes(regles);
  const periode = periodeMois(cle, payeDate, null, r.paye);
  const { semaines } = decouperSemaines(periode.debut, periode.fin);
  const loisirs = Math.max(0, loisirsBudget || 0);
  return {
    periode,
    nbLignes: lignes.length,
    nbProjets: projEnveloppe.length,
    fraisPrevus,
    echeances: lignes.filter((l) => l.echeance)
      .map((l) => ({ libelle: l.libelle, prevu: l.prevu, numero: l.echeance.numero, total: l.echeance.total })),
    projets: projets.map((p) => ({ nom: p.nom, mode: p.mode, part: p.part })),
    misDeCote,
    restePrevu: (paye || 0) - fraisPrevus - loisirs - misDeCote,
    nbSemaines: semaines.length,
    loisirsParSemaine: budgetsSemaines(loisirs, semaines.length, [])[0].base,
  };
}

// ---------- Projets (budgets à part) ----------

export const MODES_PROJET = {
  apart: 'À part',
  enveloppe: 'Comme une enveloppe',
  cote: 'Mis de côté',
};

export function totalProjet(projet) {
  return somme(projet.postes || [], (p) => p.prevu);
}
export function payeProjet(projet) {
  return somme((projet.postes || []).filter((p) => p.paiement), (p) => p.paiement.montant);
}
export function etatProjet(projet) {
  const total = totalProjet(projet);
  const paye = payeProjet(projet);
  const postes = projet.postes || [];
  return {
    total,
    paye,
    restant: total - paye,
    nbPostes: postes.length,
    nbPayes: postes.filter((p) => p.paiement).length,
  };
}

/** Le projet compte-t-il dans les calculs des mois ? Seulement si l'utilisateur l'a intégré à au moins un mois. */
export function projetIntegre(projet) {
  return projet.mode !== 'apart' && (projet.mois || []).length > 0;
}

/**
 * Répartition d'un projet intégré sur ses mois. Chaque achat est rattaché au mois choisi dont la période
 * le contient, sinon au mois choisi suivant, sinon au dernier. Part d'un mois = (budget total − ce qu'ont pris
 * les mois choisis d'avant) ÷ nombre de mois restants (jamais négative). Un mois d'avant « prend » :
 * - s'il est terminé : ce qui y a été dépensé (le non-dépensé passe aux mois suivants) ;
 * - s'il est en cours ou à venir : sa part, ou plus si on l'a déjà dépassée.
 * periodeDe(cle) → { debut, fin } (fin exclue). aujourdhui : date du jour.
 */
export function repartitionProjet(projet, periodeDe = (cle) => periodeMois(cle), aujourdhui = '0000-01-01') {
  if (!projetIntegre(projet)) return [];
  const mois = [...new Set(projet.mois)].sort();
  const periodes = mois.map((cle) => periodeDe(cle));
  const achats = mois.map(() => []);
  for (const poste of projet.postes || []) {
    if (!poste.paiement) continue;
    let k = periodes.findIndex((p) => poste.paiement.date < p.fin);
    if (k < 0) k = mois.length - 1;
    achats[k].push({ ...poste.paiement, libelle: poste.libelle, posteId: poste.id });
  }
  const total = totalProjet(projet);
  const resultat = [];
  let prisAvant = 0;
  for (let k = 0; k < mois.length; k += 1) {
    const restantAPartager = Math.max(0, total - prisAvant);
    const nbRestants = mois.length - k;
    const part = k === mois.length - 1 ? restantAPartager : Math.floor(restantAPartager / nbRestants);
    const depense = somme(achats[k], (a) => a.montant);
    const termine = aujourdhui >= periodes[k].fin;
    resultat.push({ cle: mois[k], part, depense, restant: part - depense, termine, achats: achats[k] });
    prisAvant += termine ? depense : Math.max(part, depense);
  }
  return resultat;
}

/** Parts des projets intégrés à un mois donné, prêtes pour montantsMois / bilanMois. */
export function projetsDuMois(projets, cle, periodeDe = (c) => periodeMois(c), aujourdhui = '0000-01-01') {
  const res = [];
  for (const projet of projets || []) {
    const r = repartitionProjet(projet, periodeDe, aujourdhui).find((x) => x.cle === cle);
    if (r) res.push({ id: projet.id, nom: projet.nom, mode: projet.mode, ...r });
  }
  return res;
}

// ---------- Bilan ----------

export function bilanMois(mois, projets = []) {
  const t = montantsMois(mois, projets);
  return {
    paye: t.paye,
    fraisPrevus: t.fraisPrevus,
    fraisDebites: t.fraisDepenses,
    loisirsPrevus: t.loisirsBudget,
    loisirsDepenses: t.loisirsDepenses,
    misDeCote: t.misDeCote,
    restePrevu: t.restePrevu,
    resteReel: t.paye - t.fraisDepenses - t.loisirsDepenses,
    nonDebitees: (mois.lignes || []).filter((l) => estTypeDebit(l) && !estDebitee(l)),
  };
}

// ---------- Sauvegarde ----------

/** Le modèle a-t-il changé depuis la dernière sauvegarde exportée ? */
export function modeleASauvegarder({ modeleModifieLe, derniereSauvegarde }) {
  if (!modeleModifieLe) return false;
  return !derniereSauvegarde || modeleModifieLe > derniereSauvegarde;
}

/** Rappel de sauvegarde : aucune sauvegarde, plus de 30 jours, ou mois créé depuis. */
export function rappelSauvegarde({ derniereSauvegarde, dernierMoisCreeLe, aDesDonnees }, maintenant) {
  if (!aDesDonnees) return false;
  if (!derniereSauvegarde) return true;
  const ecart = new Date(maintenant) - new Date(derniereSauvegarde);
  if (ecart > 30 * MS_JOUR) return true;
  if (dernierMoisCreeLe && dernierMoisCreeLe > derniereSauvegarde) return true;
  return false;
}
