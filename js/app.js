// Budget — interface. Les écrans affichent les résultats de calculs.js et ne recalculent rien.
import * as C from './calculs.js';
import * as D from './donnees.js';
import { VERSION } from './version.js';

const fm = C.formatMontant;
const $ = (sel, racine = document) => racine.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const cls = (cents) => (cents < 0 ? ' negatif' : '');

let donnees = D.charger();
const etat = { moisVu: null, reordonner: false };
const ECRANS = ['accueil', 'frais', 'loisirs', 'projets', 'projet', 'modele', 'historique', 'reglages'];

// ---------- Outils ----------

function aujourdhui() {
  return C.aujourdhuiISO(new Date());
}
function sauver() {
  try {
    D.enregistrer(donnees);
  } catch (e) {
    toast('Enregistrement impossible : stockage plein ou bloqué.');
  }
}
function modifier(fn) {
  const modeleAvant = JSON.stringify(donnees.modele);
  fn(donnees);
  // Toute modification du modèle est datée, pour rappeler d'en exporter une sauvegarde.
  if (JSON.stringify(donnees.modele) !== modeleAvant) donnees.modeleModifieLe = new Date().toISOString();
  sauver();
  rendre();
}
function modeleASauvegarder() {
  return C.modeleASauvegarder(donnees);
}
function ecranCourant() {
  const h = location.hash.replace('#', '');
  if (h.startsWith('projet-')) return 'projet';
  return ECRANS.includes(h) && h !== 'projet' ? h : 'accueil';
}
function projetOuvert() {
  const id = location.hash.replace('#projet-', '');
  return (donnees.projets || []).find((p) => p.id === id) || null;
}
/** Parts des projets que l'utilisateur a intégrés à ce mois (vide sinon). */
function extras(mois) {
  return mois ? D.projetsDuMois(donnees, mois.cle, aujourdhui()) : [];
}
function moisAffiche() {
  return (etat.moisVu && D.trouverMois(donnees, etat.moisVu)) || D.moisEnCours(donnees);
}
function trouverLigne(mois, id) {
  return mois.lignes.find((l) => l.id === id);
}
function nouveauMouvement(montant, date, note) {
  return { id: D.genId(), montant, date, note: note || '', creeLe: new Date().toISOString() };
}
function categorieNom(cats, id) {
  const c = cats.find((x) => x.id === id);
  return c ? c.nom : '';
}
function dateHeure(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${C.formatDateCourte(C.aujourdhuiISO(d))}/${d.getFullYear()} à ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

let minuterieToast;
function toast(message) {
  const t = $('#toast');
  t.textContent = message;
  t.classList.add('visible');
  clearTimeout(minuterieToast);
  minuterieToast = setTimeout(() => t.classList.remove('visible'), 2600);
}

// ---------- Feuilles (fenêtres) ----------

function fermerFeuilles() {
  $('#feuilles').innerHTML = '';
}
/** Ouvre une feuille. html : contenu du formulaire. onValider(form) renvoie false pour garder la feuille ouverte. */
function feuille(titre, html, { onValider = null, texteValider = 'Enregistrer', extra = '', sousTitre = '' } = {}) {
  const fond = document.createElement('div');
  fond.className = 'fond-feuille';
  fond.innerHTML = `<form class="feuille" novalidate>
      <h2>${esc(titre)}</h2>${sousTitre ? `<p class="sous-titre">${esc(sousTitre)}</p>` : ''}
      ${html}
      <p class="erreur" data-erreur></p>
      <div class="boutons">
        <button type="button" data-fermer>${onValider ? 'Annuler' : 'Fermer'}</button>
        ${onValider ? `<button type="submit" class="principal">${esc(texteValider)}</button>` : ''}
      </div>
      ${extra}
    </form>`;
  const form = fond.querySelector('form');
  fond.addEventListener('click', (e) => {
    if (e.target === fond || e.target.closest('[data-fermer]')) fond.remove();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!onValider) return;
    const r = onValider(form);
    if (r !== false) fond.remove();
  });
  $('#feuilles').append(fond);
  return form;
}
function erreurFeuille(form, message) {
  form.querySelector('[data-erreur]').textContent = message;
  return false;
}
function confirmer(message, texteBouton = 'Supprimer') {
  return new Promise((resolve) => {
    let reponse = false;
    const form = feuille('Confirmer', `<p>${esc(message)}</p>`, {
      texteValider: texteBouton,
      onValider: () => { reponse = true; },
    });
    form.querySelector('button.principal').classList.replace('principal', 'danger');
    const obs = new MutationObserver(() => {
      if (!form.isConnected) { obs.disconnect(); resolve(reponse); }
    });
    obs.observe($('#feuilles'), { childList: true });
  });
}

// ---------- Rendu général ----------

function rendre() {
  const ecran = ecranCourant();
  if (ecran === 'accueil' || ecran === 'modele' || ecran === 'reglages') etat.moisVu = null;
  if (ecran !== 'modele') etat.reordonner = false;
  const onglet = { modele: 'reglages', projet: 'projets' }[ecran] || ecran;
  document.querySelectorAll('.onglets a').forEach((a) => a.classList.toggle('actif', a.dataset.onglet === onglet));
  rendreBandeaux();
  const vue = $('#vue');
  vue.innerHTML = ({
    accueil: vueAccueil, frais: vueFrais, loisirs: vueLoisirs,
    projets: vueProjets, projet: vueProjet,
    modele: vueModele, historique: vueHistorique, reglages: vueReglages,
  })[ecran]();
  // Le bouton « + » n'apparaît que sur l'Accueil.
  $('#bouton-plus').hidden = !D.moisEnCours(donnees) || ecran !== 'accueil';
}

let majDisponible = null;
function rappelSauvegardeActif() {
  const dernier = D.moisEnCours(donnees);
  if (modeleASauvegarder()) return true;
  return C.rappelSauvegarde({
    derniereSauvegarde: donnees.derniereSauvegarde,
    dernierMoisCreeLe: dernier ? dernier.creeLe : null,
    aDesDonnees: donnees.mois.length > 0 || donnees.modele.lignes.length > 0,
  }, new Date().toISOString());
}
function rendreBandeaux() {
  const b = [];
  if (majDisponible) {
    b.push(`<div class="bandeau info"><span>Nouvelle version disponible</span><button class="petit-bouton principal" data-action="recharger">Recharger</button></div>`);
  }
  $('#bandeaux').innerHTML = b.join('');
  // Le rappel de sauvegarde n'apparaît que dans Réglages.
}

function enteteMois(mois, titreEcran) {
  const p = D.periodeDe(donnees, mois);
  const enCours = D.moisEnCours(donnees);
  const consulte = enCours && mois.cle !== enCours.cle;
  return `<header class="titre-ecran"><h1>${esc(titreEcran)}</h1>
    <p>${esc(C.libelleMois(mois.cle))}, du ${C.formatDateCourte(p.debut)} au ${C.formatDateCourte(C.ajouterJours(p.fin, -1))}
    ${mois.clos ? ' <span class="badge gris">clôturé</span>' : ''}</p></header>
    ${consulte ? `<div class="bandeau info"><span>Vous consultez un mois passé (corrections possibles).</span><button class="petit-bouton" data-action="mois-courant">Mois en cours</button></div>` : ''}`;
}

function ligneMouvement(m, { avecDestination = true } = {}) {
  // Titre : la note si elle existe, sinon la destination. Montant en rouge précédé de « − » (dépense).
  const titre = m.note || (avecDestination ? m.destination : 'Dépense');
  const sous = [avecDestination && m.note ? m.destination : '', C.formatDateLongue(m.date).slice(0, -5)].filter(Boolean).join(', ');
  const loisirs = !m.ligneId && !m.projetId;
  const depense = m.montant >= 0;
  const action = m.projetId ? `data-action="ouvrir-projet" data-id="${esc(m.projetId)}"` : `data-action="modifier-mouvement" data-id="${esc(m.id)}" data-ligne="${esc(m.ligneId || '')}"`;
  return `<button class="cellule" ${action}>
    ${avecDestination ? `<span class="pastille ${m.projetId ? 'cobalt' : (loisirs ? '' : 'frais')}" aria-hidden="true">${esc((m.destination || '?').charAt(0).toUpperCase())}</span>` : ''}
    <span class="cellule-texte"><span>${esc(titre)}</span><small>${esc(sous)}</small></span>
    <span class="chiffres ${depense ? 'depense' : 'positif'}">${depense ? '−' : '+'}${fm(Math.abs(m.montant))}</span></button>`;
}

// ---------- Accueil ----------

function jauge(depense, budget, couleur = '') {
  const pct = budget > 0 ? Math.min(100, Math.max(0, Math.round((depense / budget) * 100))) : (depense > 0 ? 100 : 0);
  // Jauge verte (enveloppe) : rouge dès qu'il ne reste plus rien ; sinon rouge en cas de dépassement.
  const depasse = couleur === 'vert' ? depense > 0 && depense >= budget : depense > budget;
  return `<div class="jauge ${couleur}${depasse ? ' depasse' : ''}"><span style="width:${pct}%"></span></div>`;
}

function vueAccueil() {
  const mois = D.moisEnCours(donnees);
  if (!mois) {
    const cle = D.cleProposee(donnees);
    const nbLignes = donnees.modele.lignes.length;
    return `<header class="titre-ecran"><h1>Budget</h1></header>
      <div class="groupe pad"><h3>Bienvenue</h3>
        <ol class="etapes">
          <li>Choisissez vos <strong>règles</strong> : le jour où commence votre mois et ce que deviennent vos loisirs non dépensés ou dépassés.${donnees.reglesChoisies ? ' <span class="badge vert-fond">fait</span>' : ''}</li>
          <li>Préparez votre <strong>modèle</strong> : les dépenses qui reviennent chaque mois (${nbLignes} ligne${nbLignes > 1 ? 's' : ''} pour l'instant).</li>
          <li>Créez votre premier <strong>mois</strong> avec votre paye et votre budget loisirs.</li>
        </ol>
        <div class="boutons"><button data-action="regles" data-premier="1">${donnees.reglesChoisies ? 'Revoir mes règles' : 'Choisir mes règles'}</button></div>
        <div class="boutons"><a class="bouton" href="#modele">Préparer le modèle</a>
        <button class="principal" data-action="nouveau-mois">Créer ${esc(C.libelleMois(cle))}</button></div>
        <p class="aide">Vous avez déjà une sauvegarde ? <a href="#reglages">Restaurez-la dans Réglages</a>.</p>
      </div>`;
  }
  const auj = aujourdhui();
  const ex = extras(mois);
  const t = C.montantsMois(mois, ex);
  const p = D.periodeDe(donnees, mois);
  const l = C.etatLoisirs(mois, D.payeDateSuivant(donnees, mois.cle), auj, p);
  const sem = l.indexCourant !== null ? l.semaines[l.indexCourant] : null;
  const verif = C.aVerifier(mois, auj, p);
  const derniers = C.derniersMouvements(mois, 10, ex);
  const termine = auj >= p.fin;

  return `<header class="titre-ecran"><h1>${esc(C.libelleMois(mois.cle))}</h1>
      <p>Période de paye du ${C.formatDateCourte(p.debut)} au ${C.formatDateCourte(C.ajouterJours(p.fin, -1))}</p></header>
    ${termine ? `<div class="bandeau info"><span>La période est terminée.</span><button class="petit-bouton principal" data-action="nouveau-mois">Créer ${esc(C.libelleMois(D.cleProposee(donnees)))}</button></div>` : ''}
    <section class="hero">
      <p class="hero-libelle">Votre compte devrait afficher</p>
      <p class="hero-montant chiffres" data-test="solde">${fm(t.soldeAttendu)}</p>
      <div class="hero-detail">
        <a href="#frais"><span>Frais restants</span><strong class="chiffres">${fm(t.fraisRestants)}</strong></a>
        <a href="#loisirs"><span>Loisirs restants</span><strong class="chiffres">${fm(t.loisirsRestants)}</strong></a>
      </div>
    </section>
    <section class="bloc-loisirs" aria-label="Loisirs">
      <a class="bloc-loisirs-tete" href="#loisirs">
        <span class="icone-loisirs" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v6M8 21h8"/></svg></span>
        <span class="bloc-loisirs-titre">Loisirs</span>
        <span class="bloc-loisirs-lien">Détail</span><span class="chevron" aria-hidden="true"></span>
      </a>
      <div class="duo">
      <a class="tuile" href="#loisirs">
        <span class="tuile-titre">Cette semaine</span>
        <span class="tuile-montant chiffres${sem ? cls(sem.restant) : ''}" data-test="semaine">${sem ? fm(sem.restant) : '—'}</span>
        <span class="tuile-sous">${sem ? `restants sur ${fm(sem.budget)}` : 'période terminée'}</span>
        ${sem ? jauge(sem.depense, sem.budget) : ''}
        ${sem ? `<span class="tuile-pied">semaine ${sem.numero} sur ${l.semaines.length}, jusqu'au ${C.formatDateLongue(sem.fin).slice(0, -5)}</span>` : ''}
      </a>
      <a class="tuile" href="#loisirs">
        <span class="tuile-titre">Ce mois-ci</span>
        <span class="tuile-montant chiffres${cls(t.loisirsRestants)}" data-test="loisirs-mois">${fm(t.loisirsRestants)}</span>
        <span class="tuile-sous">restants sur ${fm(t.loisirsBudget)}</span>
        ${jauge(t.loisirsDepenses, t.loisirsBudget)}
        <span class="tuile-pied">${fm(t.loisirsDepenses)} dépensés</span>
      </a>
    </div>
    </section>
    <div class="groupe"><div class="cellule">
      <span class="cellule-texte"><span>Reste prévu</span><small>à mettre de côté ce mois-ci</small></span>
      <strong class="chiffres ${t.restePrevu >= 0 ? 'positif' : 'negatif'}" data-test="reste-prevu">${t.restePrevu > 0 ? '+' : ''}${fm(t.restePrevu)}</strong></div></div>
    ${verif.length ? `<h2 class="titre-section orange-texte">À vérifier <span class="compte orange">${verif.length}</span></h2>
      <p class="aide marge">Ces débits auraient déjà dû passer. Touchez le rond s'ils sont sur votre compte.</p>
      <div class="groupe" style="margin-top:8px">${verif.map((v) => `<div class="cellule">
        <span class="pastille orange plein">${Number(v.date.slice(8))}</span>
        <span class="cellule-texte"><span>${esc(v.ligne.libelle)}</span><small>prévu le ${C.formatDateLongue(v.date).slice(0, -5)}</small></span>
        <span class="chiffres orange-texte">${fm(v.ligne.prevu)}</span>
        <button class="coche" data-action="debite" data-ligne="${esc(v.ligne.id)}" aria-label="Marquer ${esc(v.ligne.libelle)} comme débité"></button></div>`).join('')}</div>` : ''}
    <h2 class="titre-section">Dernières dépenses</h2>
    <div class="groupe">${derniers.length
    ? derniers.map((m) => ligneMouvement(m)).join('')
    : '<p class="vide">Aucune dépense pour l\'instant. Touchez « + » pour en saisir une.</p>'}</div>`;
}

// ---------- Frais du mois ----------

function sousTexteLigne(mois, l) {
  const infos = [];
  const cat = categorieNom(mois.categories, l.categorieId);
  if (cat) infos.push(esc(cat));
  if (l.echeance) infos.push(`échéance ${l.echeance.numero}/${l.echeance.total}`);
  if (l.sousPostes && l.sousPostes.length) infos.push(`${l.sousPostes.length} sous-postes`);
  if (!l.modeleId) infos.push('ce mois seulement');
  return infos.join(', ');
}

function vueFrais() {
  const mois = moisAffiche();
  if (!mois) return pasDeMois('Frais');
  const ex = extras(mois);
  const t = C.montantsMois(mois, ex);
  const projEnv = ex.filter((x) => x.mode === 'enveloppe');
  const s = C.sectionsFrais(mois);
  const auj = aujourdhui();
  const groupes = C.regrouperParCategorie(mois);

  const ligneADebiter = (l) => {
    const date = C.dateDebitPrevue(mois.cle, l.jour, C.moisDecale(mois) ? D.periodeDe(donnees, mois) : null);
    const enRetard = date && auj > date;
    const sous = sousTexteLigne(mois, l);
    return `<div class="cellule" data-test-ligne="${esc(l.libelle)}">
      <span class="pastille orange${enRetard ? ' plein' : ''}" aria-label="${l.jour ? `le ${l.jour}` : 'sans date'}">${l.jour || '·'}</span>
      <button class="cellule-texte lien" data-action="detail-ligne" data-ligne="${esc(l.id)}"><span>${esc(l.libelle)}</span>
        <small>${l.jour ? `le ${l.jour}` : 'sans date'}${sous ? `, ${sous}` : ''}</small></button>
      <span class="chiffres orange-texte">${fm(C.restantLigne(l))}</span>
      <button class="coche" data-action="debite" data-ligne="${esc(l.id)}" aria-label="Marquer ${esc(l.libelle)} comme débité"></button>
    </div>`;
  };
  const ligneEnveloppe = (l) => {
    const dep = C.depenseLigne(l);
    const rest = C.restantLigne(l);
    return `<div class="cellule enveloppe" data-test-ligne="${esc(l.libelle)}">
      <button class="cellule-texte lien" data-action="detail-ligne" data-ligne="${esc(l.id)}"><span>${esc(l.libelle)}</span>
        <small>${fm(dep)} dépensés sur ${fm(l.prevu)}${sousTexteLigne(mois, l) ? `, ${sousTexteLigne(mois, l)}` : ''}</small>
        ${jauge(dep, l.prevu, 'vert')}</button>
      <span class="chiffres ${rest > 0 ? 'positif' : 'negatif'}">${fm(rest)}</span>
      <button class="plus-petit" data-action="ajouter-mouvement" data-ligne="${esc(l.id)}" aria-label="Ajouter une dépense à ${esc(l.libelle)}">+</button>
    </div>`;
  };
  const ligneDebitee = (l) => {
    const dep = C.depenseLigne(l);
    const rest = C.restantLigne(l);
    const dates = [...l.mouvements].map((m) => m.date).sort();
    return `<div class="cellule passe" data-test-ligne="${esc(l.libelle)}">
      <span class="pastille gris" aria-hidden="true">${l.jour || '·'}</span>
      <button class="cellule-texte lien" data-action="detail-ligne" data-ligne="${esc(l.id)}"><span>${esc(l.libelle)}</span>
        <small>débité le ${C.formatDateCourte(dates[dates.length - 1])}${rest !== 0 ? `, ${rest < 0 ? 'dépassement' : 'reste'} ${fm(Math.abs(rest))}` : ''}</small></button>
      ${montantMoins(dep)}
    </div>`;
  };

  return `${enteteMois(mois, 'Frais')}
    <div class="recap">
      <div><span>À débiter</span><strong class="chiffres orange-texte">${fm(s.totalADebiter)}</strong></div>
      <div><span>Enveloppes</span><strong class="chiffres ${s.restantEnveloppes > 0 ? 'positif' : 'negatif'}">${fm(s.restantEnveloppes)}</strong></div>
      <div><span>Déjà débité</span><strong class="chiffres depense">${s.totalDebite > 0 ? '−' : ''}${fm(s.totalDebite)}</strong></div>
    </div>
    ${s.aDebiter.length ? `<h2 class="titre-section orange-texte">À débiter <span class="compte orange">${s.aDebiter.length}</span></h2>
      <div class="groupe">${s.aDebiter.map(ligneADebiter).join('')}</div>
      <p class="aide marge">Touchez le rond quand le débit apparaît sur votre compte.</p>` : ''}
    ${s.enveloppes.length ? `<h2 class="titre-section vert-texte">Enveloppes <span class="compte vert">${s.enveloppes.length}</span></h2><div class="groupe">${s.enveloppes.map(ligneEnveloppe).join('')}</div>` : ''}
    ${projEnv.length ? `<h2 class="titre-section cobalt-texte">Projets intégrés <span class="compte cobalt">${projEnv.length}</span></h2>
      <div class="groupe">${projEnv.map((x) => `<button class="cellule" data-action="ouvrir-projet" data-id="${esc(x.id)}">
        <span class="pastille cobalt">${esc(x.nom.charAt(0).toUpperCase())}</span>
        <span class="cellule-texte"><span>${esc(x.nom)}</span><small>${fm(x.depense)} dépensés sur ${fm(x.part)} ce mois-ci</small>${jauge(x.depense, x.part, 'vert')}</span>
        <span class="chiffres ${x.restant > 0 ? 'positif' : 'negatif'}">${fm(x.restant)}</span><span class="chevron" aria-hidden="true"></span></button>`).join('')}</div>` : ''}
    ${s.debites.length ? `<h2 class="titre-section rouge-texte">Déjà débité <span class="compte rouge">${s.debites.length}</span></h2>
      <div class="groupe">${s.debites.map(ligneDebitee).join('')}</div>` : ''}
    ${mois.lignes.length ? '' : '<div class="groupe"><p class="vide">Aucune ligne ce mois-ci.</p></div>'}
    <div class="groupe"><button class="cellule lien-action" data-action="ajouter-ligne-mois">+ Ajouter une ligne pour ce mois</button></div>
    ${groupes.length ? `<details class="groupe pad"><summary>Sous-totaux par catégorie</summary>
      ${groupes.map((g) => `<div class="rangee"><span>${esc(g.categorie ? g.categorie.nom : 'Sans catégorie')}</span>
        <span class="chiffres doux">${fm(g.prevu)} prévus, reste <span class="${cls(g.restant)}">${fm(g.restant)}</span></span></div>`).join('')}</details>` : ''}
    <h2 class="titre-section">Le mois</h2>
    <div class="groupe">
      <div class="cellule"><span class="cellule-texte">Paye</span><strong class="chiffres">${fm(t.paye)}</strong></div>
      <div class="cellule"><span class="cellule-texte">Frais prévus</span><strong class="chiffres">${fm(t.fraisPrevus)}</strong></div>
      <div class="cellule"><span class="cellule-texte">Budget loisirs</span><strong class="chiffres">${fm(t.loisirsBudget)}</strong></div>
      ${t.misDeCote ? `<div class="cellule"><span class="cellule-texte"><span>Mis de côté pour les projets</span><small>${ex.filter((x) => x.mode === 'cote').map((x) => esc(x.nom)).join(', ')}</small></span><strong class="chiffres">${fm(t.misDeCote)}</strong></div>` : ''}
      <div class="cellule"><span class="cellule-texte">Reste prévu</span><strong class="chiffres ${t.restePrevu >= 0 ? 'positif' : 'negatif'}">${t.restePrevu > 0 ? '+' : ''}${fm(t.restePrevu)}</strong></div>
      <button class="cellule lien-action" data-action="parametres-mois">Modifier la paye, les loisirs ou les dates</button>
    </div>`;
}

function ouvrirDetailLigne(id) {
  const mois = moisAffiche();
  const l = trouverLigne(mois, id);
  if (!l) return;
  const dep = C.depenseLigne(l);
  const rest = C.restantLigne(l);
  const debit = C.estTypeDebit(l);
  const mvts = [...l.mouvements].sort((a, b) => (a.date < b.date ? 1 : -1));
  const sous = sousTexteLigne(mois, l);
  const form = feuille(l.libelle, `
    <p class="aide">${C.TYPES[l.type]}${l.jour ? `, le ${l.jour}` : ''}${sous ? `, ${sous}` : ''}</p>
    <div class="recap">
      <div><span>Prévu</span><strong class="chiffres">${fm(l.prevu)}</strong></div>
      <div><span>${debit ? 'Débité' : 'Dépensé'}</span><strong class="chiffres">${fm(dep)}</strong></div>
      <div><span>Restant</span><strong class="chiffres${cls(rest)}">${fm(rest)}</strong></div>
    </div>
    ${l.sousPostes && l.sousPostes.length ? `<h3 class="titre-section">Sous-postes</h3><div class="groupe">
      ${l.sousPostes.map((s) => `<div class="cellule"><span class="cellule-texte">${esc(s.libelle)}</span><span class="chiffres">${fm(s.montant)}</span></div>`).join('')}</div>` : ''}
    <h3 class="titre-section">Mouvements</h3>
    <div class="groupe">${mvts.length ? mvts.map((m) => ligneMouvement({ ...m, ligneId: l.id, destination: l.libelle }, { avecDestination: false })).join('')
    : `<p class="vide">${debit ? 'Pas encore débité.' : 'Aucune dépense.'}</p>`}</div>
    <div class="boutons">
      ${debit && !mvts.length ? `<button type="button" class="principal" data-action="debite" data-ligne="${esc(l.id)}">Débité (${fm(l.prevu)})</button>` : ''}
      <button type="button" data-action="ajouter-mouvement" data-ligne="${esc(l.id)}">${debit ? (mvts.length ? '+ Autre mouvement' : 'Autre montant') : '+ Dépense'}</button>
    </div>
    <div class="boutons"><button type="button" class="discret" data-action="modifier-ligne-mois" data-ligne="${esc(l.id)}">Modifier ou retirer la ligne</button></div>`);
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-action]')) fermerFeuilles();
  }, true);
}

function pasDeMois(titre) {
  return `<header class="titre-ecran"><h1>${esc(titre)}</h1></header>
    <div class="groupe pad vide"><p>Aucun mois pour l'instant.</p>
    <button class="principal" data-action="nouveau-mois">Créer ${esc(C.libelleMois(D.cleProposee(donnees)))}</button></div>`;
}

// ---------- Loisirs ----------

function vueLoisirs() {
  const mois = moisAffiche();
  if (!mois) return pasDeMois('Loisirs');
  const auj = aujourdhui();
  const t = C.montantsMois(mois);
  const l = C.etatLoisirs(mois, D.payeDateSuivant(donnees, mois.cle), auj, D.periodeDe(donnees, mois));
  const enCours = D.moisEnCours(donnees);
  const estCourant = enCours && enCours.cle === mois.cle;
  const termine = auj >= l.periode.fin;
  return `${enteteMois(mois, 'Loisirs')}
    <section class="resume-loisirs">
      <p class="hero-libelle">Il vous reste ce mois-ci</p>
      <p class="resume-montant chiffres${cls(t.loisirsRestants)}">${fm(t.loisirsRestants)}</p>
      ${jauge(t.loisirsDepenses, t.loisirsBudget)}
      <div class="rangee petit doux" style="margin-top:8px"><span>${fm(t.loisirsDepenses)} dépensés</span><span>budget ${fm(t.loisirsBudget)}</span></div>
      ${l.depassementMois > 0 ? `<p class="aide negatif">Dépassement du mois : ${fm(l.depassementMois)}</p>` : ''}
    </section>
    <p class="aide marge">${l.semaines.length} semaines de ${fm(l.semaines[0].base)}. ${esc(phraseNonDepense(l.regles.nonDepense))} ${esc(phraseDepassement(l.regles.depassement))} <a href="#reglages">Changer les règles</a></p>
    ${l.semaines.map((s, i) => {
    const courante = estCourant && i === l.indexCourant;
    const passee = termine || (l.indexCourant !== null && i < l.indexCourant) || !estCourant;
    const aVenir = estCourant && !termine && l.indexCourant !== null && i > l.indexCourant;
    const etat = courante ? '<span class="badge">en cours</span>' : (aVenir ? '<span class="badge gris">à venir</span>' : '');
    return `<section class="semaine${courante ? ' courante' : ''}${aVenir ? ' a-venir' : ''}" data-test-semaine="${s.numero}">
      <div class="semaine-tete">
        <div><h3>Semaine ${s.numero} ${etat}</h3>
          <small>${C.formatDateLongue(s.debut).slice(0, -5)} au ${C.formatDateLongue(s.fin).slice(0, -5)}</small></div>
        <div class="semaine-reste"><strong class="chiffres${cls(s.restant)}">${fm(s.restant)}</strong><small>${s.restant < 0 ? 'dépassé' : (passee && !courante ? 'non dépensé' : 'à dépenser')}</small></div>
      </div>
      <div class="semaine-chiffres"><span>Budget <strong class="chiffres${cls(s.budget)}">${fm(s.budget)}</strong></span><span>Dépensé <strong class="chiffres">${fm(s.depense)}</strong></span></div>
      ${s.ajustement ? `<p class="semaine-report${s.ajustement > 0 ? ' plus' : ''}">${fm(s.base)} ${s.ajustement > 0 ? '+' : '−'} ${fm(Math.abs(s.ajustement))} ${s.ajustement > 0 ? 'non dépensés avant' : 'dépassés avant'}</p>` : ''}
      ${jauge(s.depense, s.budget)}
      <div class="groupe">${s.mouvements.map((m) => ligneMouvement({ ...m, ligneId: '', destination: 'Loisirs' }, { avecDestination: false })).join('')}
        <button class="cellule lien-action" data-action="saisie" data-date="${auj >= s.debut && auj <= s.fin ? auj : s.debut}">+ Ajouter une dépense</button></div>
    </section>`;
  }).join('')}`;
}

// ---------- Modèle ----------

function boutonsOrdre(action, attr, id, i, n) {
  return `<span class="ordre">
    <button class="fleche" aria-label="Monter" data-action="${action}" ${attr}="${esc(id)}" data-sens="-1" ${i === 0 ? 'disabled' : ''}></button>
    <button class="fleche bas" aria-label="Descendre" data-action="${action}" ${attr}="${esc(id)}" data-sens="1" ${i === n - 1 ? 'disabled' : ''}></button></span>`;
}

function vueModele() {
  const m = donnees.modele;
  const r = C.modeleRange(m);
  const reference = (D.moisEnCours(donnees) || { cle: D.cleProposee(donnees) }).cle;
  const total = r.totalDebits + r.totalEnveloppes;
  const ligneModele = (l, liste, i) => {
    const cat = categorieNom(m.categories, l.categorieId);
    let pastille = l.jour ? String(l.jour) : esc(l.libelle.charAt(0).toUpperCase());
    let info = [l.type === 'enveloppe' ? (cat ? '' : 'sans catégorie') : (l.jour ? `le ${l.jour}` : 'sans date'), cat ? esc(cat) : '',
      l.sousPostes && l.sousPostes.length ? `${l.sousPostes.length} sous-postes` : ''].filter(Boolean).join(', ');
    let badgeEtat = '';
    if (l.type === 'echelonne') {
      const et = C.etatEchelonne(l, reference);
      const k = C.ecartMois(l.moisDepart, reference) + 1;
      pastille = et === 'en-cours' ? `${k}/${l.nbEcheances}` : '·';
      info = `${l.nbEcheances} fois dès ${esc(C.libelleMois(l.moisDepart).toLowerCase())}${l.jour ? `, le ${l.jour}` : ''}`;
      badgeEtat = et === 'en-cours' ? '' : `<span class="badge gris">${et === 'a-venir' ? 'à venir' : 'terminé'}</span>`;
    }
    return `<div class="cellule${l.type === 'echelonne' && badgeEtat ? ' passe' : ''}">
      <span class="pastille ${l.type === 'enveloppe' ? 'vert' : (l.type === 'echelonne' ? 'cobalt' : 'orange')}${pastille.length > 2 ? ' etroite' : ''}">${pastille}</span>
      <button class="cellule-texte lien" data-action="modifier-ligne-modele" data-ligne="${esc(l.id)}"><span>${esc(l.libelle)} ${badgeEtat}</span><small>${info}</small></button>
      <span class="chiffres">${fm(l.prevu)}</span>
      <span class="chevron" aria-hidden="true"></span></div>`;
  };
  const r0 = C.reglesCompletes(donnees.regles);
  return `<a class="retour" href="#reglages">Réglages</a>
    ${modeleASauvegarder() ? `<div class="bandeau rappel-modele"><span><strong>Modèle modifié.</strong> Sauvegardez-le pour ne pas le perdre.</span>
      <button class="petit-bouton principal" data-action="exporter">Sauvegarder</button></div>` : ''}
    <header class="titre-ecran"><h1>Modèle</h1>
      <p>La base de chaque nouveau mois : <strong class="chiffres">${fm(total)}</strong> de frais permanents</p></header>
    ${m.lignes.length ? '' : `<div class="groupe pad carte-regles-debut">
      <h3>Avant de commencer : vos règles</h3>
      <ul class="etapes">
        <li>Le mois commence ${esc(phrasePaye(r0.paye))}.</li>
        <li>${esc(phraseNonDepense(r0.nonDepense))}</li>
        <li>${esc(phraseDepassement(r0.depassement))}</li>
      </ul>
      <div class="boutons"><button class="principal" data-action="regles" data-premier="1">${donnees.reglesChoisies ? 'Revoir mes règles' : 'Choisir mes règles'}</button></div>
    </div>`}
    <details class="groupe pad" ${m.lignes.length ? '' : 'open'}><summary>Comment remplir le modèle ?</summary>
      <p><strong>Une ligne = un mouvement sur votre relevé bancaire.</strong></p>
      <ul class="etapes">
        <li><strong>Débit unique</strong> : part en une fois, un jour précis (loyer, abonnement).</li>
        <li><strong>Enveloppe</strong> : se dépense en plusieurs fois (courses, coiffeur).</li>
        <li><strong>Sous-postes</strong> : le détail d'<em>un seul</em> débit qui paie plusieurs choses (virement compte joint = courses + électricité + assurance).</li>
        <li><strong>Catégorie</strong> : un simple rangement avec sous-total. Deux prélèvements Free à des jours différents = deux lignes, rangées dans la catégorie « Free ».</li>
      </ul>
      <p class="aide">Modifier le modèle ne change pas les mois déjà créés.</p></details>
    <h2 class="titre-section orange-texte">Débits <span class="compte orange">${r.debits.length}</span><span class="total-section chiffres">${fm(r.totalDebits)}</span></h2>
    <div class="groupe">${r.debits.map((l, i) => ligneModele(l, r.debits, i)).join('')}
      <button class="cellule lien-action" data-action="ajouter-ligne-modele" data-type="debit">+ Ajouter un débit</button></div>
    <h2 class="titre-section vert-texte">Enveloppes <span class="compte vert">${r.enveloppes.length}</span><span class="total-section chiffres">${fm(r.totalEnveloppes)}</span></h2>
    <div class="groupe">${r.enveloppes.map((l, i) => ligneModele(l, r.enveloppes, i)).join('')}
      <button class="cellule lien-action" data-action="ajouter-ligne-modele" data-type="enveloppe">+ Ajouter une enveloppe</button></div>
    <h2 class="titre-section">Paiements en plusieurs fois <span class="compte">${r.echelonnes.length}</span><span class="total-section chiffres">${fm(r.totalEchelonnes)}</span></h2>
    <div class="groupe">${r.echelonnes.map((l, i) => ligneModele(l, r.echelonnes, i)).join('')}
      <button class="cellule lien-action" data-action="ajouter-ligne-modele" data-type="echelonne">+ Ajouter un paiement en plusieurs fois</button></div>
    <p class="aide marge">Chaque liste est classée du plus gros au plus petit montant.</p>
    <h2 class="titre-section">Catégories <span class="compte">${m.categories.length}</span>
      ${m.categories.length > 1 ? `<button class="lien-titre" data-action="reordonner">${etat.reordonner ? 'Terminé' : 'Réordonner'}</button>` : ''}</h2>
    <div class="groupe">${m.categories.map((c, i) => {
    const n = m.lignes.filter((l) => l.categorieId === c.id).length;
    return `<div class="cellule">
        <button class="cellule-texte lien" data-action="renommer-categorie" data-id="${esc(c.id)}"><span>${esc(c.nom)}</span><small>${n} ligne${n > 1 ? 's' : ''}</small></button>
        ${etat.reordonner ? boutonsOrdre('deplacer-categorie', 'data-id', c.id, i, m.categories.length) : '<span class="chevron" aria-hidden="true"></span>'}</div>`;
  }).join('')}
      <button class="cellule lien-action" data-action="ajouter-categorie">+ Ajouter une catégorie</button></div>
    <p class="aide marge">Les catégories rangent les lignes avec un sous-total. Vous pouvez aussi en créer une depuis le formulaire d'une ligne.</p>`;
}

// ---------- Projets (budgets à part) ----------

function texteModeProjet(p) {
  if (!C.projetIntegre(p)) return 'À part : ne compte dans aucun mois';
  const noms = [...p.mois].sort().map((c) => C.libelleMois(c));
  return `${p.mode === 'cote' ? 'Mis de côté' : 'En enveloppe'} sur ${noms.join(', ')}`;
}

function vueProjets() {
  const liste = donnees.projets || [];
  return `<header class="titre-ecran"><h1>Projets</h1><p>Des budgets à part : cadeaux, fête, vacances…</p></header>
    <div class="boutons" style="margin-top:0"><button class="principal" data-action="nouveau-projet">+ Nouveau projet</button></div>
    ${liste.length ? liste.map((p) => {
    const e = C.etatProjet(p);
    return `<button class="carte-projet" data-action="ouvrir-projet" data-id="${esc(p.id)}">
        <span class="carte-projet-tete"><span class="carte-projet-nom">${esc(p.nom)}</span><span class="chevron" aria-hidden="true"></span></span>
        <span class="carte-projet-mode${C.projetIntegre(p) ? ' integre' : ''}">${esc(texteModeProjet(p))}</span>
        <span class="carte-projet-chiffres"><span><small>Budget</small><strong class="chiffres">${fm(e.total)}</strong></span>
          <span><small>Dépensé</small><strong class="chiffres depense">${e.paye ? '−' : ''}${fm(e.paye)}</strong></span>
          <span><small>Restant</small><strong class="chiffres ${e.restant > 0 ? 'positif' : (e.restant < 0 ? 'negatif' : '')}">${fm(e.restant)}</strong></span></span>
        ${jauge(e.paye, e.total, 'vert')}
        <span class="carte-projet-pied">${e.nbPayes} sur ${e.nbPostes} payé${e.nbPayes > 1 ? 's' : ''}</span>
      </button>`;
  }).join('') : `<div class="groupe pad vide"><p><strong>Aucun projet pour l'instant.</strong></p>
      <p>Un projet sert à prévoir une dépense exceptionnelle, par exemple les cadeaux de Noël : une ligne par personne, puis vous cochez au fur et à mesure des achats.</p>
      <p class="aide">Par défaut, un projet reste à part et ne touche à aucun calcul du mois.</p></div>`}`;
}

function vueProjet() {
  const p = projetOuvert();
  if (!p) return `<a class="retour" href="#projets">Projets</a><div class="groupe pad vide"><p>Ce projet n'existe plus.</p></div>`;
  const e = C.etatProjet(p);
  const rep = C.repartitionProjet(p, (c) => D.periodeParCle(donnees, c), aujourdhui());
  const postes = [...p.postes].sort((a, b) => (a.paiement ? 1 : 0) - (b.paiement ? 1 : 0) || (b.prevu - a.prevu));
  return `<a class="retour" href="#projets">Projets</a>
    <header class="titre-ecran"><h1>${esc(p.nom)}</h1><p>${esc(texteModeProjet(p))}</p></header>
    <section class="hero">
      <p class="hero-libelle">Reste à dépenser</p>
      <p class="hero-montant chiffres" data-test="projet-restant">${fm(e.restant)}</p>
      <div class="hero-detail">
        <div><span>Budget total</span><strong class="chiffres">${fm(e.total)}</strong></div>
        <div><span>Déjà dépensé</span><strong class="chiffres">${e.paye ? '−' : ''}${fm(e.paye)}</strong></div>
      </div>
    </section>
    <h2 class="titre-section">Postes <span class="compte">${e.nbPostes}</span></h2>
    <div class="groupe">${postes.map((x) => `<div class="cellule${x.paiement ? ' passe' : ''}" data-test-poste="${esc(x.libelle)}">
        <button class="cellule-texte lien" data-action="modifier-poste" data-id="${esc(x.id)}"><span>${esc(x.libelle)}</span>
          <small>${x.paiement ? `payé le ${C.formatDateCourte(x.paiement.date)}${x.paiement.montant !== x.prevu ? `, prévu ${fm(x.prevu)}` : ''}` : 'à payer'}</small></button>
        ${x.paiement ? montantMoins(x.paiement.montant) : `<span class="chiffres">${fm(x.prevu)}</span>`}
        <button class="coche${x.paiement ? ' cochee' : ''}" data-action="payer-poste" data-id="${esc(x.id)}" aria-label="${x.paiement ? `Annuler le paiement de ${esc(x.libelle)}` : `Marquer ${esc(x.libelle)} comme payé`}"></button>
      </div>`).join('')}
      <form class="ajout-poste" data-ajout-poste>
        <input name="libelle" placeholder="Nouveau poste (ex. Mathieu)" autocomplete="off" aria-label="Nom du poste">
        <input name="prevu" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Montant prévu">
        <button type="submit" class="plus-petit" aria-label="Ajouter le poste">+</button>
      </form>
    </div>
    <p class="aide marge">Touchez le rond quand c'est payé : le montant prévu est compté, vous pouvez le corriger en touchant la ligne.</p>
    ${rep.length ? `<h2 class="titre-section">Dans vos mois</h2>
      <div class="groupe">${rep.map((r) => `<div class="cellule"><span class="cellule-texte"><span>${esc(C.libelleMois(r.cle))}</span>
        <small>${p.mode === 'cote' ? 'mis de côté' : `${fm(r.depense)} dépensés`}${r.termine ? ', terminé' : ''}</small></span>
        <span class="valeur-droite"><span class="chiffres">${fm(r.part)}</span><small>part du mois</small></span></div>`).join('')}</div>
      <p class="aide marge">${rep.length > 1 ? 'Parts égales ; quand un mois se termine, ce qui n\'a pas été dépensé passe aux mois suivants, et un dépassement les réduit.' : ''}</p>` : ''}
    <div class="boutons"><button data-action="modifier-projet" data-id="${esc(p.id)}">Modifier le projet</button></div>`;
}

function moisProposesProjet(p) {
  const depart = (D.moisEnCours(donnees) || { cle: D.cleProposee(donnees) }).cle;
  const liste = [];
  let c = depart;
  for (let i = 0; i < 12; i += 1) { liste.push(c); c = C.moisSuivant(c); }
  for (const m of (p && p.mois) || []) if (!liste.includes(m)) liste.push(m);
  return liste.sort();
}

function ouvrirProjetForm(id) {
  const existant = id ? donnees.projets.find((p) => p.id === id) : null;
  const p = existant || { nom: '', mode: 'apart', mois: [] };
  const choix = moisProposesProjet(p);
  const form = feuille(existant ? 'Modifier le projet' : 'Nouveau projet', `
    <label for="pj-nom">Nom</label><input id="pj-nom" name="nom" autocomplete="off" value="${esc(p.nom)}" placeholder="ex. Cadeaux de Noël">
    <label>L'intégrer au budget de vos mois ?</label>
    <div class="segment">
      ${Object.entries(C.MODES_PROJET).map(([k, v]) => `<label><input type="radio" name="mode" value="${k}" ${p.mode === k ? 'checked' : ''}><span>${k === 'apart' ? 'Non, à part' : (k === 'enveloppe' ? 'En enveloppe' : 'Mis de côté')}</span></label>`).join('')}
    </div>
    <p class="aide" data-aide-mode></p>
    <div data-zone-mois>
      <label>Dans quel(s) mois ?</label>
      <div class="puces">${choix.map((c) => `<label class="puce"><input type="checkbox" name="mois" value="${c}" ${p.mois.includes(c) ? 'checked' : ''}><span>${esc(C.libelleMois(c))}</span></label>`).join('')}</div>
      <p class="aide">Sur plusieurs mois : parts égales, recalculées quand un mois se termine.</p>
    </div>`, {
    texteValider: existant ? 'Enregistrer' : 'Créer le projet',
    onValider: (f) => {
      const nom = f.nom.value.trim();
      if (!nom) return erreurFeuille(f, 'Indiquez un nom.');
      const mode = f.querySelector('[name="mode"]:checked').value;
      const mois = [...f.querySelectorAll('[name="mois"]:checked')].map((x) => x.value).sort();
      if (mode !== 'apart' && !mois.length) return erreurFeuille(f, 'Choisissez au moins un mois, ou « Non, à part ».');
      let nouvelId = null;
      modifier((d) => {
        if (existant) Object.assign(existant, { nom, mode, mois: mode === 'apart' ? [] : mois });
        else {
          nouvelId = D.genId();
          d.projets.push({ id: nouvelId, nom, mode, mois: mode === 'apart' ? [] : mois, postes: [], creeLe: new Date().toISOString() });
        }
      });
      if (nouvelId) location.hash = `#projet-${nouvelId}`;
      toast(existant ? 'Projet modifié' : 'Projet créé');
      return true;
    },
    extra: existant ? '<div class="boutons"><button type="button" class="discret rouge-texte" data-supprimer>Supprimer le projet</button></div>' : '',
  });
  const AIDES = {
    apart: 'Le projet ne touche à aucun calcul de vos mois.',
    enveloppe: 'Une ligne apparaît dans Frais : elle compte dans les frais prévus, le reste prévu et le solde attendu.',
    cote: 'La part baisse seulement le reste prévu du mois ; le solde attendu ne change pas.',
  };
  const maj = () => {
    const mode = form.querySelector('[name="mode"]:checked').value;
    form.querySelector('[data-aide-mode]').textContent = AIDES[mode];
    form.querySelector('[data-zone-mois]').hidden = mode === 'apart';
  };
  form.addEventListener('change', maj);
  maj();
  if (!existant) form.nom.focus();
  if (existant) {
    form.querySelector('[data-supprimer]').addEventListener('click', async () => {
      fermerFeuilles();
      if (!await confirmer(`Supprimer le projet « ${existant.nom} » et ses ${existant.postes.length} poste(s) ? Cette action est définitive.`)) return;
      modifier((d) => { d.projets = d.projets.filter((x) => x.id !== existant.id); });
      location.hash = '#projets';
      toast('Projet supprimé');
    });
  }
}

function ajouterPoste(form) {
  const p = projetOuvert();
  const libelle = form.libelle.value.trim();
  const prevu = C.parseMontant(form.prevu.value);
  if (!libelle) { form.libelle.focus(); toast('Indiquez le nom du poste.'); return; }
  if (prevu === null || prevu < 0) { form.prevu.focus(); toast('Indiquez un montant (ex. 50).'); return; }
  modifier(() => { p.postes.push({ id: D.genId(), libelle, prevu, paiement: null }); });
  const champ = $('[data-ajout-poste] [name="libelle"]');
  if (champ) champ.focus();
}

function payerPoste(id) {
  const p = projetOuvert();
  const x = p && p.postes.find((y) => y.id === id);
  if (!x) return;
  modifier(() => { x.paiement = x.paiement ? null : { montant: x.prevu, date: aujourdhui() }; });
  toast(x.paiement ? `${x.libelle} : payé` : `${x.libelle} : paiement annulé`);
}

function ouvrirPoste(id) {
  const p = projetOuvert();
  const x = p && p.postes.find((y) => y.id === id);
  if (!x) return;
  const form = feuille('Modifier le poste', `
    <div class="deux"><div><label for="po-lib">Nom</label><input id="po-lib" name="libelle" autocomplete="off" value="${esc(x.libelle)}"></div>
    <div><label for="po-prevu">Prévu (€)</label><input id="po-prevu" name="prevu" inputmode="decimal" autocomplete="off" value="${esc(C.montantPourSaisie(x.prevu))}"></div></div>
    <label class="case"><input type="checkbox" name="paye" ${x.paiement ? 'checked' : ''}> Payé</label>
    <div class="deux" data-zone-paiement><div><label for="po-mt">Montant payé (€)</label><input id="po-mt" name="montant" inputmode="decimal" autocomplete="off" value="${esc(C.montantPourSaisie(x.paiement ? x.paiement.montant : x.prevu))}"></div>
    <div><label for="po-date">Date</label><input id="po-date" name="date" type="date" value="${esc(x.paiement ? x.paiement.date : aujourdhui())}"></div></div>`, {
    sousTitre: p.nom,
    onValider: (f) => {
      const libelle = f.libelle.value.trim();
      const prevu = C.parseMontant(f.prevu.value);
      if (!libelle) return erreurFeuille(f, 'Indiquez un nom.');
      if (prevu === null || prevu < 0) return erreurFeuille(f, 'Montant prévu invalide.');
      let paiement = null;
      if (f.paye.checked) {
        const montant = C.parseMontant(f.montant.value);
        if (montant === null) return erreurFeuille(f, 'Montant payé invalide.');
        if (!f.date.value) return erreurFeuille(f, 'Indiquez la date.');
        paiement = { montant, date: f.date.value };
      }
      modifier(() => { Object.assign(x, { libelle, prevu, paiement }); });
      toast('Poste modifié');
      return true;
    },
    extra: '<div class="boutons"><button type="button" class="discret rouge-texte" data-supprimer>Supprimer ce poste</button></div>',
  });
  const maj = () => { form.querySelector('[data-zone-paiement]').hidden = !form.paye.checked; };
  form.paye.addEventListener('change', maj);
  maj();
  form.querySelector('[data-supprimer]').addEventListener('click', async () => {
    fermerFeuilles();
    if (!await confirmer(`Supprimer « ${x.libelle} » du projet ?`)) return;
    modifier(() => { p.postes = p.postes.filter((y) => y.id !== x.id); });
    toast('Poste supprimé');
  });
}

// ---------- Historique ----------

function montantSigne(v) {
  return `<span class="chiffres ${v >= 0 ? 'positif' : 'negatif'}">${v > 0 ? '+' : ''}${fm(v)}</span>`;
}
function montantMoins(v) {
  return `<span class="chiffres depense">${v > 0 ? '−' : ''}${fm(Math.abs(v))}</span>`;
}

function vueHistorique() {
  const liste = [...donnees.mois].reverse();
  return `<header class="titre-ecran"><h1>Mois</h1><p>Vos périodes de paye et leur bilan</p></header>
    <div class="boutons" style="margin-top:0"><button class="principal" data-action="nouveau-mois">+ Créer ${esc(C.libelleMois(D.cleProposee(donnees)))}</button></div>
    ${liste.length ? `<div class="groupe">${liste.map((m) => {
    const b = C.bilanMois(m, extras(m));
    const [a, mm] = m.cle.split('-');
    const abrev = C.libelleMois(m.cle).slice(0, 3).toLowerCase();
    return `<button class="cellule" data-action="voir-bilan" data-cle="${esc(m.cle)}">
      <span class="pastille mois${m.clos ? ' gris' : ''}"><span>${abrev}</span><small>${a.slice(2)}</small></span>
      <span class="cellule-texte"><span>${esc(C.libelleMois(m.cle))}</span>
        <small>${m.clos ? 'Clôturé' : '<span class="cobalt-texte">En cours</span>'}, paye ${fm(b.paye)}</small></span>
      <span class="valeur-droite">${montantSigne(b.resteReel)}<small>reste réel</small></span>
      <span class="chevron" aria-hidden="true"></span></button>`;
  }).join('')}</div>` : '<div class="groupe"><p class="vide">Aucun mois pour l\'instant.</p></div>'}
    <p class="aide marge">Reste réel = paye − tout ce qui est sorti du compte pendant le mois. Touchez un mois pour voir son bilan.</p>`;
}

function htmlBilan(mois) {
  const b = C.bilanMois(mois, extras(mois));
  return `<div class="hero petit-hero">
      <p class="hero-libelle">Reste réel du mois</p>
      <p class="hero-montant chiffres">${b.resteReel > 0 ? '+' : ''}${fm(b.resteReel)}</p>
      <div class="hero-detail">
        <div><span>Paye</span><strong class="chiffres">${fm(b.paye)}</strong></div>
        <div><span>Reste prévu</span><strong class="chiffres">${b.restePrevu > 0 ? '+' : ''}${fm(b.restePrevu)}</strong></div>
      </div>
    </div>
    <div class="groupe">
      <div class="cellule"><span class="cellule-texte"><span>Frais débités</span><small>sur ${fm(b.fraisPrevus)} prévus</small></span>${montantMoins(b.fraisDebites)}</div>
      <div class="cellule"><span class="cellule-texte"><span>Loisirs dépensés</span><small>sur ${fm(b.loisirsPrevus)} prévus</small></span>${montantMoins(b.loisirsDepenses)}</div>
      ${b.misDeCote ? `<div class="cellule"><span class="cellule-texte">Mis de côté pour les projets</span><span class="chiffres">${fm(b.misDeCote)}</span></div>` : ''}
    </div>
    ${b.nonDebitees.length ? `<h3 class="titre-section orange-texte">Pas encore débité <span class="compte orange">${b.nonDebitees.length}</span></h3>
      <div class="groupe">${[...b.nonDebitees].sort((x, y) => (x.jour || 99) - (y.jour || 99)).map((l) => `<div class="cellule"><span class="pastille orange">${l.jour || '·'}</span>
        <span class="cellule-texte"><span>${esc(l.libelle)}</span></span><span class="chiffres orange-texte">${fm(l.prevu)}</span></div>`).join('')}</div>`
    : '<p class="aide marge">Tous les débits uniques ont été débités.</p>'}`;
}

function ouvrirBilan(cle, titre) {
  const mois = D.trouverMois(donnees, cle);
  if (!mois) return;
  const form = feuille(titre || `Bilan de ${C.libelleMois(cle)}`, htmlBilan(mois), {
    extra: `<div class="boutons"><button type="button" class="principal" data-ouvrir>Voir le détail de ce mois</button></div>
      <div class="boutons"><button type="button" class="discret rouge-texte" data-supprimer>Supprimer ce mois</button></div>`,
  });
  form.querySelector('[data-ouvrir]').addEventListener('click', () => {
    fermerFeuilles();
    const enCours = D.moisEnCours(donnees);
    etat.moisVu = enCours && enCours.cle === cle ? null : cle;
    if (location.hash === '#frais') rendre(); else location.hash = '#frais';
  });
  form.querySelector('[data-supprimer]').addEventListener('click', async () => {
    fermerFeuilles();
    const n = C.mouvementsDuMois(mois).length;
    if (!await confirmer(`Supprimer ${C.libelleMois(cle)} et ses ${n} dépense(s) ? Cette action est définitive.`)) return;
    modifier((d) => {
      const estDernier = D.moisEnCours(d).cle === cle;
      d.mois = d.mois.filter((m) => m.cle !== cle);
      const dernier = D.moisEnCours(d);
      if (estDernier && dernier) dernier.clos = false;
    });
    toast('Mois supprimé');
  });
}

// ---------- Réglages ----------

function carteModele() {
  const r = C.modeleRange(donnees.modele);
  const nb = r.debits.length + r.enveloppes.length + r.echelonnes.length;
  return `<a class="carte-modele" href="#modele">
      <span class="carte-modele-tete">
        <span class="carte-modele-icone" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4.5"/></svg></span>
        <span class="carte-modele-texte"><strong>Modèle des mois</strong><small>La base copiée dans chaque nouveau mois</small>
          ${modeleASauvegarder() ? '<span class="badge orange">modifié, à sauvegarder</span>' : ''}</span>
        <span class="chevron" aria-hidden="true"></span>
      </span>
      ${nb ? `<span class="carte-modele-chiffres">
        <span><small>Débits</small><strong class="chiffres orange-texte">${fm(r.totalDebits)}</strong></span>
        <span><small>Enveloppes</small><strong class="chiffres vert-texte">${fm(r.totalEnveloppes)}</strong></span>
        <span><small>Total par mois</small><strong class="chiffres">${fm(r.totalDebits + r.totalEnveloppes)}</strong></span>
      </span>
      <span class="carte-modele-pied">${r.debits.length} débit${r.debits.length > 1 ? 's' : ''}, ${r.enveloppes.length} enveloppe${r.enveloppes.length > 1 ? 's' : ''}${r.echelonnes.length ? `, ${r.echelonnes.length} paiement${r.echelonnes.length > 1 ? 's' : ''} en plusieurs fois` : ''}</span>`
    : '<span class="carte-modele-pied">Vide pour l\'instant : ajoutez vos dépenses qui reviennent chaque mois.</span>'}
    </a>`;
}

// ---------- Règles du mois ----------

function phrasePaye(r) {
  if (r.type === 'jour') return `le ${r.jour} du mois précédent (vendredi d'avant si week-end)`;
  if (r.type === 'dernierOuvre') return 'le dernier jour du mois précédent (vendredi d\'avant si week-end)';
  return 'le 1er du mois (vendredi d\'avant si week-end)';
}
function phraseNonDepense(v) {
  return {
    mois: 'Ce que vous ne dépensez pas reste dans le mois.',
    suivante: 'Ce que vous ne dépensez pas passe à la semaine suivante.',
    repartir: 'Ce que vous ne dépensez pas se répartit sur les semaines restantes.',
  }[v];
}
function phraseDepassement(v) {
  return {
    suivante: 'Un dépassement est retiré de la semaine suivante.',
    repartir: 'Un dépassement est réparti sur les semaines restantes.',
  }[v];
}

function carteRegles() {
  const r = C.reglesCompletes(donnees.regles);
  return `<button class="cellule" data-action="regles">
      <span class="pastille cobalt" aria-hidden="true">R</span>
      <span class="cellule-texte"><span>Règles du mois</span><small>Paye ${esc(phrasePaye(r.paye).replace(/ \\(.*\\)/, ''))}</small></span>
      <span class="chevron" aria-hidden="true"></span></button>`;
}

function choixRegle(nom, valeur, choix) {
  return `<div class="choix-regle">${choix.map((c) => `<label class="option-regle">
      <input type="radio" name="${nom}" value="${c.v}" ${c.v === valeur ? 'checked' : ''}>
      <span class="option-texte"><strong>${c.titre}</strong><small>${c.aide}</small></span></label>`).join('')}</div>`;
}

function ouvrirRegles({ premierLancement = false } = {}) {
  const r = C.reglesCompletes(donnees.regles);
  const enCours = D.moisEnCours(donnees);
  const exemple = (type, jour) => C.formatDateLongue(C.jourDePayeParDefaut('2027-01', { type, jour })).slice(0, -5);
  const form = feuille('Règles du mois', `
    <p class="aide" style="margin-top:0">Trois réglages qui décident des dates de vos semaines et de vos budgets loisirs. Vous pourrez les changer plus tard dans Réglages.</p>

    <h3 class="titre-section">1. Quand commence votre mois ?</h3>
    <p class="aide marge">Le mois commence le jour où la paye arrive. Les semaines de loisirs vont d'une paye à la suivante.</p>
    ${choixRegle('paye', r.paye.type, [
    { v: 'premier', titre: 'Le 1er du mois', aide: `Paye de janvier le ${exemple('premier')}. Si le 1er tombe un week-end : le vendredi d'avant.` },
    { v: 'dernierOuvre', titre: 'À la fin du mois précédent', aide: `Pour une paye sans date fixe, vers la fin du mois : le dernier jour ouvré, ex. ${exemple('dernierOuvre')} pour janvier. Vous corrigez la date exacte en créant chaque mois.` },
    { v: 'jour', titre: 'Un jour précis du mois précédent', aide: 'Ex. le 25 : le mois de janvier commence le 25 décembre (vendredi d\'avant si week-end).' },
  ])}
    <div data-zone-jour><label for="rg-jour">Jour de paye (dans le mois précédent)</label>
      <input id="rg-jour" name="jour" inputmode="numeric" pattern="[0-9]*" value="${r.paye.jour}"></div>

    <h3 class="titre-section">2. Une semaine où vous dépensez moins que prévu</h3>
    <p class="aide marge">Exemple : 100 € prévus, 80 € dépensés, il reste 20 €.</p>
    ${choixRegle('nonDepense', r.nonDepense, [
    { v: 'mois', titre: 'Le reste reste dans le mois', aide: 'Les semaines suivantes ne changent pas ; les 20 € grossissent votre reste de fin de mois.' },
    { v: 'suivante', titre: 'Le reste passe à la semaine suivante', aide: 'La semaine d\'après a 120 €.' },
    { v: 'repartir', titre: 'Le reste se répartit sur les semaines restantes', aide: 'Avec 2 semaines restantes : +10 € pour chacune.' },
  ])}

    <h3 class="titre-section">3. Une semaine où vous dépassez</h3>
    <p class="aide marge">Exemple : 100 € prévus, 130 € dépensés, 30 € de trop.</p>
    ${choixRegle('depassement', r.depassement, [
    { v: 'suivante', titre: 'Retiré de la semaine suivante', aide: 'La semaine d\'après a 70 €.' },
    { v: 'repartir', titre: 'Réparti sur les semaines restantes', aide: 'Avec 3 semaines restantes : −10 € pour chacune.' },
  ])}

    ${enCours && !enCours.clos ? `<label class="case"><input type="checkbox" name="moisEnCours"> Appliquer aussi à ${esc(C.libelleMois(enCours.cle))} (mois en cours)</label>
      <p class="aide">Sinon, les nouvelles règles commencent au prochain mois créé. Les mois clôturés ne changent jamais.</p>` : ''}`, {
    texteValider: premierLancement ? 'Valider mes règles' : 'Enregistrer',
    onValider: (f) => {
      const type = f.querySelector('[name="paye"]:checked').value;
      const jour = Number(f.jour.value);
      if (type === 'jour' && (!Number.isInteger(jour) || jour < 1 || jour > 31)) return erreurFeuille(f, 'Le jour de paye va de 1 à 31.');
      const nouvelles = C.reglesCompletes({
        paye: { type, jour: type === 'jour' ? jour : r.paye.jour },
        nonDepense: f.querySelector('[name="nonDepense"]:checked').value,
        depassement: f.querySelector('[name="depassement"]:checked').value,
      });
      const aussiMois = f.moisEnCours && f.moisEnCours.checked;
      modifier((d) => {
        d.regles = nouvelles;
        d.reglesChoisies = true;
        if (aussiMois) {
          const m = D.moisEnCours(d);
          // Un jour de paye saisi à la main selon l'ancienne règle n'a plus lieu d'être.
          if (JSON.stringify(m.regles.paye) !== JSON.stringify(nouvelles.paye)) m.payeDate = null;
          m.regles = C.reglesCompletes(nouvelles);
        }
      });
      toast(aussiMois ? `Règles enregistrées, ${C.libelleMois(enCours.cle)} compris` : 'Règles enregistrées pour les prochains mois');
      return true;
    },
  });
  const maj = () => { form.querySelector('[data-zone-jour]').hidden = form.querySelector('[name="paye"]:checked').value !== 'jour'; };
  form.addEventListener('change', maj);
  maj();
}

// ---------- Thème ----------

const THEMES = { clair: 'Clair', sombre: 'Sombre', auto: 'Auto' };
function themeActuel() {
  try { return localStorage.getItem('budget.theme') || 'clair'; } catch (e) { return 'clair'; }
}
function appliquerTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const sombre = theme === 'sombre' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = sombre ? '#0c1220' : '#edf0f5';
  const schema = document.querySelector('meta[name="color-scheme"]');
  if (schema) schema.content = sombre ? 'dark' : 'light';
}
function choisirTheme(theme) {
  try { localStorage.setItem('budget.theme', theme); } catch (e) { /* stockage indisponible */ }
  appliquerTheme(theme);
  rendre();
}

let stockageProtege = null;
function vueReglages() {
  const nbMvts = C.somme(donnees.mois, (m) => C.mouvementsDuMois(m).length);
  const rappel = rappelSauvegardeActif();
  return `<header class="titre-ecran"><h1>Réglages</h1></header>
    ${rappel ? `<div class="bandeau"><span>${modeleASauvegarder() ? 'Votre modèle a changé depuis la dernière sauvegarde.' : (donnees.derniereSauvegarde ? 'Votre dernière sauvegarde date d\'avant le dernier mois créé ou de plus de 30 jours.' : 'Aucune sauvegarde pour l\'instant.')}</span></div>` : ''}
    <h2 class="titre-section">Paramétrage</h2>
    ${carteModele()}
    <div class="groupe">${carteRegles()}</div>
    <h2 class="titre-section">Sauvegarde</h2>
    <div class="groupe">
      <div class="cellule"><span class="cellule-texte"><span>Dernière sauvegarde</span><small>${donnees.mois.length} mois, ${nbMvts} dépenses sur ce téléphone</small></span>
        <strong class="${donnees.derniereSauvegarde ? '' : 'orange-texte'}">${donnees.derniereSauvegarde ? dateHeure(donnees.derniereSauvegarde) : 'jamais'}</strong></div>
      <button class="cellule lien-action" data-action="exporter">Exporter une sauvegarde</button>
      <button class="cellule lien-action" data-action="importer">Restaurer une sauvegarde</button>
    </div>
    <p class="aide marge">Vos données restent uniquement sur ce téléphone. Rangez la sauvegarde dans Fichiers ou iCloud Drive.</p>
    <h2 class="titre-section">Affichage</h2>
    <div class="groupe pad">
      <div class="segment" role="radiogroup" aria-label="Thème">
        ${Object.entries(THEMES).map(([k, v]) => `<label><input type="radio" name="theme" value="${k}" ${themeActuel() === k ? 'checked' : ''} data-action-theme><span>${v}</span></label>`).join('')}
      </div>
      <p class="aide">${themeActuel() === 'auto' ? 'Suit le réglage clair ou sombre de votre iPhone.' : (themeActuel() === 'sombre' ? 'Fond sombre, toujours.' : 'Fond clair, toujours.')}</p>
    </div>
    <h2 class="titre-section">Appli</h2>
    <div class="groupe">
      <div class="cellule"><span class="cellule-texte">Version</span><strong>Budget ${esc(VERSION)}</strong></div>
      <div class="cellule"><span class="cellule-texte">Stockage protégé</span><strong>${stockageProtege === null ? '—' : stockageProtege ? 'oui' : 'non'}</strong></div>
      <button class="cellule lien-action" data-action="verifier-maj">Rechercher une mise à jour</button>
    </div>`;
}

// ---------- Saisie rapide et mouvements ----------

function optionsDestination(mois, choix = '') {
  const groupes = C.regrouperParCategorie(mois);
  return `<option value="">Loisirs</option>${groupes.map((g) => `<optgroup label="${esc(g.categorie ? g.categorie.nom : 'Sans catégorie')}">
    ${g.lignes.map((l) => `<option value="${esc(l.id)}" ${l.id === choix ? 'selected' : ''}>${esc(l.libelle)}</option>`).join('')}</optgroup>`).join('')}`;
}

function ouvrirSaisie({ ligneId = '', date = null, montant = null } = {}) {
  const mois = moisAffiche();
  if (!mois) return;
  const form = feuille('Nouvelle dépense', `
    <label for="s-montant">Montant (€)</label>
    <input id="s-montant" name="montant" class="grand" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${montant !== null ? esc(C.montantPourSaisie(montant)) : ''}">
    <label for="s-dest">Destination</label>
    <select id="s-dest" name="destination">${optionsDestination(mois, ligneId)}</select>
    <div class="deux"><div><label for="s-date">Date</label><input id="s-date" name="date" type="date" value="${esc(date || aujourdhui())}"></div>
    <div><label for="s-note">Note</label><input id="s-note" name="note" autocomplete="off" placeholder="facultatif"></div></div>`, {
    texteValider: 'Ajouter',
    sousTitre: C.libelleMois(mois.cle),
    onValider: (f) => {
      const montantC = C.parseMontant(f.montant.value);
      if (montantC === null || montantC === 0) return erreurFeuille(f, 'Indiquez un montant (ex. 12,50).');
      if (!f.date.value) return erreurFeuille(f, 'Indiquez une date.');
      const dest = f.destination.value;
      modifier(() => {
        const mvt = nouveauMouvement(montantC, f.date.value, f.note.value.trim());
        if (dest) trouverLigne(mois, dest).mouvements.push(mvt);
        else mois.loisirs.push(mvt);
      });
      toast(`${fm(montantC)} ajouté${dest ? '' : ' aux loisirs'}`);
      return true;
    },
  });
  form.montant.focus();
}

function chercherMouvement(mois, id, ligneId) {
  if (ligneId) {
    const l = trouverLigne(mois, ligneId);
    return l ? { liste: l.mouvements, m: l.mouvements.find((x) => x.id === id), dest: l.libelle } : null;
  }
  const m = mois.loisirs.find((x) => x.id === id);
  return m ? { liste: mois.loisirs, m, dest: 'Loisirs' } : null;
}

function ouvrirMouvement(id, ligneId) {
  const mois = moisAffiche();
  const r = chercherMouvement(mois, id, ligneId);
  if (!r || !r.m) return;
  const form = feuille('Modifier la dépense', `
    <label for="m-montant">Montant (€)</label>
    <input id="m-montant" name="montant" class="grand" inputmode="decimal" autocomplete="off" value="${esc(C.montantPourSaisie(r.m.montant))}">
    <div class="deux"><div><label for="m-date">Date</label><input id="m-date" name="date" type="date" value="${esc(r.m.date)}"></div>
    <div><label for="m-note">Note</label><input id="m-note" name="note" autocomplete="off" value="${esc(r.m.note)}"></div></div>`, {
    sousTitre: r.dest,
    onValider: (f) => {
      const montantC = C.parseMontant(f.montant.value);
      if (montantC === null) return erreurFeuille(f, 'Montant invalide (ex. 12,50).');
      if (!f.date.value) return erreurFeuille(f, 'Indiquez une date.');
      modifier(() => { Object.assign(r.m, { montant: montantC, date: f.date.value, note: f.note.value.trim() }); });
      toast('Dépense modifiée');
      return true;
    },
    extra: '<div class="boutons"><button type="button" class="danger" data-supprimer>Supprimer cette dépense</button></div>',
  });
  form.querySelector('[data-supprimer]').addEventListener('click', async () => {
    fermerFeuilles();
    if (!await confirmer(`Supprimer cette dépense de ${fm(r.m.montant)} ?`)) return;
    modifier(() => { r.liste.splice(r.liste.indexOf(r.m), 1); });
    toast('Dépense supprimée');
  });
}

function marquerDebite(ligneId) {
  const mois = moisAffiche();
  const l = trouverLigne(mois, ligneId);
  if (!l) return;
  const auj = aujourdhui();
  const prevue = C.dateDebitPrevue(mois.cle, l.jour, C.moisDecale(mois) ? D.periodeDe(donnees, mois) : null);
  const date = prevue && prevue <= auj ? prevue : auj;
  modifier(() => { l.mouvements.push(nouveauMouvement(l.prevu, date, '')); });
  toast(`${l.libelle} débité`);
}

// ---------- Formulaire de ligne (modèle ou mois) ----------

const AIDE_TYPE = {
  debit: 'Part de votre compte en une seule fois, un jour précis (prélèvement ou virement). Ex. loyer, Free Internet.',
  enveloppe: 'Budget dépensé en plusieurs fois dans le mois. Ex. courses, coiffeur.',
  echelonne: 'Débit qui revient seulement pendant un nombre de mois donné, puis disparaît. Ex. achat payé en 3 fois.',
};
const NOUVELLE_CATEGORIE = '__nouvelle';

function formulaireLigne(l, { contexte, categories }) {
  const type = l.type || 'debit';
  const sousPostes = l.sousPostes || [];
  const typesPossibles = contexte === 'modele'
    ? (type === 'echelonne' ? ['echelonne'] : ['debit', 'enveloppe'])
    : (type === 'echelonne' ? ['echelonne'] : ['debit', 'enveloppe']);
  return `
    <label for="l-libelle">Libellé</label>
    <input id="l-libelle" name="libelle" autocomplete="off" value="${esc(l.libelle || '')}" placeholder="ex. Loyer">
    ${typesPossibles.length > 1 ? `<label>Type</label><div class="segment x2">${typesPossibles.map((t) => `<label><input type="radio" name="type" value="${t}" ${t === type ? 'checked' : ''}><span>${C.TYPES[t]}</span></label>`).join('')}</div>`
    : `<input type="hidden" name="type" value="${type}"><p class="aide"><strong>${C.TYPES[type]}</strong>${l.echeance ? ` · échéance ${l.echeance.numero}/${l.echeance.total}` : ''}</p>`}
    <p class="aide" data-aide-type>${AIDE_TYPE[type]}</p>
    <div class="deux">
      <div><label for="l-prevu">${type === 'echelonne' ? 'Montant par échéance (€)' : 'Montant prévu (€)'}</label>
        <input id="l-prevu" name="prevu" inputmode="decimal" autocomplete="off" value="${l.prevu !== undefined ? esc(C.montantPourSaisie(l.prevu)) : ''}" ${sousPostes.length ? 'readonly' : ''}></div>
      <div><label for="l-jour">Jour de débit</label>
        <input id="l-jour" name="jour" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="facultatif" value="${l.jour || ''}"></div>
    </div>
    <label for="l-cat">Catégorie (facultatif)</label>
    <select id="l-cat" name="categorieId"><option value="">Sans catégorie</option>
      ${categories.map((c) => `<option value="${esc(c.id)}" ${c.id === l.categorieId ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}
      <option value="${NOUVELLE_CATEGORIE}">+ Nouvelle catégorie…</option></select>
    <input name="nouvelleCategorie" autocomplete="off" placeholder="Nom de la nouvelle catégorie" hidden style="margin-top:6px">
    <p class="aide">Simple rangement avec sous-total (ex. « Free » pour Free Internet et Free Téléphone).</p>
    ${contexte === 'modele' && type === 'echelonne' ? `<div class="deux">
      <div><label for="l-nb">Nombre d'échéances</label><input id="l-nb" name="nbEcheances" inputmode="numeric" pattern="[0-9]*" value="${l.nbEcheances || ''}" placeholder="ex. 3"></div>
      <div><label for="l-depart">Premier mois</label><input id="l-depart" name="moisDepart" type="month" value="${esc(l.moisDepart || '')}"></div></div>` : ''}
    <div data-zone-sous-postes ${type === 'debit' ? '' : 'hidden'}>
      <label>Sous-postes (facultatif)</label>
      <p class="aide">Pour <strong>un seul</strong> débit qui paie plusieurs choses (ex. virement compte joint = courses + électricité + assurance). Le montant prévu devient leur somme. Des jours différents = des lignes séparées.</p>
      <div data-sous-postes>${sousPostes.map((s) => htmlSousPoste(s)).join('')}</div>
      <button type="button" class="petit-bouton" data-ajout-sous-poste style="margin-top:6px">+ Ajouter un sous-poste</button>
    </div>
    ${contexte === 'mois' && l.modeleId ? '<label class="case"><input type="checkbox" name="appliquerModele"> Appliquer aussi au modèle</label>' : ''}`;
}
function htmlSousPoste(s = { libelle: '', montant: '' }) {
  return `<div class="sous-poste"><input name="sp-libelle" placeholder="Libellé" autocomplete="off" value="${esc(s.libelle)}">
    <input name="sp-montant" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${s.montant !== '' ? esc(C.montantPourSaisie(s.montant)) : ''}">
    <button type="button" class="carre danger" data-retirer-sous-poste aria-label="Retirer ce sous-poste">×</button></div>`;
}

function brancherFormulaireLigne(form) {
  const zone = form.querySelector('[data-sous-postes]');
  const recalculer = () => {
    const montants = [...zone.querySelectorAll('[name="sp-montant"]')].map((i) => C.parseMontant(i.value) || 0);
    const actif = zone.children.length > 0 && !form.querySelector('[data-zone-sous-postes]').hidden;
    form.prevu.readOnly = actif;
    if (actif) form.prevu.value = C.montantPourSaisie(C.somme(montants));
  };
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-ajout-sous-poste]')) {
      zone.insertAdjacentHTML('beforeend', htmlSousPoste());
      zone.lastElementChild.querySelector('input').focus();
      recalculer();
    }
    const retirer = e.target.closest('[data-retirer-sous-poste]');
    if (retirer) { retirer.parentElement.remove(); recalculer(); }
  });
  form.addEventListener('input', (e) => { if (e.target.name === 'sp-montant') recalculer(); });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'categorieId') {
      const champ = form.nouvelleCategorie;
      champ.hidden = e.target.value !== NOUVELLE_CATEGORIE;
      if (!champ.hidden) champ.focus();
    }
    if (e.target.name === 'type') {
      form.querySelector('[data-aide-type]').textContent = AIDE_TYPE[e.target.value];
      form.querySelector('[data-zone-sous-postes]').hidden = e.target.value !== 'debit';
      recalculer();
    }
  });
}

/** Lit le formulaire de ligne. Renvoie les valeurs ou un message d'erreur. */
function lireFormulaireLigne(f, contexte) {
  const libelle = f.libelle.value.trim();
  if (!libelle) return { erreur: 'Indiquez un libellé.' };
  const type = (f.querySelector('[name="type"]:checked') || f.querySelector('[name="type"]')).value;
  let sousPostes = [];
  if (type === 'debit') {
    const libs = [...f.querySelectorAll('[name="sp-libelle"]')];
    const mts = [...f.querySelectorAll('[name="sp-montant"]')];
    for (let i = 0; i < libs.length; i += 1) {
      const lib = libs[i].value.trim();
      const mt = C.parseMontant(mts[i].value);
      if (!lib && mts[i].value.trim() === '') continue;
      if (!lib || mt === null) return { erreur: 'Chaque sous-poste a besoin d\'un libellé et d\'un montant.' };
      sousPostes.push({ libelle: lib, montant: mt });
    }
  }
  const prevu = sousPostes.length ? C.prevuDepuisSousPostes(sousPostes) : C.parseMontant(f.prevu.value);
  if (prevu === null) return { erreur: 'Indiquez un montant prévu (ex. 45,90).' };
  let jour = null;
  if (f.jour.value.trim()) {
    jour = Number(f.jour.value);
    if (!Number.isInteger(jour) || jour < 1 || jour > 31) return { erreur: 'Le jour de débit va de 1 à 31.' };
  }
  const v = { libelle, type, prevu, jour, categorieId: f.categorieId.value || null, sousPostes };
  let nouvelleCategorie = null;
  if (v.categorieId === NOUVELLE_CATEGORIE) {
    nouvelleCategorie = f.nouvelleCategorie.value.trim();
    if (!nouvelleCategorie) return { erreur: 'Indiquez le nom de la nouvelle catégorie.' };
    v.categorieId = null;
  }
  if (contexte === 'modele' && type === 'echelonne') {
    const nb = Number(f.nbEcheances.value);
    if (!Number.isInteger(nb) || nb < 1 || nb > 120) return { erreur: 'Indiquez le nombre d\'échéances.' };
    if (!/^\d{4}-\d{2}$/.test(f.moisDepart.value)) return { erreur: 'Indiquez le premier mois.' };
    v.nbEcheances = nb;
    v.moisDepart = f.moisDepart.value;
  }
  return { valeurs: v, nouvelleCategorie };
}

function ouvrirLigneModele(id, typeNouveau = 'debit') {
  const m = donnees.modele;
  const existante = id ? m.lignes.find((l) => l.id === id) : null;
  const l = existante || {
    type: typeNouveau,
    moisDepart: (D.moisEnCours(donnees) || { cle: D.cleProposee(donnees) }).cle,
  };
  const enCours = D.moisEnCours(donnees);
  const caseMois = !existante && enCours && !enCours.clos
    ? `<label class="case"><input type="checkbox" name="ajouterAuMois" checked> Ajouter aussi à ${esc(C.libelleMois(enCours.cle))}</label>
      <p class="aide">Sinon, la ligne n'apparaîtra qu'à partir du prochain mois créé.</p>` : '';
  const form = feuille(existante ? 'Modifier la ligne du modèle' : (typeNouveau === 'echelonne' ? 'Nouveau paiement échelonné' : 'Nouvelle ligne du modèle'),
    formulaireLigne(l, { contexte: 'modele', categories: m.categories }) + caseMois, {
      onValider: (f) => {
        const r = lireFormulaireLigne(f, 'modele');
        if (r.erreur) return erreurFeuille(f, r.erreur);
        let ajouteeAuMois = false;
        modifier((d) => {
          if (r.nouvelleCategorie) r.valeurs.categorieId = ajouterCategorie(d.modele.categories, r.nouvelleCategorie);
          if (existante) { Object.assign(existante, r.valeurs); return; }
          const nouvelle = { id: D.genId(), ordre: Math.max(-1, ...d.modele.lignes.map((x) => x.ordre ?? 0)) + 1, ...r.valeurs };
          d.modele.lignes.push(nouvelle);
          if (f.ajouterAuMois && f.ajouterAuMois.checked) {
            const mois = D.moisEnCours(d);
            const [copie] = C.lignesPourMois({ lignes: [nouvelle] }, mois.cle, D.genId);
            if (copie) {
              copie.ordre = Math.max(-1, ...mois.lignes.map((x) => x.ordre ?? 0)) + 1;
              const cat = d.modele.categories.find((c) => c.id === copie.categorieId);
              if (cat && !mois.categories.some((c) => c.id === cat.id)) mois.categories.push({ ...cat });
              mois.lignes.push(copie);
              ajouteeAuMois = true;
            }
          }
        });
        toast(existante ? 'Ligne modifiée' : (ajouteeAuMois ? `Ligne ajoutée au modèle et à ${C.libelleMois(enCours.cle)}` : 'Ligne ajoutée au modèle'));
        return true;
      },
      extra: existante ? '<div class="boutons"><button type="button" class="danger" data-supprimer>Supprimer du modèle</button></div>' : '',
    });
  brancherFormulaireLigne(form);
  if (existante) {
    form.querySelector('[data-supprimer]').addEventListener('click', async () => {
      fermerFeuilles();
      if (!await confirmer(`Supprimer « ${existante.libelle} » du modèle ? Les mois déjà créés ne changent pas.`)) return;
      modifier((d) => { d.modele.lignes = d.modele.lignes.filter((x) => x.id !== existante.id); });
      toast('Ligne supprimée du modèle');
    });
  } else {
    form.libelle.focus();
  }
}

function ouvrirLigneMois(id) {
  const mois = moisAffiche();
  const existante = id ? trouverLigne(mois, id) : null;
  const l = existante || { type: 'debit' };
  const form = feuille(existante ? 'Modifier la ligne' : 'Nouvelle ligne',
    formulaireLigne(l, { contexte: 'mois', categories: mois.categories }), {
      sousTitre: existante ? C.libelleMois(mois.cle) : `Pour ${C.libelleMois(mois.cle)} seulement`,
      onValider: (f) => {
        const r = lireFormulaireLigne(f, 'mois');
        if (r.erreur) return erreurFeuille(f, r.erreur);
        const appliquer = f.appliquerModele && f.appliquerModele.checked;
        modifier((d) => {
          if (r.nouvelleCategorie) {
            r.valeurs.categorieId = ajouterCategorie(mois.categories, r.nouvelleCategorie);
            if (appliquer && !d.modele.categories.some((c) => c.id === r.valeurs.categorieId)) {
              d.modele.categories.push({ id: r.valeurs.categorieId, nom: r.nouvelleCategorie });
            }
          }
          if (existante) {
            Object.assign(existante, r.valeurs);
            if (appliquer) {
              const lm = d.modele.lignes.find((x) => x.id === existante.modeleId);
              if (lm) {
                const v = { ...r.valeurs };
                delete v.type;
                if (lm.type !== 'echelonne') v.type = r.valeurs.type;
                if (v.categorieId && !d.modele.categories.some((c) => c.id === v.categorieId)) v.categorieId = null;
                Object.assign(lm, v);
              }
            }
          } else {
            mois.lignes.push({
              id: D.genId(), modeleId: null, echeance: null, mouvements: [],
              ordre: Math.max(-1, ...mois.lignes.map((x) => x.ordre ?? 0)) + 1, ...r.valeurs,
            });
          }
        });
        toast(existante ? (appliquer ? 'Ligne modifiée (mois et modèle)' : 'Ligne modifiée') : 'Ligne ajoutée à ce mois');
        return true;
      },
      extra: existante ? '<div class="boutons"><button type="button" class="danger" data-supprimer>Retirer de ce mois</button></div>' : '',
    });
  brancherFormulaireLigne(form);
  if (existante) {
    form.querySelector('[data-supprimer]').addEventListener('click', async () => {
      fermerFeuilles();
      const n = existante.mouvements.length;
      if (!await confirmer(`Retirer « ${existante.libelle} » de ${C.libelleMois(mois.cle)} ?${n ? ` Ses ${n} mouvement(s) seront supprimés.` : ''} Le modèle ne change pas.`, 'Retirer')) return;
      modifier(() => { mois.lignes = mois.lignes.filter((x) => x.id !== existante.id); });
      toast('Ligne retirée de ce mois');
    });
  } else {
    form.libelle.focus();
  }
}

/** Ajoute une catégorie (ou reprend celle qui porte déjà ce nom) et renvoie son identifiant. */
function ajouterCategorie(categories, nom) {
  const existante = categories.find((c) => c.nom.toLowerCase() === nom.toLowerCase());
  if (existante) return existante.id;
  const id = D.genId();
  categories.push({ id, nom });
  return id;
}

function deplacer(liste, element, sens) {
  const i = liste.indexOf(element);
  const j = i + sens;
  if (i < 0 || j < 0 || j >= liste.length) return;
  const autre = liste[j];
  const o = element.ordre;
  element.ordre = autre.ordre;
  autre.ordre = o;
  if (element.ordre === autre.ordre) element.ordre += sens;
}

// ---------- Catégories ----------

function ouvrirCategorie(id) {
  const cats = donnees.modele.categories;
  const c = id ? cats.find((x) => x.id === id) : null;
  const form = feuille(c ? 'Modifier la catégorie' : 'Nouvelle catégorie', `
    <label for="c-nom">Nom</label><input id="c-nom" name="nom" autocomplete="off" value="${esc(c ? c.nom : '')}" placeholder="ex. Logement">`, {
    onValider: (f) => {
      const nom = f.nom.value.trim();
      if (!nom) return erreurFeuille(f, 'Indiquez un nom.');
      modifier((d) => {
        if (c) c.nom = nom;
        else d.modele.categories.push({ id: D.genId(), nom });
      });
      return true;
    },
    extra: c ? '<div class="boutons"><button type="button" class="danger" data-supprimer>Supprimer la catégorie</button></div>' : '',
  });
  form.nom.focus();
  if (c) {
    form.querySelector('[data-supprimer]').addEventListener('click', async () => {
      fermerFeuilles();
      if (!await confirmer(`Supprimer la catégorie « ${c.nom} » ? Ses lignes du modèle passeront « Sans catégorie ».`)) return;
      modifier((d) => {
        d.modele.categories = d.modele.categories.filter((x) => x.id !== c.id);
        d.modele.lignes.forEach((l) => { if (l.categorieId === c.id) l.categorieId = null; });
      });
    });
  }
}

// ---------- Mois : création et paramètres ----------

function htmlApercuMois(cle, payeTexte, loisirsTexte, payeDate = null) {
  if (!/^\d{4}-\d{2}$/.test(cle)) return '';
  const paye = C.parseMontant(payeTexte) || 0;
  const loisirs = C.parseMontant(loisirsTexte) || 0;
  const a = C.apercuNouveauMois(donnees.modele, cle, paye, loisirs, D.projetsDuMois(donnees, cle, aujourdhui()), donnees.regles, payeDate || null);
  const part = (v) => (paye > 0 ? Math.max(0, Math.min(100, (v / paye) * 100)) : 0);
  const pf = part(a.fraisPrevus + a.misDeCote);
  const pl = Math.min(part(loisirs), 100 - pf);
  const pr = a.restePrevu > 0 ? Math.max(0, 100 - pf - pl) : 0;
  return `<div class="apercu">
      <div class="apercu-barre" aria-hidden="true"><span class="b-frais" style="width:${pf}%"></span><span class="b-loisirs" style="width:${pl}%"></span><span class="b-reste" style="width:${pr}%"></span></div>
      <div class="apercu-ligne"><span><i class="point b-frais"></i>Frais prévus <small>${a.nbLignes} ligne${a.nbLignes > 1 ? 's' : ''}</small></span><span class="chiffres">${fm(a.fraisPrevus)}</span></div>
      ${a.echeances.length ? `<div class="apercu-detail">dont paiement${a.echeances.length > 1 ? 's' : ''} en plusieurs fois :
        ${a.echeances.map((x) => `<div class="rangee"><span>${esc(x.libelle)}, échéance ${x.numero}/${x.total}</span><span class="chiffres">${fm(x.prevu)}</span></div>`).join('')}</div>`
    : '<div class="apercu-detail">Aucun paiement en plusieurs fois ce mois-ci.</div>'}
      ${a.projets.length ? `<div class="apercu-detail">projets intégrés :
        ${a.projets.map((x) => `<div class="rangee"><span>${esc(x.nom)}, ${x.mode === 'cote' ? 'mis de côté' : 'enveloppe'}</span><span class="chiffres">${fm(x.part)}</span></div>`).join('')}</div>` : ''}
      <div class="apercu-ligne"><span><i class="point b-loisirs"></i>Loisirs</span><span class="chiffres">${fm(loisirs)}</span></div>
      <div class="apercu-detail">soit <strong class="chiffres">${fm(a.loisirsParSemaine)}</strong> par semaine sur ${a.nbSemaines} semaines</div>
      <div class="apercu-total${a.restePrevu < 0 ? ' negatif' : ''}"><span><i class="point b-reste"></i>Reste prévu</span><strong class="chiffres" data-test="apercu-reste">${fm(a.restePrevu)}</strong></div>
      ${a.restePrevu < 0 ? '<p class="aide negatif">Les frais et les loisirs dépassent la paye.</p>' : ''}
      <p class="aide">Période du ${C.formatDateCourte(a.periode.debut)} au ${C.formatDateCourte(C.ajouterJours(a.periode.fin, -1))}.</p>
    </div>`;
}

function ouvrirNouveauMois() {
  const cleDefaut = D.cleProposee(donnees);
  const v = D.valeursProposees(donnees);
  const enCours = D.moisEnCours(donnees);
  const payeDefaut = v.paye ? C.montantPourSaisie(v.paye) : '';
  const loisirsDefaut = v.loisirsBudget ? C.montantPourSaisie(v.loisirsBudget) : '';
  const reglePaye = C.reglesCompletes(donnees.regles).paye;
  const payeDateDefaut = (cle) => C.jourDePayeParDefaut(cle, reglePaye);
  const form = feuille('Nouveau mois', `
    <div class="deux">
      <div><label for="n-cle">Mois</label><input id="n-cle" name="cle" type="month" value="${esc(cleDefaut)}"></div>
      <div><label for="n-date">Paye reçue le</label><input id="n-date" name="payeDate" type="date" value="${esc(payeDateDefaut(cleDefaut))}"></div>
    </div>
    <p class="aide">Le mois commence le jour où la paye arrive : ${esc(phrasePaye(reglePaye))}. Corrigez la date si elle est arrivée un autre jour.</p>
    <div class="deux">
      <div><label for="n-paye">Paye (€)</label><input id="n-paye" name="paye" inputmode="decimal" autocomplete="off" value="${esc(payeDefaut)}" placeholder="0,00"></div>
      <div><label for="n-loisirs">Budget loisirs (€)</label><input id="n-loisirs" name="loisirs" inputmode="decimal" autocomplete="off" value="${esc(loisirsDefaut)}" placeholder="0,00"></div>
    </div>
    <h3 class="titre-section">Votre mois en un coup d'œil</h3>
    <div data-apercu>${htmlApercuMois(cleDefaut, payeDefaut, loisirsDefaut, payeDateDefaut(cleDefaut))}</div>
    ${enCours ? `<p class="aide">${esc(C.libelleMois(enCours.cle))} sera clôturé et son bilan affiché.</p>` : ''}`, {
    texteValider: 'Créer le mois',
    onValider: (f) => {
      const cle = f.cle.value;
      if (!/^\d{4}-\d{2}$/.test(cle)) return erreurFeuille(f, 'Choisissez un mois.');
      if (D.trouverMois(donnees, cle)) return erreurFeuille(f, 'Ce mois existe déjà.');
      if (enCours && cle < enCours.cle) return erreurFeuille(f, `Choisissez un mois après ${C.libelleMois(enCours.cle)}.`);
      const paye = C.parseMontant(f.paye.value);
      const loisirs = C.parseMontant(f.loisirs.value);
      if (paye === null) return erreurFeuille(f, 'Indiquez la paye (ex. 2100).');
      if (loisirs === null || loisirs < 0) return erreurFeuille(f, 'Indiquez le budget loisirs (ex. 400).');
      const payeDate = f.payeDate.value && f.payeDate.value !== payeDateDefaut(cle) ? f.payeDate.value : null;
      const r = D.creerMois(donnees, { cle, paye, loisirsBudget: loisirs, payeDate });
      donnees = r.donnees;
      etat.moisVu = null;
      sauver();
      if (location.hash !== '#accueil' && location.hash !== '') location.hash = '#accueil';
      rendre();
      if (r.moisClos) setTimeout(() => ouvrirBilan(r.moisClos, `Bilan de ${C.libelleMois(r.moisClos)} (clôturé)`), 50);
      else toast(`${C.libelleMois(cle)} créé`);
      return true;
    },
  });
  const majApercu = () => {
    form.querySelector('[data-apercu]').innerHTML = htmlApercuMois(form.cle.value, form.paye.value, form.loisirs.value, form.payeDate.value);
  };
  form.cle.addEventListener('change', () => {
    if (/^\d{4}-\d{2}$/.test(form.cle.value)) form.payeDate.value = payeDateDefaut(form.cle.value);
    majApercu();
  });
  form.payeDate.addEventListener('change', majApercu);
  form.paye.addEventListener('input', majApercu);
  form.loisirs.addEventListener('input', majApercu);
}

function ouvrirParametresMois() {
  const mois = moisAffiche();
  const p = D.periodeDe(donnees, mois);
  const l = C.etatLoisirs(mois, D.payeDateSuivant(donnees, mois.cle), aujourdhui(), D.periodeDe(donnees, mois));
  const payeRegle = C.jourDePayeParDefaut(mois.cle, C.reglesCompletes(mois.regles).paye);
  const form = feuille('Paye, loisirs et dates', `
    <div class="deux"><div><label for="p-paye">Paye (€)</label><input id="p-paye" name="paye" inputmode="decimal" value="${esc(C.montantPourSaisie(mois.paye))}"></div>
    <div><label for="p-loisirs">Budget loisirs (€)</label><input id="p-loisirs" name="loisirs" inputmode="decimal" value="${esc(C.montantPourSaisie(mois.loisirsBudget))}"></div></div>
    <label for="p-date">Jour de paye</label><input id="p-date" name="payeDate" type="date" value="${esc(p.debut)}">
    <p class="aide">Selon vos règles : ${C.formatDateLongue(payeRegle)}. À changer si la paye arrive un autre jour.</p>
    <label for="p-sem">Nombre de semaines</label><input id="p-sem" name="nbSemaines" inputmode="numeric" pattern="[0-9]*" value="${mois.nbSemaines || ''}" placeholder="automatique : ${l.nbAuto}">
    <p class="aide">Laisser vide pour le calcul automatique (nombre de samedis : ${l.nbAuto}). Maximum possible : ${l.nbMax}.</p>`, {
    sousTitre: C.libelleMois(mois.cle),
    onValider: (f) => {
      const paye = C.parseMontant(f.paye.value);
      const loisirs = C.parseMontant(f.loisirs.value);
      if (paye === null) return erreurFeuille(f, 'Paye invalide.');
      if (loisirs === null || loisirs < 0) return erreurFeuille(f, 'Budget loisirs invalide.');
      let nb = null;
      if (f.nbSemaines.value.trim()) {
        nb = Number(f.nbSemaines.value);
        if (!Number.isInteger(nb) || nb < 1 || nb > l.nbMax) return erreurFeuille(f, `Le nombre de semaines va de 1 à ${l.nbMax}.`);
      }
      const date = f.payeDate.value;
      modifier(() => {
        mois.paye = paye;
        mois.loisirsBudget = loisirs;
        mois.payeDate = date && date !== payeRegle ? date : null;
        mois.nbSemaines = nb && nb !== l.nbAuto ? nb : null;
      });
      toast('Paramètres du mois enregistrés');
      return true;
    },
  });
  return form;
}

// ---------- Sauvegarde ----------

async function exporter() {
  const { nomFichier, contenu } = D.preparerExport(donnees, VERSION);
  const fichier = new File([contenu], nomFichier, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [fichier] })) {
      await navigator.share({ files: [fichier], title: 'Sauvegarde Budget' });
    } else {
      const url = URL.createObjectURL(fichier);
      const a = document.createElement('a');
      a.href = url;
      a.download = nomFichier;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
    modifier((d) => { d.derniereSauvegarde = new Date().toISOString(); });
    toast('Sauvegarde exportée');
  } catch (e) {
    if (e && e.name === 'AbortError') toast('Sauvegarde annulée');
    else toast('Export impossible. Réessayez.');
  }
}

function importerFichier(fichier) {
  const lecteur = new FileReader();
  lecteur.onload = () => {
    const r = D.lireImport(String(lecteur.result));
    if (!r.ok) { toast(r.erreur); return; }
    const a = r.apercu;
    const form = feuille('Restaurer cette sauvegarde ?', `
      <div class="carte">
        <div class="rangee"><span class="etiquette">Date de l'export</span><strong>${a.exporteLe ? esc(dateHeure(a.exporteLe)) : 'inconnue'}</strong></div>
        <div class="rangee"><span class="etiquette">Nombre de mois</span><strong>${a.nbMois}</strong></div>
        <div class="rangee"><span class="etiquette">Dernier mois</span><strong>${a.dernierMois ? esc(C.libelleMois(a.dernierMois)) : '—'}</strong></div>
        <div class="rangee"><span class="etiquette">Lignes du modèle</span><strong>${a.nbLignesModele}</strong></div>
        <div class="rangee"><span class="etiquette">Projets</span><strong>${a.nbProjets}</strong></div>
      </div>
      <p><strong>Attention :</strong> les données actuelles de l'appli seront remplacées par celles de ce fichier.</p>`, {
      texteValider: 'Remplacer mes données',
      onValider: () => {
        donnees = r.donnees;
        // Le fichier restauré est lui-même une sauvegarde : sa date compte comme dernière sauvegarde.
        if (a.exporteLe && (!donnees.derniereSauvegarde || a.exporteLe > donnees.derniereSauvegarde)) {
          donnees.derniereSauvegarde = a.exporteLe;
        }
        etat.moisVu = null;
        sauver();
        rendre();
        toast('Sauvegarde restaurée');
        return true;
      },
    });
    form.querySelector('button.principal').classList.replace('principal', 'danger');
  };
  lecteur.onerror = () => toast('Lecture du fichier impossible.');
  lecteur.readAsText(fichier);
}

// ---------- Actions ----------

const actions = {
  saisie: (ds) => ouvrirSaisie({ date: ds.date || null }),
  'modifier-mouvement': (ds) => ouvrirMouvement(ds.id, ds.ligne),
  debite: (ds) => marquerDebite(ds.ligne),
  'ajouter-mouvement': (ds) => {
    const l = trouverLigne(moisAffiche(), ds.ligne);
    ouvrirSaisie({ ligneId: ds.ligne, montant: l && C.estTypeDebit(l) ? l.prevu : null });
  },
  'modifier-ligne-mois': (ds) => ouvrirLigneMois(ds.ligne),
  'detail-ligne': (ds) => ouvrirDetailLigne(ds.ligne),
  'ajouter-ligne-mois': () => ouvrirLigneMois(null),
  'parametres-mois': () => ouvrirParametresMois(),
  'modifier-ligne-modele': (ds) => ouvrirLigneModele(ds.ligne),
  'ajouter-ligne-modele': (ds) => ouvrirLigneModele(null, ds.type || 'debit'),
  'deplacer-ligne': (ds) => modifier((d) => {
    const ligne = d.modele.lignes.find((l) => l.id === ds.ligne);
    const groupe = d.modele.lignes.filter((l) => (l.type === 'echelonne') === (ligne.type === 'echelonne'))
      .sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
    deplacer(groupe, ligne, Number(ds.sens));
  }),
  'ajouter-categorie': () => ouvrirCategorie(null),
  'nouveau-projet': () => ouvrirProjetForm(null),
  regles: (ds) => ouvrirRegles({ premierLancement: ds.premier === '1' }),
  'modifier-projet': (ds) => ouvrirProjetForm(ds.id),
  'ouvrir-projet': (ds) => { fermerFeuilles(); location.hash = `#projet-${ds.id}`; },
  'payer-poste': (ds) => payerPoste(ds.id),
  'modifier-poste': (ds) => ouvrirPoste(ds.id),
  reordonner: () => { etat.reordonner = !etat.reordonner; rendre(); },
  'renommer-categorie': (ds) => ouvrirCategorie(ds.id),
  'deplacer-categorie': (ds) => modifier((d) => {
    const cats = d.modele.categories;
    const i = cats.findIndex((c) => c.id === ds.id);
    const j = i + Number(ds.sens);
    if (j >= 0 && j < cats.length) [cats[i], cats[j]] = [cats[j], cats[i]];
  }),
  'nouveau-mois': () => ouvrirNouveauMois(),
  'voir-bilan': (ds) => ouvrirBilan(ds.cle),
  'mois-courant': () => { etat.moisVu = null; rendre(); },
  exporter: () => exporter(),
  importer: () => { const i = $('#fichier-import'); i.value = ''; i.click(); },
  recharger: () => {
    if (majDisponible && majDisponible.waiting) majDisponible.waiting.postMessage('SKIP_WAITING');
    else location.reload();
  },
  'verifier-maj': async () => {
    if (!('serviceWorker' in navigator)) { toast('Mises à jour automatiques indisponibles ici.'); return; }
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) { toast('Aucune mise à jour trouvée.'); return; }
    try { await reg.update(); } catch (e) { toast('Pas de connexion : réessayez plus tard.'); return; }
    setTimeout(() => { if (!majDisponible) toast(`Vous avez la dernière version (${VERSION}).`); }, 1500);
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const f = actions[el.dataset.action];
  if (f) { e.preventDefault(); f(el.dataset, el); }
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches('[data-ajout-poste]')) return;
  e.preventDefault();
  ajouterPoste(e.target);
});
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-action-theme]')) choisirTheme(e.target.value);
});
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => appliquerTheme(themeActuel()));
$('#fichier-import').addEventListener('change', (e) => {
  const fichier = e.target.files && e.target.files[0];
  if (fichier) importerFichier(fichier);
});
let ecranPrecedent = ecranCourant();
window.addEventListener('hashchange', () => {
  fermerFeuilles();
  rendre();
  window.scrollTo(0, 0);
  const quitteModele = ecranPrecedent === 'modele' && ecranCourant() !== 'modele';
  ecranPrecedent = ecranCourant();
  if (quitteModele) proposerSauvegardeModele();
});

/** En quittant le Modèle après l'avoir changé : proposer une fois d'exporter une sauvegarde. */
function proposerSauvegardeModele() {
  if (!modeleASauvegarder() || etat.modelePropose === donnees.modeleModifieLe) return;
  etat.modelePropose = donnees.modeleModifieLe;
  const form = feuille('Sauvegardez votre modèle', `
    <div class="alerte-sauvegarde"><span class="carte-modele-icone" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5zM12 11v6M9.5 14.5 12 17l2.5-2.5"/></svg></span>
      <p>Votre <strong>modèle des mois</strong> vient de changer. C'est la base de tous vos mois et le plus long à remplir.</p></div>
    <p>Exportez une sauvegarde et rangez-la hors du téléphone : choisissez <strong>Enregistrer dans Fichiers</strong>, puis <strong>iCloud Drive</strong> (ou Google Drive). Vous pourrez tout restaurer en cas de perte, de changement de téléphone ou de problème avec l'appli.</p>`, {
    texteValider: 'Sauvegarder',
    onValider: () => { exporter(); return true; },
  });
  form.querySelector('[data-fermer]').textContent = 'Plus tard';
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') rendre(); });

// ---------- Démarrage ----------

appliquerTheme(themeActuel());
rendre();

if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted()
    .then((deja) => (deja ? true : navigator.storage.persist()))
    .then((ok) => { stockageProtege = ok; if (ecranCourant() === 'reglages') rendre(); })
    .catch(() => {});
}

if ('serviceWorker' in navigator) {
  let rechargement = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (rechargement || !majDisponible) return;
    rechargement = true;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const signaler = () => { majDisponible = reg; rendreBandeaux(); };
    if (reg.waiting && navigator.serviceWorker.controller) signaler();
    reg.addEventListener('updatefound', () => {
      const nouveau = reg.installing;
      if (!nouveau) return;
      nouveau.addEventListener('statechange', () => {
        if (nouveau.state === 'installed' && navigator.serviceWorker.controller) signaler();
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
}
