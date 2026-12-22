// Budget — interface. Les écrans affichent les résultats de calculs.js et ne recalculent rien.
import * as C from './calculs.js';
import * as D from './donnees.js';
import { svg, choisirIcone } from './icones.js';
import { VERSION } from './version.js';

const fm = C.formatMontant;
const $ = (sel, racine = document) => racine.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const cls = (cents) => (cents < 0 ? ' negatif' : '');
const pluriel = (n, mot, s = 's') => `${n} ${mot}${n > 1 ? s : ''}`;
/** Grand montant : les centimes en plus petit. Le texte reste « 1 234,56 € ». */
const fmGrand = (cents) => fm(cents).replace(/(,\d\d.*)$/, '<span class="cents">$1</span>');
/** Date sans l'année : « lun. 21/12 ». */
const jourCourt = (iso) => C.formatDateLongue(iso).slice(0, -5);

let donnees = D.charger();
const etat = { moisVu: null, reordonner: false, semaines: new Map(), avantReglages: 'accueil', defilement: {} };
const ECRANS = ['accueil', 'frais', 'loisirs', 'projets', 'projet', 'modele', 'historique', 'reglages'];
const animationsReduites = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
let avantModification = null;
function modifier(fn) {
  cacherToast(); // « Annuler » ne concerne que la toute dernière modification.
  avantModification = JSON.stringify(donnees);
  const modeleAvant = JSON.stringify(donnees.modele);
  fn(donnees);
  // Toute modification du modèle est datée, pour rappeler d'en exporter une sauvegarde.
  if (JSON.stringify(donnees.modele) !== modeleAvant) donnees.modeleModifieLe = new Date().toISOString();
  sauver();
  rendre();
}
/** Remet les données comme avant la dernière modification (bouton « Annuler » du message). */
function annulerModification() {
  if (!avantModification) return;
  donnees = D.migrer(JSON.parse(avantModification));
  avantModification = null;
  sauver();
  fermerFeuilles();
  rendre();
  toast('C\'est annulé');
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
/** Petit message en bas. annulable : propose « Annuler » pour défaire la dernière modification. */
function toast(message, { annulable = false } = {}) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(message)}</span>${annulable ? '<button type="button" data-action="annuler">Annuler</button>' : ''}`;
  t.classList.add('visible');
  clearTimeout(minuterieToast);
  minuterieToast = setTimeout(cacherToast, annulable ? 6000 : 2800);
}
function cacherToast() {
  clearTimeout(minuterieToast);
  $('#toast').classList.remove('visible');
}

// ---------- Feuilles (fenêtres) ----------

/** Ferme une feuille (avec sa sortie animée) et prévient celui qui l'attend. */
function fermer(fond) {
  if (!fond || fond.classList.contains('part')) return;
  fond.classList.add('part');
  fond.dispatchEvent(new Event('fermee'));
  if (!$('.fond-feuille:not(.part)')) document.documentElement.classList.remove('feuille-ouverte');
  setTimeout(() => fond.remove(), animationsReduites() ? 0 : 210);
}
function fermerFeuilles() {
  document.querySelectorAll('.fond-feuille').forEach(fermer);
}
/** Ouvre une feuille. html : contenu. onValider(form) renvoie false pour garder la feuille ouverte. */
function feuille(titre, html, { onValider = null, texteValider = 'Enregistrer', texteAnnuler = 'Annuler', extra = '', sousTitre = '' } = {}) {
  cacherToast();
  const fond = document.createElement('div');
  fond.className = 'fond-feuille';
  fond.innerHTML = `<form class="feuille" novalidate role="dialog" aria-modal="true" aria-label="${esc(titre)}">
      <div class="feuille-tete"><div><h2>${esc(titre)}</h2>${sousTitre ? `<p class="sous-titre">${esc(sousTitre)}</p>` : ''}</div>
        <button type="button" class="fermer" data-fermer aria-label="Fermer">${svg('croix')}</button></div>
      <div class="feuille-corps">${html}${extra}</div>
      ${onValider ? `<div class="feuille-pied"><p class="erreur" data-erreur role="alert"></p>
        <div class="boutons"><button type="button" data-fermer data-annuler>${esc(texteAnnuler)}</button>
        <button type="submit" class="principal">${esc(texteValider)}</button></div></div>` : ''}
    </form>`;
  const form = fond.querySelector('form');
  // Un toucher à côté ou un glissement vers le bas ferme la feuille, sauf si une saisie serait perdue.
  const fermerSiVide = () => {
    if (onValider && form.dataset.modifie) { toast('Saisie en cours : touchez Annuler pour l\'abandonner.'); return false; }
    fermer(fond);
    return true;
  };
  form.addEventListener('input', () => { form.dataset.modifie = '1'; form.querySelector('[data-erreur]')?.replaceChildren(); });
  fond.addEventListener('click', (e) => {
    if (e.target === fond) fermerSiVide();
    else if (e.target.closest('[data-fermer]')) fermer(fond);
  });
  fond.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerSiVide(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!onValider || fond.classList.contains('part')) return;
    const r = onValider(form);
    if (r !== false) fermer(fond);
  });
  glisserPourFermer(form, fermerSiVide);
  $('#feuilles').append(fond);
  document.documentElement.classList.add('feuille-ouverte');
  return form;
}
function glisserPourFermer(form, fermerSiVide) {
  const tete = form.querySelector('.feuille-tete');
  let depart = null;
  let dy = 0;
  tete.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    depart = e.clientY;
    dy = 0;
    tete.setPointerCapture(e.pointerId);
    form.style.transition = 'none';
  });
  tete.addEventListener('pointermove', (e) => {
    if (depart === null) return;
    dy = Math.max(0, e.clientY - depart);
    form.style.transform = `translateY(${dy}px)`;
  });
  const fin = () => {
    if (depart === null) return;
    depart = null;
    form.style.transition = 'transform .2s ease-out';
    if (dy < 90 || !fermerSiVide()) form.style.transform = '';
  };
  tete.addEventListener('pointerup', fin);
  tete.addEventListener('pointercancel', fin);
}
function erreurFeuille(form, message) {
  form.querySelector('[data-erreur]').textContent = message;
  return false;
}
function confirmer(message, texteBouton = 'Supprimer') {
  return new Promise((resolve) => {
    let reponse = false;
    const form = feuille(`${texteBouton} ?`, `<p>${esc(message)}</p>`, {
      texteValider: texteBouton,
      onValider: () => { reponse = true; },
    });
    form.querySelector('button.principal').className = 'danger plein';
    form.parentElement.addEventListener('fermee', () => resolve(reponse));
  });
}

// ---------- Rendu général ----------

function rendre() {
  const ecran = ecranCourant();
  if (ecran === 'accueil' || ecran === 'modele' || ecran === 'reglages') etat.moisVu = null;
  if (ecran !== 'modele') etat.reordonner = false;
  const onglet = { modele: '', reglages: '', projet: 'projets' }[ecran] ?? ecran;
  document.querySelectorAll('.onglets a').forEach((a) => {
    a.classList.toggle('actif', a.dataset.onglet === onglet);
    if (a.dataset.onglet === onglet) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  rendreBandeaux();
  $('#vue').innerHTML = ({
    accueil: vueAccueil, frais: vueFrais, loisirs: vueLoisirs,
    projets: vueProjets, projet: vueProjet,
    modele: vueModele, historique: vueHistorique, reglages: vueReglages,
  })[ecran]();
  // Le bouton de saisie rapide n'apparaît que sur l'Accueil.
  const avecPlus = Boolean(D.moisEnCours(donnees)) && ecran === 'accueil';
  $('#bouton-plus').hidden = !avecPlus;
  document.body.classList.toggle('avec-plus', avecPlus);
  animerChangements();
  // Une liste restée ouverte derrière une autre feuille se met à jour aussi.
  document.querySelectorAll('.feuille').forEach((f) => f.rafraichir && f.rafraichir());
}

/** Quand un montant ou une jauge change, il glisse de l'ancienne valeur à la nouvelle au lieu de sauter. */
const valeursVues = new Map();
function animerChangements() {
  const calme = animationsReduites();
  document.querySelectorAll('#vue [data-anime]').forEach((el) => {
    const cle = el.dataset.anime;
    const jaugeEl = el.dataset.largeur !== undefined;
    const vers = Number(jaugeEl ? el.dataset.largeur : el.dataset.valeur);
    const de = valeursVues.get(cle);
    valeursVues.set(cle, vers);
    if (calme || de === undefined || de === vers) return;
    if (jaugeEl) {
      el.style.width = `${de}%`;
      el.getBoundingClientRect(); // fixe le point de départ de la transition
      el.style.width = `${vers}%`;
      return;
    }
    const debut = performance.now();
    const pas = (t) => {
      if (!el.isConnected) return;
      const p = Math.min(1, Math.max(0, (t - debut) / 450));
      el.innerHTML = fmGrand(p < 1 ? de + (vers - de) * (1 - (1 - p) ** 3) : vers);
      if (p < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
  });
}
const anime = (cle, cents) => `data-anime="${esc(cle)}" data-valeur="${cents}"`;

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
  // Le rappel de sauvegarde n'apparaît que dans Réglages.
  $('#bandeaux').innerHTML = majDisponible
    ? '<div class="bandeau info"><span>Nouvelle version disponible</span><button class="petit-bouton principal" data-action="recharger">Recharger</button></div>' : '';
}

/** Titre de l'écran, avec l'accès aux Réglages en haut à droite. */
function entete(titre, sous = '', { reglages = true } = {}) {
  return `<header class="titre-ecran"><div><h1>${esc(titre)}</h1>${sous ? `<p>${sous}</p>` : ''}</div>
    ${reglages ? `<a class="rond" href="#reglages" aria-label="Réglages">${svg('reglages')}</a>` : ''}</header>`;
}

/** Titre d'un écran de mois (Frais, Loisirs), avec les flèches pour passer d'un mois à l'autre. */
function enteteMois(mois, titreEcran) {
  const p = D.periodeDe(donnees, mois);
  const i = donnees.mois.indexOf(mois);
  const avant = donnees.mois[i - 1];
  const apres = donnees.mois[i + 1];
  const dates = `du ${C.formatDateCourte(p.debut)} au ${C.formatDateCourte(C.ajouterJours(p.fin, -1))}`;
  if (donnees.mois.length < 2) return entete(titreEcran, `${esc(C.libelleMois(mois.cle))}, ${dates}`);
  return `${entete(titreEcran)}
    <div class="nav-mois${apres ? ' passe' : ''}">
      <button data-action="voir-mois" data-cle="${esc(avant ? avant.cle : '')}" aria-label="Mois précédent" ${avant ? '' : 'disabled'}></button>
      <span><strong>${esc(C.libelleMois(mois.cle))}</strong><small>${mois.clos ? 'clôturé, ' : ''}${dates}</small></span>
      <button class="suivant" data-action="voir-mois" data-cle="${esc(apres ? apres.cle : '')}" aria-label="Mois suivant" ${apres ? '' : 'disabled'}></button>
    </div>`;
}

/** Couleur et icône d'une dépense : la couleur dit d'où elle vient, l'icône ce que c'est. */
function pastilleMouvement(m, petite = false) {
  let couleur = 'cobalt';
  let defaut = 'loisirs';
  if (m.projetId) { couleur = 'violet'; defaut = 'projets'; } else if (m.ligneId) {
    const ligne = donnees.mois.flatMap((x) => x.lignes).find((l) => l.id === m.ligneId);
    const debit = ligne && C.estTypeDebit(ligne);
    couleur = debit ? 'gris' : 'vert';
    defaut = debit ? 'frais' : 'enveloppe';
  }
  return `<span class="pastille ${couleur}${petite ? ' petite' : ''}">${svg(choisirIcone([m.note, m.ligneId || m.projetId ? m.destination : ''], defaut))}</span>`;
}

function ligneMouvement(m, { avecDestination = true, avecDate = true } = {}) {
  // Titre : la note si elle existe, sinon la destination. Montant en rouge précédé de « − » (dépense).
  const titre = m.note || (avecDestination ? m.destination : 'Dépense');
  const sous = [avecDestination && m.note ? m.destination : '', avecDate ? C.dateRelative(m.date, aujourdhui()) : ''].filter(Boolean).join(', ');
  const depense = m.montant >= 0;
  const action = m.projetId ? `data-action="ouvrir-projet" data-id="${esc(m.projetId)}"` : `data-action="modifier-mouvement" data-id="${esc(m.id)}" data-ligne="${esc(m.ligneId || '')}"`;
  return `<button type="button" class="cellule" ${action}>
    ${pastilleMouvement(m)}
    <span class="cellule-texte"><span>${esc(titre)}</span>${sous ? `<small>${esc(sous)}</small>` : ''}</span>
    <span class="chiffres ${depense ? 'depense' : 'positif'}">${depense ? '−' : '+'}${fm(Math.abs(m.montant))}</span></button>`;
}

// ---------- Accueil ----------

function jauge(depense, budget, couleur = '', cle = '') {
  const pct = budget > 0 ? Math.min(100, Math.max(0, Math.round((depense / budget) * 100))) : (depense > 0 ? 100 : 0);
  // Jauge verte (enveloppe) : rouge dès qu'il ne reste plus rien ; sinon rouge en cas de dépassement.
  const depasse = couleur === 'vert' ? depense > 0 && depense >= budget : depense > budget;
  return `<span class="jauge ${couleur}${depasse ? ' depasse' : ''}"><span style="width:${pct}%"${cle ? ` data-anime="${esc(cle)}" data-largeur="${pct}"` : ''}></span></span>`;
}

function vueBienvenue() {
  const cle = D.cleProposee(donnees);
  const nb = donnees.modele.lignes.length;
  const faites = [Boolean(donnees.reglesChoisies), nb > 0, false];
  const suivante = faites.indexOf(false);
  const etape = (i, balise, titre, aide) => `<${balise} class="bienvenue-etape${i === suivante ? ' suivante' : ''}">
      <span class="pastille ${faites[i] ? 'vert' : (i === suivante ? 'pleine' : 'gris')}">${faites[i] ? svg('coche') : i + 1}</span>
      <span class="cellule-texte"><span>${titre}</span><small>${aide}</small></span><span class="chevron" aria-hidden="true"></span></${balise.split(' ')[0]}>`;
  // Dans Safari, les données ne suivent pas l'appli une fois installée : mieux vaut l'installer avant de la remplir.
  const dansSafari = navigator.standalone === false;
  return `${entete('Bienvenue', 'Trois étapes et votre budget est prêt.')}
    ${dansSafari ? `<div class="bandeau info"><span><strong>Installez d'abord l'appli.</strong> Touchez Partager, puis « Sur l'écran d'accueil », et ouvrez-la depuis son icône. Ce que vous saisissez ici, dans Safari, n'y serait pas repris.</span></div>` : ''}
    ${etape(0, 'button data-action="regles" data-premier="1"', 'Choisir vos règles', 'Le jour où commence votre mois, et ce que deviennent les loisirs non dépensés ou dépassés.')}
    ${etape(1, 'a href="#modele"', 'Préparer votre modèle', nb ? `${pluriel(nb, 'ligne')} pour l'instant. Touchez pour compléter.` : 'Les dépenses qui reviennent chaque mois : loyer, abonnements, courses…')}
    ${etape(2, 'button data-action="nouveau-mois"', `Créer ${esc(C.libelleMois(cle))}`, 'Votre paye, votre budget loisirs, et c\'est parti.')}
    <p class="aide marge">Vous avez déjà une sauvegarde ? <a href="#reglages">Restaurez-la dans Réglages</a>.</p>`;
}

function vueAccueil() {
  const mois = D.moisEnCours(donnees);
  if (!mois) return vueBienvenue();
  const auj = aujourdhui();
  const ex = extras(mois);
  const t = C.montantsMois(mois, ex);
  const p = D.periodeDe(donnees, mois);
  const l = C.etatLoisirs(mois, D.payeDateSuivant(donnees, mois.cle), auj, p);
  const sem = l.indexCourant !== null ? l.semaines[l.indexCourant] : null;
  const verif = C.aVerifier(mois, auj, p);
  const tous = C.mouvementsDuMois(mois, ex);
  const derniers = tous.slice(0, 5);
  const termine = auj >= p.fin;
  const jours = C.ecartJours(auj, p.fin);
  const conseil = sem && auj >= sem.debut ? C.parJour(sem.restant, auj, sem.fin) : null;
  const k = mois.cle;

  return `${entete(C.libelleMois(mois.cle), `Du ${C.formatDateCourte(p.debut)} au ${C.formatDateCourte(C.ajouterJours(p.fin, -1))}${jours > 0 && auj >= p.debut ? `, paye dans ${pluriel(jours, 'jour')}` : ''}`)}
    ${termine ? `<div class="bandeau info"><span>La période est terminée.</span><button class="petit-bouton principal" data-action="nouveau-mois">Créer ${esc(C.libelleMois(D.cleProposee(donnees)))}</button></div>` : ''}
    <section class="hero">
      <p class="hero-libelle">Votre compte devrait afficher</p>
      <p class="hero-montant chiffres${Math.abs(t.soldeAttendu) >= 1000000 ? ' long' : ''}" data-test="solde" ${anime(`solde-${k}`, t.soldeAttendu)}>${fmGrand(t.soldeAttendu)}</p>
      ${t.fraisRestants > 0 && t.loisirsRestants > 0 ? `<div class="hero-barre" aria-hidden="true"><span class="h-frais" style="flex:${t.fraisRestants} 1 0"></span><span class="h-loisirs" style="flex:${t.loisirsRestants} 1 0"></span></div>` : ''}
      <div class="hero-detail">
        <a href="#frais"><span><i class="h-frais"></i>Frais restants</span><strong class="chiffres">${fm(t.fraisRestants)}</strong></a>
        <a href="#loisirs"><span><i class="h-loisirs"></i>Loisirs restants</span><strong class="chiffres">${fm(t.loisirsRestants)}</strong></a>
      </div>
    </section>
    <section class="bloc-loisirs" aria-label="Loisirs">
      <a class="bloc-tete" href="#loisirs">
        <span class="pastille petite pleine">${svg('loisirs')}</span>
        <span class="bloc-titre">Loisirs${sem ? ` <small>semaine ${sem.numero} sur ${l.semaines.length}</small>` : ''}</span>
        <span class="bloc-lien">Détail</span><span class="chevron" aria-hidden="true"></span>
      </a>
      <div class="duo">
      <a class="tuile forte" href="#loisirs">
        <span class="tuile-titre">Cette semaine</span>
        <span class="tuile-montant chiffres${sem ? cls(sem.restant) : ''}" data-test="semaine" ${sem ? anime(`semaine-${k}-${sem.numero}`, sem.restant) : ''}>${sem ? fmGrand(sem.restant) : '—'}</span>
        <span class="tuile-sous">${sem ? `sur ${fm(sem.budget)}` : 'période terminée'}</span>
        ${sem ? jauge(sem.depense, sem.budget, '', `jauge-${k}-${sem.numero}`) : ''}
      </a>
      <a class="tuile" href="#loisirs">
        <span class="tuile-titre">Ce mois-ci</span>
        <span class="tuile-montant chiffres${cls(t.loisirsRestants)}" data-test="loisirs-mois" ${anime(`loisirs-${k}`, t.loisirsRestants)}>${fmGrand(t.loisirsRestants)}</span>
        <span class="tuile-sous">sur ${fm(t.loisirsBudget)}</span>
        ${jauge(t.loisirsDepenses, t.loisirsBudget, '', `jauge-${k}`)}
      </a>
      </div>
      ${sem ? `<p class="conseil">${conseil && conseil.montant > 0 && conseil.jours > 1 ? `Soit <strong>${Math.round(conseil.montant / 100)} € par jour</strong> jusqu'au ${jourCourt(sem.fin)}` : `La semaine se termine ${C.dateRelative(sem.fin, auj, { avenir: true })}`}</p>` : ''}
    </section>
    ${verif.length ? `<h2 class="titre-section">À vérifier <span class="compte orange">${verif.length}</span></h2>
      <div class="groupe">${verif.map((v) => `<div class="cellule">
        <span class="pastille orange plein">${Number(v.date.slice(8))}</span>
        <span class="cellule-texte"><span>${esc(v.ligne.libelle)}</span><small>prévu ${C.dateRelative(v.date, auj, { avenir: true })}</small></span>
        <span class="chiffres orange-texte">${fm(v.ligne.prevu)}</span>
        <button class="coche" data-action="debite" data-ligne="${esc(v.ligne.id)}" aria-label="Marquer ${esc(v.ligne.libelle)} comme débité"></button></div>`).join('')}</div>
      <p class="aide marge">Touchez le rond s'il est passé sur votre compte.</p>` : ''}
    <div class="groupe"><button class="cellule" data-action="detail-reste">
      <span class="pastille ${t.restePrevu >= 0 ? 'vert' : 'rouge'}">${svg('piece')}</span>
      <span class="cellule-texte"><span>Reste prévu</span><small>${t.restePrevu >= 0 ? 'à mettre de côté' : 'le mois dépasse la paye'}</small></span>
      <span class="chiffres ${t.restePrevu >= 0 ? 'positif' : 'negatif'}" data-test="reste-prevu">${t.restePrevu > 0 ? '+' : ''}${fm(t.restePrevu)}</span>
      <span class="chevron" aria-hidden="true"></span></button></div>
    <h2 class="titre-section">Dernières dépenses ${tous.length > derniers.length ? `<button class="lien-titre" data-action="toutes-depenses">Tout voir (${tous.length})</button>` : ''}</h2>
    <div class="groupe">${derniers.length
    ? derniers.map((m) => ligneMouvement(m)).join('')
    : '<p class="vide">Aucune dépense pour l\'instant.<br>Touchez « + Dépense » pour saisir la première.</p>'}</div>`;
}

/** Toutes les dépenses du mois, par jour, avec une recherche : pour comparer avec le relevé de la banque. */
function ouvrirToutesDepenses() {
  const cle = moisAffiche().cle;
  const form = feuille('Toutes les dépenses', `
    <div class="recherche">${svg('loupe')}<input name="recherche" type="search" autocomplete="off" placeholder="Un nom ou un montant" aria-label="Rechercher une dépense"></div>
    <div data-liste></div>`, { sousTitre: C.libelleMois(cle) });
  form.rafraichir = () => {
    const mois = D.trouverMois(donnees, cle);
    if (!mois) return;
    const trouves = C.filtrerMouvements(C.mouvementsDuMois(mois, extras(mois)), form.recherche.value);
    form.querySelector('[data-liste]').innerHTML = trouves.length
      ? C.regrouperParJour(trouves).map((j) => `<div class="jour-titre"><span>${esc(C.dateRelative(j.date, aujourdhui()))}</span><span class="chiffres">${fm(j.total)}</span></div>
        <div class="groupe">${j.mouvements.map((m) => ligneMouvement(m, { avecDate: false })).join('')}</div>`).join('')
      : '<p class="vide">Aucune dépense trouvée.</p>';
  };
  form.recherche.addEventListener('input', form.rafraichir);
  form.rafraichir();
}

/** Barre de répartition de la paye et ses lignes (nouveau mois, Frais, reste prévu). */
function barrePaye(paye, frais, loisirs, projets, reste) {
  const part = (v) => (paye > 0 ? Math.max(0, Math.min(100, (v / paye) * 100)) : 0);
  const pf = part(frais);
  const pp = Math.min(part(projets), 100 - pf);
  const pl = Math.min(part(loisirs), 100 - pf - pp);
  const pr = reste > 0 ? Math.max(0, 100 - pf - pp - pl) : 0;
  const seg = (c, v) => (v > 0 ? `<span class="${c}" style="width:${v}%"></span>` : '');
  return `<div class="apercu-barre" aria-hidden="true">${seg('b-frais', pf)}${seg('b-projets', pp)}${seg('b-loisirs', pl)}${seg('b-reste', pr)}</div>`;
}
function htmlRepartition(mois, ex) {
  const t = C.montantsMois(mois, ex);
  return `<div class="apercu">
      <div class="apercu-ligne"><span>Paye</span><span class="chiffres">${fm(t.paye)}</span></div>
      ${barrePaye(t.paye, t.fraisPrevus, t.loisirsBudget, t.misDeCote, t.restePrevu)}
      <div class="apercu-ligne"><span><i class="point b-frais"></i>Frais prévus</span><span class="chiffres">−${fm(t.fraisPrevus)}</span></div>
      <div class="apercu-ligne"><span><i class="point b-loisirs"></i>Budget loisirs</span><span class="chiffres">−${fm(t.loisirsBudget)}</span></div>
      ${t.misDeCote ? `<div class="apercu-ligne"><span><i class="point b-projets"></i>Mis de côté pour les projets</span><span class="chiffres">−${fm(t.misDeCote)}</span></div>
        <div class="apercu-detail">${ex.filter((x) => x.mode === 'cote').map((x) => esc(x.nom)).join(', ')}</div>` : ''}
      <div class="apercu-total"><span><i class="point b-reste"></i>Reste prévu</span><strong class="chiffres ${t.restePrevu >= 0 ? 'positif' : 'negatif'}">${t.restePrevu > 0 ? '+' : ''}${fm(t.restePrevu)}</strong></div>
    </div>`;
}
function ouvrirDetailReste() {
  const mois = moisAffiche();
  const t = C.montantsMois(mois, extras(mois));
  const form = feuille('Reste prévu', `${htmlRepartition(mois, extras(mois))}
    <p class="aide marge">${t.restePrevu >= 0
    ? 'C\'est ce que vous pouvez mettre de côté en début de mois. Il n\'est pas compté dans le solde attendu.'
    : 'Les frais et les loisirs dépassent la paye. Baissez le budget loisirs ou une enveloppe pour revenir à zéro.'}</p>
    <div class="boutons"><button type="button" data-action="parametres-mois">Modifier la paye, les loisirs ou les dates</button></div>`, { sousTitre: C.libelleMois(mois.cle) });
  form.addEventListener('click', (e) => { if (e.target.closest('[data-action]')) fermerFeuilles(); }, true);
}

// ---------- Frais du mois ----------

function sousTexteLigne(mois, l, { categorie = true } = {}) {
  const infos = [];
  const cat = categorie ? categorieNom(mois.categories, l.categorieId) : '';
  if (cat) infos.push(esc(cat));
  if (l.echeance) infos.push(`échéance ${l.echeance.numero}/${l.echeance.total}`);
  if (l.sousPostes && l.sousPostes.length) infos.push(`${l.sousPostes.length} sous-postes`);
  if (!l.modeleId) infos.push('ce mois seulement');
  return infos.join(', ');
}

function vueFrais() {
  const mois = moisAffiche();
  if (!mois) return pasDeMois('Frais', 'frais');
  const ex = extras(mois);
  const projEnv = ex.filter((x) => x.mode === 'enveloppe');
  const s = C.sectionsFrais(mois);
  const auj = aujourdhui();
  const groupes = C.regrouperParCategorie(mois);

  const ligneADebiter = (l) => {
    const date = C.dateDebitPrevue(mois.cle, l.jour, C.moisDecale(mois) ? D.periodeDe(donnees, mois) : null);
    const enRetard = date && auj > date;
    const sous = sousTexteLigne(mois, l, { categorie: false });
    const quand = date ? C.dateRelative(date, auj, { avenir: true }) : 'sans date';
    return `<div class="cellule" data-test-ligne="${esc(l.libelle)}">
      <span class="pastille orange${enRetard ? ' plein' : ''}" aria-label="${l.jour ? `le ${l.jour}` : 'sans date'}">${l.jour || svg(choisirIcone([l.libelle], 'frais'))}</span>
      <button class="cellule-texte lien" data-action="detail-ligne" data-ligne="${esc(l.id)}"><span>${esc(l.libelle)}</span>
        <small>${enRetard ? `<strong class="orange-texte">${quand}</strong>` : quand}${sous ? `, ${sous}` : ''}</small></button>
      <span class="chiffres orange-texte">${fm(C.restantLigne(l))}</span>
      <button class="coche" data-action="debite" data-ligne="${esc(l.id)}" aria-label="Marquer ${esc(l.libelle)} comme débité"></button>
    </div>`;
  };
  const ligneEnveloppe = (l) => {
    const dep = C.depenseLigne(l);
    const rest = C.restantLigne(l);
    return `<div class="cellule enveloppe" data-test-ligne="${esc(l.libelle)}">
      <span class="pastille ${rest > 0 ? 'vert' : 'rouge'}">${svg(choisirIcone([l.libelle], 'enveloppe'))}</span>
      <button class="cellule-texte lien" data-action="detail-ligne" data-ligne="${esc(l.id)}"><span>${esc(l.libelle)}</span>
        <small>${fm(dep)} sur ${fm(l.prevu)}</small>
        ${jauge(dep, l.prevu, 'vert', `env-${l.id}`)}</button>
      <span class="chiffres ${rest > 0 ? 'positif' : 'negatif'}">${fm(rest)}</span>
      <button class="plus-petit" data-action="ajouter-mouvement" data-ligne="${esc(l.id)}" aria-label="Ajouter une dépense à ${esc(l.libelle)}">${svg('plus')}</button>
    </div>`;
  };
  const ligneDebitee = (l) => {
    const dep = C.depenseLigne(l);
    const rest = C.restantLigne(l);
    const dates = [...l.mouvements].map((m) => m.date).sort();
    return `<div class="cellule passe" data-test-ligne="${esc(l.libelle)}">
      <span class="pastille gris" aria-hidden="true">${l.jour || svg(choisirIcone([l.libelle], 'frais'))}</span>
      <button class="cellule-texte lien" data-action="detail-ligne" data-ligne="${esc(l.id)}"><span>${esc(l.libelle)}</span>
        <small>débité le ${C.formatDateCourte(dates[dates.length - 1])}${rest !== 0 ? `, ${rest < 0 ? 'dépassement' : 'reste'} ${fm(Math.abs(rest))}` : ''}</small></button>
      ${montantMoins(dep)}
    </div>`;
  };
  const caseRecap = (cible, nom, classe, texte) => `<button class="recap-case" data-action="aller" data-cible="${cible}"><span>${nom}</span><strong class="chiffres ${classe}">${texte}</strong></button>`;

  return `${enteteMois(mois, 'Frais')}
    <div class="recap">
      ${caseRecap('f-debiter', 'À débiter', 'orange-texte', fm(s.totalADebiter))}
      ${caseRecap('f-enveloppes', 'Enveloppes', s.restantEnveloppes > 0 ? 'positif' : 'negatif', fm(s.restantEnveloppes))}
      ${caseRecap('f-debite', 'Déjà débité', 'depense', `${s.totalDebite > 0 ? '−' : ''}${fm(s.totalDebite)}`)}
    </div>
    ${s.aDebiter.length ? `<h2 class="titre-section" id="f-debiter">À débiter <span class="compte orange">${s.aDebiter.length}</span></h2>
      <div class="groupe">${s.aDebiter.map(ligneADebiter).join('')}</div>
      <p class="aide marge">Touchez le rond quand le débit est passé.</p>` : (s.debites.length ? `<div class="groupe" id="f-debiter"><div class="cellule"><span class="pastille vert">${svg('coche')}</span>
        <span class="cellule-texte"><span>Tout est débité</span><small>plus aucun prélèvement à attendre ce mois-ci</small></span></div></div>` : '')}
    ${s.enveloppes.length ? `<h2 class="titre-section" id="f-enveloppes">Enveloppes <span class="compte vert">${s.enveloppes.length}</span></h2><div class="groupe">${s.enveloppes.map(ligneEnveloppe).join('')}</div>` : ''}
    ${projEnv.length ? `<h2 class="titre-section">Projets intégrés <span class="compte violet">${projEnv.length}</span></h2>
      <div class="groupe">${projEnv.map((x) => `<button class="cellule" data-action="ouvrir-projet" data-id="${esc(x.id)}">
        <span class="pastille violet">${svg(choisirIcone([x.nom], 'projets'))}</span>
        <span class="cellule-texte"><span>${esc(x.nom)}</span><small>${fm(x.depense)} sur ${fm(x.part)} ce mois-ci</small>${jauge(x.depense, x.part, 'violet')}</span>
        <span class="chiffres ${x.restant > 0 ? 'positif' : 'negatif'}">${fm(x.restant)}</span><span class="chevron" aria-hidden="true"></span></button>`).join('')}</div>` : ''}
    ${s.debites.length ? `<h2 class="titre-section" id="f-debite">Déjà débité <span class="compte rouge">${s.debites.length}</span></h2>
      <div class="groupe">${s.debites.map(ligneDebitee).join('')}</div>` : ''}
    ${mois.lignes.length ? '' : '<div class="groupe"><p class="vide">Aucune ligne ce mois-ci.</p></div>'}
    <div class="groupe"><button class="cellule lien-action" data-action="ajouter-ligne-mois">${svg('plus')}Ajouter une ligne pour ce mois</button></div>
    ${groupes.length > 1 ? `<details class="groupe pad pliable"><summary>Sous-totaux par catégorie</summary>
      ${groupes.map((g) => `<div class="rangee"><span class="cellule-texte"><span>${esc(g.categorie ? g.categorie.nom : 'Sans catégorie')}</span><small>${fm(g.prevu)} prévus</small></span>
        <span class="doux petit">reste <strong class="chiffres${cls(g.restant)}">${fm(g.restant)}</strong></span></div>`).join('')}</details>` : ''}
    <h2 class="titre-section">Votre paye ce mois-ci</h2>
    ${htmlRepartition(mois, ex)}
    <div class="boutons"><button data-action="parametres-mois">Modifier la paye, les loisirs ou les dates</button></div>`;
}

function ouvrirDetailLigne(id) {
  const mois = moisAffiche();
  const l = trouverLigne(mois, id);
  if (!l) return;
  const dep = C.depenseLigne(l);
  const rest = C.restantLigne(l);
  const debit = C.estTypeDebit(l);
  const mvts = [...l.mouvements].sort((a, b) => (a.date < b.date ? 1 : -1));
  const cat = categorieNom(mois.categories, l.categorieId);
  const form = feuille(l.libelle, `
    <div class="recap">
      <div><span>Prévu</span><strong class="chiffres">${fm(l.prevu)}</strong></div>
      <div><span>${debit ? 'Débité' : 'Dépensé'}</span><strong class="chiffres${dep ? ' depense' : ''}">${dep > 0 ? '−' : ''}${fm(Math.abs(dep))}</strong></div>
      <div><span>Restant</span><strong class="chiffres ${rest > 0 ? 'positif' : cls(rest)}">${fm(rest)}</strong></div>
    </div>
    ${debit ? '' : `<div style="margin:0 4px 6px">${jauge(dep, l.prevu, 'vert')}</div>`}
    <div class="boutons">
      ${debit && !mvts.length ? `<button type="button" class="principal" data-action="debite" data-ligne="${esc(l.id)}">Débité (${fm(l.prevu)})</button>` : ''}
      <button type="button" class="${debit ? '' : 'principal'}" data-action="ajouter-mouvement" data-ligne="${esc(l.id)}">${debit ? (mvts.length ? '+ Autre mouvement' : 'Autre montant') : '+ Dépense'}</button>
    </div>
    ${l.sousPostes && l.sousPostes.length ? `<h3 class="titre-section">Sous-postes</h3><div class="groupe">
      ${l.sousPostes.map((s) => `<div class="cellule"><span class="pastille gris">${svg(choisirIcone([s.libelle], 'frais'))}</span><span class="cellule-texte"><span>${esc(s.libelle)}</span></span><span class="chiffres">${fm(s.montant)}</span></div>`).join('')}</div>` : ''}
    <h3 class="titre-section">${debit ? 'Mouvements' : 'Dépenses'}</h3>
    <div class="groupe">${mvts.length ? mvts.map((m) => ligneMouvement({ ...m, ligneId: l.id, destination: l.libelle }, { avecDestination: false })).join('')
    : `<p class="vide">${debit ? 'Pas encore débité.' : 'Aucune dépense.'}</p>`}</div>
    <div class="groupe"><button type="button" class="cellule lien-action" data-action="modifier-ligne-mois" data-ligne="${esc(l.id)}">Modifier ou retirer la ligne</button></div>`, {
    sousTitre: [C.TYPES[l.type], l.jour ? `le ${l.jour}` : '', cat, l.echeance ? `échéance ${l.echeance.numero}/${l.echeance.total}` : '', l.modeleId ? '' : 'ce mois seulement'].filter(Boolean).join(', '),
  });
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-action]')) fermerFeuilles();
  }, true);
}

/** Écran sans contenu : une icône, une phrase, un bouton. */
function etatVide(icone, titre, texte, bouton, couleur = '') {
  return `<div class="groupe vide"><span class="pastille ${couleur}">${svg(icone)}</span><h3>${titre}</h3><p>${texte}</p>${bouton ? `<div class="boutons">${bouton}</div>` : ''}</div>`;
}
function pasDeMois(titre, icone) {
  return `${entete(titre)}${etatVide(icone, 'Aucun mois pour l\'instant', 'Créez votre premier mois pour commencer le suivi.',
    `<button class="principal" data-action="nouveau-mois">Créer ${esc(C.libelleMois(D.cleProposee(donnees)))}</button>`)}`;
}

// ---------- Loisirs ----------

function vueLoisirs() {
  const mois = moisAffiche();
  if (!mois) return pasDeMois('Loisirs', 'loisirs');
  const auj = aujourdhui();
  const t = C.montantsMois(mois);
  const l = C.etatLoisirs(mois, D.payeDateSuivant(donnees, mois.cle), auj, D.periodeDe(donnees, mois));
  const enCours = D.moisEnCours(donnees);
  const estCourant = enCours && enCours.cle === mois.cle;
  const ic = estCourant ? l.indexCourant : null;
  const numCourant = ic === null ? 0 : ic + 1;

  const dates = (s) => `${jourCourt(s.debut)} au ${jourCourt(s.fin)}`;
  const chiffres = (s) => `<p class="semaine-chiffres"><span><strong class="chiffres">${fm(s.depense)}</strong> dépensés</span><span>budget <strong class="chiffres${cls(s.budget)}">${fm(s.budget)}</strong></span></p>
      ${s.ajustement ? `<p class="semaine-report${s.ajustement > 0 ? ' plus' : ''}">${fm(s.base)} ${s.ajustement > 0 ? '+' : '−'} ${fm(Math.abs(s.ajustement))} ${s.ajustement > 0 ? 'non dépensés avant' : 'dépassés avant'}</p>` : ''}`;
  const depenses = (s) => `${s.mouvements.map((m) => ligneMouvement({ ...m, ligneId: '', destination: 'Loisirs' }, { avecDestination: false })).join('')}
      <button class="cellule lien-action" data-action="saisie" data-date="${auj >= s.debut && auj <= s.fin ? auj : s.debut}">${svg('plus')}Ajouter une dépense</button>`;
  const reste = (s, etiquette) => `<div class="semaine-reste"><strong class="chiffres${cls(s.restant)}">${fm(s.restant)}</strong><small>${s.restant < 0 ? 'dépassé' : etiquette}</small></div>`;

  const courante = (s) => `<section class="semaine courante" id="semaine-${s.numero}" data-test-semaine="${s.numero}">
      <div class="semaine-tete">
        <div class="semaine-ligne"><div><h3>${auj < s.debut ? `Semaine ${s.numero}` : 'Cette semaine'}</h3><small>${dates(s)}</small></div>${reste(s, 'à dépenser')}</div>
        ${jauge(s.depense, s.budget, '', `sem-${mois.cle}-${s.numero}`)}${chiffres(s)}
      </div>
      <div class="semaine-corps">${depenses(s)}</div></section>`;
  // Les autres semaines sont repliées : un toucher montre leurs dépenses.
  const pliee = (s, etiquette) => {
    const cle = `${mois.cle}-${s.numero}`;
    return `<details class="semaine" id="semaine-${s.numero}" data-semaine="${cle}" data-test-semaine="${s.numero}" ${etat.semaines.get(cle) ? 'open' : ''}>
      <summary><div class="semaine-ligne"><div><h3>Semaine ${s.numero}</h3><small>${dates(s)}</small></div>${reste(s, etiquette)}<span class="chevron" aria-hidden="true"></span></div>
        ${jauge(s.depense, s.budget)}</summary>
      <div class="semaine-corps">${chiffres(s)}${depenses(s)}</div></details>`;
  };
  const passees = l.semaines.filter((s, i) => ic === null || i < ic);
  const avenir = l.semaines.filter((s, i) => ic !== null && i > ic);
  return `${enteteMois(mois, 'Loisirs')}
    <section class="resume">
      <p class="resume-libelle">${estCourant && ic !== null ? 'Il vous reste ce mois-ci' : 'Il restait à la fin du mois'}</p>
      <p class="resume-montant chiffres${cls(t.loisirsRestants)}" ${anime(`resume-${mois.cle}`, t.loisirsRestants)}>${fmGrand(t.loisirsRestants)}</p>
      <p class="resume-sous">${fm(t.loisirsDepenses)} dépensés sur ${fm(t.loisirsBudget)}${l.depassementMois > 0 ? `. <strong class="negatif">Dernière semaine dépassée de ${fm(l.depassementMois)}</strong>` : ''}</p>
      <div class="frise">${l.semaines.map((s) => `<button class="${s.numero === numCourant ? 'courante' : ''}" data-action="aller" data-cible="semaine-${s.numero}" aria-label="Voir la semaine ${s.numero}">
        ${jauge(s.depense, s.budget)}<span>Sem. ${s.numero}</span></button>`).join('')}</div>
    </section>
    ${ic === null ? '' : courante(l.semaines[ic])}
    ${avenir.length ? `<h2 class="titre-section">À venir</h2>${avenir.map((s) => pliee(s, 'à dépenser')).join('')}` : ''}
    ${passees.length ? `<h2 class="titre-section">${ic === null ? 'Semaine par semaine' : 'Semaines passées'}</h2>${passees.map((s) => pliee(s, 'non dépensé')).join('')}` : ''}
    <p class="aide marge">${l.semaines.length} semaines de ${fm(l.semaines[0].base)}. ${esc(phraseNonDepense(l.regles.nonDepense))} ${esc(phraseDepassement(l.regles.depassement))}</p>
    <button class="discret" data-action="regles">Changer les règles</button>`;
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
  const ligneModele = (l) => {
    const cat = categorieNom(m.categories, l.categorieId);
    let info = [l.type === 'enveloppe' ? (cat ? '' : 'sans catégorie') : (l.jour ? `le ${l.jour}` : 'sans date'), cat ? esc(cat) : '',
      l.sousPostes && l.sousPostes.length ? `${l.sousPostes.length} sous-postes` : ''].filter(Boolean).join(', ');
    let badgeEtat = '';
    if (l.type === 'echelonne') {
      const et = C.etatEchelonne(l, reference);
      const k = C.ecartMois(l.moisDepart, reference) + 1;
      info = `${et === 'en-cours' ? `échéance ${k}/${l.nbEcheances}` : `${l.nbEcheances} fois`} dès ${esc(C.libelleMois(l.moisDepart).toLowerCase())}${l.jour ? `, le ${l.jour}` : ''}`;
      badgeEtat = et === 'en-cours' ? '' : ` <span class="badge gris">${et === 'a-venir' ? 'à venir' : 'terminé'}</span>`;
    }
    const [couleur, icone] = { enveloppe: ['vert', 'enveloppe'], echelonne: ['cobalt', 'carte'] }[l.type] || ['orange', 'frais'];
    return `<div class="cellule${badgeEtat ? ' passe' : ''}">
      <span class="pastille ${couleur}">${svg(choisirIcone([l.libelle], icone))}</span>
      <button class="cellule-texte lien" data-action="modifier-ligne-modele" data-ligne="${esc(l.id)}"><span>${esc(l.libelle)}${badgeEtat}</span><small>${info}</small></button>
      <span class="chiffres">${fm(l.prevu)}</span>
      <span class="chevron" aria-hidden="true"></span></div>`;
  };
  const r0 = C.reglesCompletes(donnees.regles);
  const liste = (titre, couleur, lignes, somme, type, ajout) => `<h2 class="titre-section">${titre} <span class="compte ${couleur}">${lignes.length}</span>${lignes.length ? `<span class="total-section chiffres">${fm(somme)}</span>` : ''}</h2>
    <div class="groupe">${lignes.map(ligneModele).join('')}
      <button class="cellule lien-action" data-action="ajouter-ligne-modele" data-type="${type}">${svg('plus')}${ajout}</button></div>`;
  return `<a class="retour" href="#reglages">Réglages</a>
    ${modeleASauvegarder() ? `<div class="bandeau"><span><strong>Modèle modifié.</strong> Sauvegardez-le pour ne pas le perdre.</span>
      <button class="petit-bouton principal" data-action="exporter">Sauvegarder</button></div>` : ''}
    ${entete('Modèle', `La base de chaque nouveau mois : <strong class="chiffres">${fm(total)}</strong> de frais permanents`, { reglages: false })}
    ${m.lignes.length ? '' : `<div class="groupe pad">
      <h3>Avant de commencer : vos règles</h3>
      <ul class="puces-texte">
        <li>Le mois commence ${esc(phrasePaye(r0.paye))}.</li>
        <li>${esc(phraseNonDepense(r0.nonDepense))}</li>
        <li>${esc(phraseDepassement(r0.depassement))}</li>
      </ul>
      <div class="boutons" style="margin-bottom:0"><button data-action="regles" data-premier="1">${donnees.reglesChoisies ? 'Revoir mes règles' : 'Choisir mes règles'}</button></div>
    </div>`}
    <details class="groupe pad pliable" ${m.lignes.length ? '' : 'open'}><summary>Comment remplir le modèle ?</summary>
      <p><strong>Une ligne = un mouvement sur votre relevé bancaire.</strong></p>
      <ul class="puces-texte">
        <li><strong>Débit unique</strong> : part en une fois, un jour précis (loyer, abonnement).</li>
        <li><strong>Enveloppe</strong> : se dépense en plusieurs fois (courses, coiffeur).</li>
        <li><strong>Sous-postes</strong> : le détail d'<em>un seul</em> débit qui paie plusieurs choses (virement compte joint = courses + électricité + assurance).</li>
        <li><strong>Catégorie</strong> : un simple rangement avec sous-total. Deux prélèvements Free à des jours différents = deux lignes, rangées dans la catégorie « Free ».</li>
      </ul>
      <p class="aide">Modifier le modèle ne change pas les mois déjà créés.</p></details>
    ${liste('Débits', 'orange', r.debits, r.totalDebits, 'debit', 'Ajouter un débit')}
    ${liste('Enveloppes', 'vert', r.enveloppes, r.totalEnveloppes, 'enveloppe', 'Ajouter une enveloppe')}
    ${liste('En plusieurs fois', '', r.echelonnes, r.totalEchelonnes, 'echelonne', 'Ajouter un paiement en plusieurs fois')}
    <h2 class="titre-section">Catégories <span class="compte">${m.categories.length}</span>
      ${m.categories.length > 1 ? `<button class="lien-titre" data-action="reordonner">${etat.reordonner ? 'Terminé' : 'Réordonner'}</button>` : ''}</h2>
    <div class="groupe">${m.categories.map((c, i) => {
    const n = m.lignes.filter((l) => l.categorieId === c.id).length;
    return `<div class="cellule">
        <button class="cellule-texte lien" data-action="renommer-categorie" data-id="${esc(c.id)}"><span>${esc(c.nom)}</span><small>${pluriel(n, 'ligne')}</small></button>
        ${etat.reordonner ? boutonsOrdre('deplacer-categorie', 'data-id', c.id, i, m.categories.length) : '<span class="chevron" aria-hidden="true"></span>'}</div>`;
  }).join('')}
      <button class="cellule lien-action" data-action="ajouter-categorie">${svg('plus')}Ajouter une catégorie</button></div>
    <p class="aide marge">Les catégories rangent les lignes avec un sous-total. Vous pouvez aussi en créer une depuis le formulaire d'une ligne.</p>`;
}

// ---------- Projets (budgets à part) ----------

function texteModeProjet(p) {
  if (!C.projetIntegre(p)) return 'À part, ne compte dans aucun mois';
  const noms = [...p.mois].sort().map((c) => C.libelleMois(c));
  return `${p.mode === 'cote' ? 'Mis de côté' : 'En enveloppe'} sur ${noms.join(', ')}`;
}

function vueProjets() {
  const liste = donnees.projets || [];
  const ajout = (classe) => `<button class="${classe}" data-action="nouveau-projet">${svg('plus')}Nouveau projet</button>`;
  return `${entete('Projets', 'Cadeaux, fête, vacances : à part du mois.')}
    ${liste.length ? `${liste.map((p) => {
    const e = C.etatProjet(p);
    const fini = e.nbPostes > 0 && e.nbPayes === e.nbPostes;
    return `<button class="carte-projet" data-action="ouvrir-projet" data-id="${esc(p.id)}">
        <span class="carte-projet-tete"><span class="pastille violet">${svg(choisirIcone([p.nom], 'projets'))}</span>
          <span class="cellule-texte"><span>${esc(p.nom)}</span><small>${esc(texteModeProjet(p))}</small></span><span class="chevron" aria-hidden="true"></span></span>
        <span class="carte-projet-bas"><span><strong class="chiffres ${e.restant > 0 ? 'positif' : (e.restant < 0 ? 'negatif' : '')}">${fmGrand(e.restant)}</strong> ${fini ? 'non dépensés' : 'restants'}</span><span>sur <span class="chiffres">${fm(e.total)}</span></span></span>
        ${jauge(e.paye, e.total, 'violet')}
        <span class="carte-projet-bas"><span>${fini ? 'Tout est payé' : `${e.nbPayes} sur ${e.nbPostes} payé${e.nbPayes > 1 ? 's' : ''}`}</span>${e.paye ? `<span class="chiffres depense">−${fm(e.paye)}</span>` : ''}</span>
      </button>`;
  }).join('')}<div class="boutons">${ajout('')}</div>`
    : etatVide('projets', 'Prévoyez une grosse dépense', 'Par exemple les cadeaux de Noël : une ligne par personne, puis vous cochez au fur et à mesure des achats. Un projet reste à part et ne touche à aucun calcul du mois, sauf si vous le décidez.', ajout('principal'), 'violet')}`;
}

function vueProjet() {
  const p = projetOuvert();
  if (!p) return '<a class="retour" href="#projets">Projets</a><div class="groupe"><p class="vide">Ce projet n\'existe plus.</p></div>';
  const e = C.etatProjet(p);
  const rep = C.repartitionProjet(p, (c) => D.periodeParCle(donnees, c), aujourdhui());
  const postes = [...p.postes].sort((a, b) => (a.paiement ? 1 : 0) - (b.paiement ? 1 : 0) || (b.prevu - a.prevu));
  return `<a class="retour" href="#projets">Projets</a>
    ${entete(p.nom, esc(texteModeProjet(p)), { reglages: false })}
    <section class="hero projet">
      <p class="hero-libelle">Reste à dépenser</p>
      <p class="hero-montant chiffres" data-test="projet-restant" ${anime(`projet-${p.id}`, e.restant)}>${fmGrand(e.restant)}</p>
      ${jauge(e.paye, e.total, 'violet', `projet-j-${p.id}`)}
      <div class="hero-detail">
        <div><span>Budget total</span><strong class="chiffres">${fm(e.total)}</strong></div>
        <div><span>Déjà dépensé</span><strong class="chiffres">${e.paye ? '−' : ''}${fm(e.paye)}</strong></div>
      </div>
    </section>
    <h2 class="titre-section">Postes <span class="compte violet">${e.nbPayes}/${e.nbPostes}</span></h2>
    <div class="groupe">${postes.map((x) => `<div class="cellule${x.paiement ? ' passe' : ''}" data-test-poste="${esc(x.libelle)}">
        <button class="cellule-texte lien" data-action="modifier-poste" data-id="${esc(x.id)}"><span>${esc(x.libelle)}</span>
          <small>${x.paiement ? `payé le ${C.formatDateCourte(x.paiement.date)}${x.paiement.montant !== x.prevu ? `, prévu ${fm(x.prevu)}` : ''}` : 'à payer'}</small></button>
        ${x.paiement ? montantMoins(x.paiement.montant) : `<span class="chiffres">${fm(x.prevu)}</span>`}
        <button class="coche${x.paiement ? ' cochee' : ''}" data-action="payer-poste" data-id="${esc(x.id)}" aria-label="${x.paiement ? `Annuler le paiement de ${esc(x.libelle)}` : `Marquer ${esc(x.libelle)} comme payé`}"></button>
      </div>`).join('')}
      <form class="ajout-poste" data-ajout-poste>
        <input name="libelle" placeholder="${e.nbPostes ? 'Ajouter…' : 'Ex. Mathieu'}" autocomplete="off" enterkeyhint="next" aria-label="Nom du poste">
        <input name="prevu" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Montant prévu">
        <button type="submit" class="plus-petit" aria-label="Ajouter le poste">${svg('plus')}</button>
      </form>
    </div>
    <p class="aide marge">Touchez le rond quand c'est payé. Touchez la ligne pour corriger le montant ou la date.</p>
    ${rep.length ? `<h2 class="titre-section">Dans vos mois</h2>
      <div class="groupe">${rep.map((r) => `<div class="cellule"><span class="cellule-texte"><span>${esc(C.libelleMois(r.cle))}</span>
        <small>${p.mode === 'cote' ? 'mis de côté' : `${fm(r.depense)} dépensés`}${r.termine ? ', terminé' : ''}</small></span>
        <span class="valeur-droite"><span class="chiffres">${fm(r.part)}</span><small>part du mois</small></span></div>`).join('')}</div>
      ${rep.length > 1 ? '<p class="aide marge">Parts égales ; quand un mois se termine, ce qui n\'a pas été dépensé passe aux mois suivants, et un dépassement les réduit.</p>' : ''}` : ''}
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
    <p class="libelle-champ">L'intégrer au budget de vos mois ?</p>
    <div class="segment">
      ${Object.entries(C.MODES_PROJET).map(([k, v]) => `<label><input type="radio" name="mode" value="${k}" ${p.mode === k ? 'checked' : ''}><span>${k === 'apart' ? 'Non, à part' : (k === 'enveloppe' ? 'En enveloppe' : 'Mis de côté')}</span></label>`).join('')}
    </div>
    <p class="aide" data-aide-mode></p>
    <div data-zone-mois>
      <p class="libelle-champ">Dans quel(s) mois ?</p>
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
    extra: existant ? '<button type="button" class="supprimer" data-supprimer>Supprimer le projet</button>' : '',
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
  if (!existant) form.nom.focus({ preventScroll: true });
  if (existant) {
    form.querySelector('[data-supprimer]').addEventListener('click', async () => {
      if (!await confirmer(`Supprimer le projet « ${existant.nom} » et ses ${pluriel(existant.postes.length, 'poste')} ? Cette action est définitive.`)) return;
      fermerFeuilles();
      modifier((d) => { d.projets = d.projets.filter((x) => x.id !== existant.id); });
      location.hash = '#projets';
      toast('Projet supprimé', { annulable: true });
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
  toast(x.paiement ? `${x.libelle}, payé` : `${x.libelle}, paiement annulé`, { annulable: true });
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
      toast('Poste modifié', { annulable: true });
      return true;
    },
    extra: '<button type="button" class="supprimer" data-supprimer>Supprimer ce poste</button>',
  });
  const maj = () => { form.querySelector('[data-zone-paiement]').hidden = !form.paye.checked; };
  form.paye.addEventListener('change', maj);
  maj();
  form.querySelector('[data-supprimer]').addEventListener('click', async () => {
    if (!await confirmer(`Supprimer « ${x.libelle} » du projet ?`)) return;
    fermerFeuilles();
    modifier(() => { p.postes = p.postes.filter((y) => y.id !== x.id); });
    toast('Poste supprimé', { annulable: true });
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
  const enCours = D.moisEnCours(donnees);
  // Créer le mois suivant clôture le mois en cours : le bouton n'est mis en avant qu'en fin de période.
  const bientot = !enCours || C.ecartJours(aujourdhui(), D.periodeDe(donnees, enCours).fin) <= 5;
  const creer = `<div class="boutons"${bientot ? ' style="margin-top:0"' : ''}><button class="${bientot ? 'principal' : ''}" data-action="nouveau-mois">${svg('plus')}Créer ${esc(C.libelleMois(D.cleProposee(donnees)))}</button></div>`;
  if (!liste.length) return pasDeMois('Mois', 'mois');
  return `${entete('Mois', 'Touchez un mois pour voir son bilan.')}
    ${bientot ? creer : ''}
    <div class="groupe">${liste.map((m) => {
    const b = C.bilanMois(m, extras(m));
    const [a] = m.cle.split('-');
    const nom = C.libelleMois(m.cle);
    const abrev = { Juillet: 'juil', Juin: 'juin', Février: 'fév', Août: 'août', Mars: 'mars' }[nom.split(' ')[0]] || nom.slice(0, 3).toLowerCase();
    return `<button class="cellule" data-action="voir-bilan" data-cle="${esc(m.cle)}">
      <span class="pastille mois${m.clos ? ' gris' : ''}"><span>${abrev}<small>${a}</small></span></span>
      <span class="cellule-texte"><span>${esc(nom.split(' ')[0])}</span>
        <small>paye ${fm(b.paye)}</small></span>
      <span class="valeur-droite">${montantSigne(b.resteReel)}${m.clos ? '<small>reste réel</small>' : '<small class="cobalt-texte">en cours</small>'}</span>
      <span class="chevron" aria-hidden="true"></span></button>`;
  }).join('')}</div>
    <p class="aide marge">Reste réel = paye − tout ce qui est sorti du compte pendant le mois.</p>
    ${bientot ? '' : creer}`;
}

function htmlBilan(mois) {
  const b = C.bilanMois(mois, extras(mois));
  return `<div class="hero petit-hero">
      <p class="hero-libelle">${mois.clos ? 'Reste réel du mois' : 'Reste à ce jour'}</p>
      <p class="hero-montant chiffres">${b.resteReel > 0 ? '+' : ''}${fmGrand(b.resteReel)}</p>
      <div class="hero-detail">
        <div><span>Paye</span><strong class="chiffres">${fm(b.paye)}</strong></div>
        <div><span>Reste prévu</span><strong class="chiffres">${b.restePrevu > 0 ? '+' : ''}${fm(b.restePrevu)}</strong></div>
      </div>
    </div>
    <div class="groupe">
      <div class="cellule"><span class="pastille orange">${svg('frais')}</span><span class="cellule-texte"><span>Frais débités</span><small>sur ${fm(b.fraisPrevus)} prévus</small>${jauge(b.fraisDebites, b.fraisPrevus, 'orange')}</span>${montantMoins(b.fraisDebites)}</div>
      <div class="cellule"><span class="pastille">${svg('loisirs')}</span><span class="cellule-texte"><span>Loisirs dépensés</span><small>sur ${fm(b.loisirsPrevus)} prévus</small>${jauge(b.loisirsDepenses, b.loisirsPrevus)}</span>${montantMoins(b.loisirsDepenses)}</div>
      ${b.misDeCote ? `<div class="cellule"><span class="pastille violet">${svg('projets')}</span><span class="cellule-texte"><span>Mis de côté pour les projets</span></span><span class="chiffres">${fm(b.misDeCote)}</span></div>` : ''}
    </div>
    ${b.nonDebitees.length ? `<h3 class="titre-section">Pas encore débité <span class="compte orange">${b.nonDebitees.length}</span></h3>
      <div class="groupe">${[...b.nonDebitees].sort((x, y) => (x.jour || 99) - (y.jour || 99)).map((l) => `<div class="cellule"><span class="pastille orange">${l.jour || svg('frais')}</span>
        <span class="cellule-texte"><span>${esc(l.libelle)}</span></span><span class="chiffres orange-texte">${fm(l.prevu)}</span></div>`).join('')}</div>`
    : '<p class="aide marge">Tous les débits uniques ont été débités.</p>'}`;
}

function ouvrirBilan(cle, titre) {
  const mois = D.trouverMois(donnees, cle);
  if (!mois) return;
  const form = feuille(titre || `Bilan de ${C.libelleMois(cle)}`, htmlBilan(mois), {
    extra: `<div class="boutons"><button type="button" data-ouvrir="frais">Voir les frais</button><button type="button" data-ouvrir="loisirs">Voir les loisirs</button></div>
      <button type="button" class="supprimer" data-supprimer>Supprimer ce mois</button>`,
  });
  form.querySelectorAll('[data-ouvrir]').forEach((b) => b.addEventListener('click', () => {
    fermerFeuilles();
    const enCours = D.moisEnCours(donnees);
    etat.moisVu = enCours && enCours.cle === cle ? null : cle;
    const cible = `#${b.dataset.ouvrir}`;
    if (location.hash === cible) rendre(); else location.hash = cible;
  }));
  form.querySelector('[data-supprimer]').addEventListener('click', async () => {
    const n = C.mouvementsDuMois(mois).length;
    if (!await confirmer(`Supprimer ${C.libelleMois(cle)} et ${n > 1 ? `ses ${n} dépenses` : (n ? 'sa dépense' : 'ses réglages')} ? Cette action est définitive.`)) return;
    fermerFeuilles();
    modifier((d) => {
      const estDernier = D.moisEnCours(d).cle === cle;
      d.mois = d.mois.filter((m) => m.cle !== cle);
      const dernier = D.moisEnCours(d);
      if (estDernier && dernier) dernier.clos = false;
    });
    toast('Mois supprimé', { annulable: true });
  });
}

// ---------- Réglages ----------

function carteModele() {
  const r = C.modeleRange(donnees.modele);
  const nb = r.debits.length + r.enveloppes.length + r.echelonnes.length;
  return `<a class="carte-modele" href="#modele">
      <span class="carte-modele-tete">
        <span class="carte-modele-icone">${svg('modele')}</span>
        <span class="carte-modele-texte"><strong>Modèle des mois</strong><small>La base copiée dans chaque nouveau mois</small>
          ${modeleASauvegarder() ? '<span class="badge orange">modifié, à sauvegarder</span>' : ''}</span>
        <span class="chevron" aria-hidden="true"></span>
      </span>
      ${nb ? `<span class="carte-modele-chiffres">
        <span><small>Débits</small><strong class="chiffres orange-texte">${fm(r.totalDebits)}</strong></span>
        <span><small>Enveloppes</small><strong class="chiffres vert-texte">${fm(r.totalEnveloppes)}</strong></span>
        <span><small>Par mois</small><strong class="chiffres">${fm(r.totalDebits + r.totalEnveloppes)}</strong></span>
      </span>
      <span class="carte-modele-pied">${pluriel(r.debits.length, 'débit')}, ${pluriel(r.enveloppes.length, 'enveloppe')}${r.echelonnes.length ? `, ${r.echelonnes.length} en plusieurs fois` : ''}</span>`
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
      <span class="pastille">${svg('regles')}</span>
      <span class="cellule-texte"><span>Règles du mois</span><small>Paye ${esc(phrasePaye(r.paye).replace(/ \(.*\)/, ''))}</small></span>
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
    <p class="aide marge">Trois réglages qui décident des dates de vos semaines et de vos budgets loisirs. Vous pourrez les changer plus tard dans Réglages.</p>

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
  if (meta) meta.content = sombre ? '#0b101d' : '#f3f4f8';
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
  const faite = donnees.derniereSauvegarde;
  const retour = { accueil: 'Accueil', frais: 'Frais', loisirs: 'Loisirs', projets: 'Projets', historique: 'Mois' }[etat.avantReglages] || 'Accueil';
  let pourquoi = `${pluriel(donnees.mois.length, 'mois', '')} et ${pluriel(nbMvts, 'dépense')} sur ce téléphone`;
  if (rappel) pourquoi = modeleASauvegarder() ? 'Votre modèle a changé depuis.' : (faite ? 'Un mois a été créé depuis, ou elle a plus de 30 jours.' : 'En cas de perte du téléphone, tout serait à refaire.');
  return `<a class="retour" href="#${etat.avantReglages}">${retour}</a>
    ${entete('Réglages', '', { reglages: false })}
    ${carteModele()}
    <div class="groupe">${carteRegles()}</div>
    <h2 class="titre-section">Sauvegarde</h2>
    <div class="groupe">
      <div class="cellule"><span class="pastille ${rappel ? 'orange' : 'vert'}">${svg(rappel ? 'nuage' : 'coche')}</span>
        <span class="cellule-texte"><span>${faite ? `Dernière le ${dateHeure(faite)}` : 'Aucune sauvegarde'}</span><small>${pourquoi}</small></span></div>
      <button class="cellule lien-action" data-action="exporter">${svg('nuage')}Exporter une sauvegarde</button>
      <button class="cellule lien-action" data-action="importer">${svg('restaurer')}Restaurer une sauvegarde</button>
    </div>
    <p class="aide marge">Vos données restent uniquement sur ce téléphone. Rangez la sauvegarde dans Fichiers, sur iCloud Drive.</p>
    <h2 class="titre-section">Affichage</h2>
    <div class="segment" role="radiogroup" aria-label="Thème">
      ${Object.entries(THEMES).map(([k, v]) => `<label><input type="radio" name="theme" value="${k}" ${themeActuel() === k ? 'checked' : ''} data-action-theme><span>${v}</span></label>`).join('')}
    </div>
    ${themeActuel() === 'auto' ? '<p class="aide marge">Suit le réglage clair ou sombre de votre iPhone.</p>' : ''}
    <h2 class="titre-section">Appli</h2>
    <div class="groupe">
      <div class="cellule"><span class="cellule-texte"><span>Version</span></span><strong>Budget ${esc(VERSION)}</strong></div>
      <div class="cellule"><span class="cellule-texte"><span>Stockage protégé</span><small>l'iPhone garde les données de l'appli</small></span><strong>${stockageProtege === null ? '—' : stockageProtege ? 'oui' : 'non'}</strong></div>
      <button class="cellule lien-action" data-action="verifier-maj">Rechercher une mise à jour</button>
    </div>`;
}

// ---------- Saisie rapide et mouvements ----------

const AUTRE = '__autre';
/** Choix de la destination : Loisirs et les enveloppes en un toucher, les autres lignes dans une liste. */
function htmlDestination(mois, choix = '') {
  const lignes = [...mois.lignes].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
  const env = lignes.filter((l) => !C.estTypeDebit(l));
  const debits = lignes.filter((l) => C.estTypeDebit(l));
  const dansListe = debits.some((l) => l.id === choix);
  const puce = (v, icone, texte, couleur) => `<label class="puce ${couleur}"><input type="radio" name="destination" value="${esc(v)}" ${(dansListe ? AUTRE : choix) === v ? 'checked' : ''}><span>${icone ? svg(icone) : ''}${esc(texte)}</span></label>`;
  return `<p class="libelle-champ">Pour quoi ?</p>
    <div class="puces" role="radiogroup" aria-label="Pour quoi ?">${puce('', 'loisirs', 'Loisirs', 'cobalt')}
      ${env.map((l) => puce(l.id, choisirIcone([l.libelle], 'enveloppe'), l.libelle, 'vert')).join('')}
      ${debits.length ? puce(AUTRE, '', 'Un débit…', '') : ''}</div>
    ${debits.length ? `<select name="autreLigne" aria-label="Choisir le débit" style="margin-top:8px" ${dansListe ? '' : 'hidden'}>
      ${debits.map((l) => `<option value="${esc(l.id)}" ${l.id === choix ? 'selected' : ''}>${esc(l.libelle)}</option>`).join('')}</select>` : ''}`;
}
function htmlQuand(date) {
  const auj = aujourdhui();
  const hier = C.ajouterJours(auj, -1);
  const actif = date === auj ? 'auj' : (date === hier ? 'hier' : 'autre');
  const puce = (v, texte) => `<label class="puce"><input type="radio" name="quand" value="${v}" ${v === actif ? 'checked' : ''}><span>${texte}</span></label>`;
  return `<p class="libelle-champ">Quand ?</p>
    <div class="puces" role="radiogroup" aria-label="Quand ?">${puce('auj', 'Aujourd\'hui')}${puce('hier', 'Hier')}${puce('autre', 'Autre date')}</div>
    <input name="date" type="date" aria-label="Date" value="${esc(date)}" style="margin-top:8px" ${actif === 'autre' ? '' : 'hidden'}>`;
}
const destinationChoisie = (f) => {
  const v = f.querySelector('[name="destination"]:checked').value;
  return v === AUTRE ? f.autreLigne.value : v;
};

/** Relie les choix du formulaire et montre, pendant la saisie, ce qu'il restera après cette dépense. */
function brancherSaisie(form, mois, remplace = null) {
  const majEffet = () => {
    const montant = C.parseMontant(form.montant.value);
    const zone = form.querySelector('[data-effet]');
    const ligneId = destinationChoisie(form) || null;
    if (!montant || !form.date.value) { zone.innerHTML = ''; return; }
    const apres = C.simulerDepense(mois, { montant, date: form.date.value, ligneId, remplace });
    const dire = (v, ou) => (v < 0 ? `<span class="negatif">Dépassement de <strong class="chiffres negatif">${fm(-v)}</strong> ${ou}</span>` : `Restera <strong class="chiffres">${fm(v)}</strong> ${ou}`);
    if (ligneId) {
      const l = trouverLigne(apres, ligneId);
      const reste = C.restantLigne(l);
      zone.innerHTML = C.estTypeDebit(l)
        ? (reste === 0 ? 'Le montant prévu, pile.' : `Prévu <strong class="chiffres">${fm(l.prevu)}</strong>`)
        : dire(reste, `dans ${esc(l.libelle)}`);
      return;
    }
    const auj = aujourdhui();
    const e = C.etatLoisirs(apres, D.payeDateSuivant(donnees, mois.cle), auj, D.periodeDe(donnees, mois));
    const i = C.indexSemaine(e.semaines, form.date.value);
    const reste = e.semaines[i].restant;
    zone.innerHTML = dire(reste, i === e.indexCourant && !mois.clos ? 'cette semaine' : `en semaine ${i + 1}`);
  };
  form.addEventListener('change', (e) => {
    if (e.target.name === 'destination' && form.autreLigne) form.autreLigne.hidden = e.target.value !== AUTRE;
    if (e.target.name === 'quand') {
      const v = e.target.value;
      form.date.hidden = v !== 'autre';
      if (v !== 'autre') form.date.value = v === 'auj' ? aujourdhui() : C.ajouterJours(aujourdhui(), -1);
    }
    majEffet();
  });
  form.addEventListener('input', majEffet);
  majEffet();
}

function ouvrirSaisie({ ligneId = '', date = null, montant = null } = {}) {
  const mois = moisAffiche();
  if (!mois) return;
  const form = feuille('Nouvelle dépense', `
    <div class="champ-montant"><input name="montant" inputmode="decimal" autocomplete="off" placeholder="0,00" aria-label="Montant en euros" value="${montant !== null ? esc(C.montantPourSaisie(montant)) : ''}"></div>
    <p class="effet" data-effet aria-live="polite"></p>
    ${htmlDestination(mois, ligneId)}
    ${htmlQuand(date || aujourdhui())}
    <label for="s-note">Note</label><input id="s-note" name="note" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="facultatif, ex. Restaurant">`, {
    texteValider: 'Ajouter',
    sousTitre: C.libelleMois(mois.cle),
    onValider: (f) => {
      const montantC = C.parseMontant(f.montant.value);
      if (montantC === null || montantC === 0) { f.montant.focus(); return erreurFeuille(f, 'Indiquez un montant (ex. 12,50).'); }
      if (!f.date.value) return erreurFeuille(f, 'Indiquez une date.');
      const dest = destinationChoisie(f);
      const nom = dest ? trouverLigne(mois, dest).libelle : 'Loisirs';
      modifier(() => {
        const mvt = nouveauMouvement(montantC, f.date.value, f.note.value.trim());
        if (dest) trouverLigne(mois, dest).mouvements.push(mvt);
        else mois.loisirs.push(mvt);
      });
      toast(`${fm(montantC)} ajouté${montantC >= 200 ? 's' : ''}, ${nom}`, { annulable: true });
      return true;
    },
  });
  brancherSaisie(form, mois);
  form.montant.focus({ preventScroll: true });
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
    <div class="champ-montant"><input name="montant" inputmode="decimal" autocomplete="off" aria-label="Montant en euros" value="${esc(C.montantPourSaisie(r.m.montant))}"></div>
    <p class="effet" data-effet aria-live="polite"></p>
    ${htmlDestination(mois, ligneId || '')}
    ${htmlQuand(r.m.date)}
    <label for="m-note">Note</label><input id="m-note" name="note" autocomplete="off" enterkeyhint="done" value="${esc(r.m.note)}" placeholder="facultatif">`, {
    sousTitre: r.dest,
    onValider: (f) => {
      const montantC = C.parseMontant(f.montant.value);
      if (montantC === null) return erreurFeuille(f, 'Montant invalide (ex. 12,50).');
      if (!f.date.value) return erreurFeuille(f, 'Indiquez une date.');
      const dest = destinationChoisie(f);
      modifier(() => {
        Object.assign(r.m, { montant: montantC, date: f.date.value, note: f.note.value.trim() });
        if (dest !== (ligneId || '')) D.deplacerMouvement(mois, id, ligneId, dest);
      });
      toast('Dépense modifiée', { annulable: true });
      return true;
    },
    extra: '<button type="button" class="supprimer" data-supprimer>Supprimer cette dépense</button>',
  });
  brancherSaisie(form, mois, id);
  form.querySelector('[data-supprimer]').addEventListener('click', async () => {
    if (!await confirmer(`${r.m.note || r.dest}, ${fm(r.m.montant)}, le ${C.formatDateCourte(r.m.date)}.`)) return;
    fermer(form.parentElement);
    modifier(() => { r.liste.splice(r.liste.indexOf(r.m), 1); });
    toast('Dépense supprimée', { annulable: true });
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
  toast(`${l.libelle} débité`, { annulable: true });
}
/** Le rond se coche sous le doigt, puis la ligne change de place. */
function cocher(bouton, suite) {
  if (!bouton || !bouton.classList.contains('coche') || bouton.classList.contains('cochee') || animationsReduites()) { suite(); return; }
  bouton.classList.add('cochee', 'vient');
  bouton.style.pointerEvents = 'none';
  setTimeout(suite, 260);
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
    ${typesPossibles.length > 1 ? `<p class="libelle-champ">Type</p><div class="segment x2">${typesPossibles.map((t) => `<label><input type="radio" name="type" value="${t}" ${t === type ? 'checked' : ''}><span>${C.TYPES[t]}</span></label>`).join('')}</div>`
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
      <p class="libelle-champ">Sous-postes (facultatif)</p>
      <p class="aide">Pour <strong>un seul</strong> débit qui paie plusieurs choses (ex. virement compte joint = courses + électricité + assurance). Le montant prévu devient leur somme. Des jours différents = des lignes séparées.</p>
      <div data-sous-postes>${sousPostes.map((s) => htmlSousPoste(s)).join('')}</div>
      <button type="button" class="petit-bouton" data-ajout-sous-poste style="margin-top:6px">+ Ajouter un sous-poste</button>
    </div>
    ${contexte === 'mois' && l.modeleId ? '<label class="case"><input type="checkbox" name="appliquerModele"> Appliquer aussi au modèle</label>' : ''}`;
}
function htmlSousPoste(s = { libelle: '', montant: '' }) {
  return `<div class="sous-poste"><input name="sp-libelle" placeholder="Libellé" autocomplete="off" value="${esc(s.libelle)}">
    <input name="sp-montant" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${s.montant !== '' ? esc(C.montantPourSaisie(s.montant)) : ''}">
    <button type="button" class="carre danger" data-retirer-sous-poste aria-label="Retirer ce sous-poste">${svg('croix')}</button></div>`;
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
      extra: existante ? '<button type="button" class="supprimer" data-supprimer>Supprimer du modèle</button>' : '',
    });
  brancherFormulaireLigne(form);
  if (existante) {
    form.querySelector('[data-supprimer]').addEventListener('click', async () => {
      if (!await confirmer(`Supprimer « ${existante.libelle} » du modèle ? Les mois déjà créés ne changent pas.`)) return;
      fermerFeuilles();
      modifier((d) => { d.modele.lignes = d.modele.lignes.filter((x) => x.id !== existante.id); });
      toast('Ligne supprimée du modèle', { annulable: true });
    });
  } else {
    form.libelle.focus({ preventScroll: true });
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
      extra: existante ? '<button type="button" class="supprimer" data-supprimer>Retirer de ce mois</button>' : '',
    });
  brancherFormulaireLigne(form);
  if (existante) {
    form.querySelector('[data-supprimer]').addEventListener('click', async () => {
      const n = existante.mouvements.length;
      if (!await confirmer(`Retirer « ${existante.libelle} » de ${C.libelleMois(mois.cle)} ?${n ? ` ${n > 1 ? `Ses ${n} dépenses seront supprimées.` : 'Sa dépense sera supprimée.'}` : ''} Le modèle ne change pas.`, 'Retirer')) return;
      fermerFeuilles();
      modifier(() => { mois.lignes = mois.lignes.filter((x) => x.id !== existante.id); });
      toast('Ligne retirée de ce mois', { annulable: true });
    });
  } else {
    form.libelle.focus({ preventScroll: true });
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
    extra: c ? '<button type="button" class="supprimer" data-supprimer>Supprimer la catégorie</button>' : '',
  });
  form.nom.focus({ preventScroll: true });
  if (c) {
    form.querySelector('[data-supprimer]').addEventListener('click', async () => {
      if (!await confirmer(`Supprimer la catégorie « ${c.nom} » ? Ses lignes du modèle passeront « Sans catégorie ».`)) return;
      fermerFeuilles();
      modifier((d) => {
        d.modele.categories = d.modele.categories.filter((x) => x.id !== c.id);
        d.modele.lignes.forEach((l) => { if (l.categorieId === c.id) l.categorieId = null; });
      });
    });
  }
}

// ---------- Mois : création et paramètres ----------

function apercuMois(cle, payeTexte, loisirsTexte, payeDate) {
  const paye = C.parseMontant(payeTexte) || 0;
  const loisirs = C.parseMontant(loisirsTexte) || 0;
  return { paye, loisirs, a: C.apercuNouveauMois(donnees.modele, cle, paye, loisirs, D.projetsDuMois(donnees, cle, aujourdhui()), donnees.regles, payeDate || null) };
}
function resumeApercuMois(cle, payeTexte, loisirsTexte, payeDate) {
  if (!/^\d{4}-\d{2}$/.test(cle)) return '';
  const { a } = apercuMois(cle, payeTexte, loisirsTexte, payeDate);
  return `<span>Reste prévu <strong class="chiffres ${a.restePrevu >= 0 ? 'positif' : 'negatif'}">${a.restePrevu > 0 ? '+' : ''}${fm(a.restePrevu)}</strong></span><span>Loisirs <strong class="chiffres">${fm(a.loisirsParSemaine)}</strong> / sem.</span>`;
}

function htmlApercuMois(cle, payeTexte, loisirsTexte, payeDate = null) {
  if (!/^\d{4}-\d{2}$/.test(cle)) return '';
  const { a, paye, loisirs } = apercuMois(cle, payeTexte, loisirsTexte, payeDate);
  return `<div class="apercu">
      ${barrePaye(paye, a.fraisPrevus, loisirs, a.misDeCote, a.restePrevu)}
      <div class="apercu-ligne"><span><i class="point b-frais"></i>Frais prévus <small>${pluriel(a.nbLignes, 'ligne')}</small></span><span class="chiffres">${fm(a.fraisPrevus)}</span></div>
      ${a.echeances.length ? `<div class="apercu-detail">dont paiement${a.echeances.length > 1 ? 's' : ''} en plusieurs fois :
        ${a.echeances.map((x) => `<div class="rangee"><span>${esc(x.libelle)}, échéance ${x.numero}/${x.total}</span><span class="chiffres">${fm(x.prevu)}</span></div>`).join('')}</div>`
    : '<div class="apercu-detail">Aucun paiement en plusieurs fois ce mois-ci.</div>'}
      ${a.projets.length ? `<div class="apercu-detail">projets intégrés :
        ${a.projets.map((x) => `<div class="rangee"><span>${esc(x.nom)}, ${x.mode === 'cote' ? 'mis de côté' : 'enveloppe'}</span><span class="chiffres">${fm(x.part)}</span></div>`).join('')}</div>` : ''}
      <div class="apercu-ligne"><span><i class="point b-loisirs"></i>Loisirs</span><span class="chiffres">${fm(loisirs)}</span></div>
      <div class="apercu-detail">soit <strong class="chiffres">${fm(a.loisirsParSemaine)}</strong> par semaine sur ${a.nbSemaines} semaines</div>
      <div class="apercu-total"><span><i class="point b-reste"></i>Reste prévu</span><strong class="chiffres ${a.restePrevu >= 0 ? 'positif' : 'negatif'}" data-test="apercu-reste">${a.restePrevu > 0 ? '+' : ''}${fm(a.restePrevu)}</strong></div>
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
    <label for="n-paye">Paye (€)</label><input id="n-paye" name="paye" inputmode="decimal" autocomplete="off" value="${esc(payeDefaut)}" placeholder="0,00">
    <label for="n-loisirs">Budget loisirs (€)</label>
    <div class="pas"><button type="button" data-pas="-1000" aria-label="Enlever 10 €">−</button>
      <input id="n-loisirs" name="loisirs" inputmode="decimal" autocomplete="off" value="${esc(loisirsDefaut)}" placeholder="0,00">
      <button type="button" data-pas="1000" aria-label="Ajouter 10 €">+</button></div>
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
      avantModification = null;
      etat.moisVu = null;
      sauver();
      if (location.hash !== '#accueil' && location.hash !== '') location.hash = '#accueil';
      rendre();
      if (r.moisClos) setTimeout(() => ouvrirBilan(r.moisClos), 260);
      else toast(`${C.libelleMois(cle)} créé`);
      return true;
    },
  });
  const resume = document.createElement('p');
  resume.className = 'resume-pied';
  form.querySelector('.feuille-pied').prepend(resume);
  const majApercu = () => {
    form.querySelector('[data-apercu]').innerHTML = htmlApercuMois(form.cle.value, form.paye.value, form.loisirs.value, form.payeDate.value);
    // Le résultat est répété au-dessus des boutons, pour rester visible pendant la saisie.
    resume.innerHTML = resumeApercuMois(form.cle.value, form.paye.value, form.loisirs.value, form.payeDate.value);
  };
  form.cle.addEventListener('change', () => {
    if (/^\d{4}-\d{2}$/.test(form.cle.value)) form.payeDate.value = payeDateDefaut(form.cle.value);
    majApercu();
  });
  form.payeDate.addEventListener('change', majApercu);
  form.paye.addEventListener('input', majApercu);
  form.loisirs.addEventListener('input', majApercu);
  // « − » et « + » : ajuster les loisirs de 10 € en regardant le reste prévu bouger.
  form.querySelectorAll('[data-pas]').forEach((b) => b.addEventListener('click', () => {
    form.loisirs.value = C.montantPourSaisie(Math.max(0, (C.parseMontant(form.loisirs.value) || 0) + Number(b.dataset.pas)));
    form.dataset.modifie = '1';
    majApercu();
  }));
  majApercu();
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
      toast('Paramètres du mois enregistrés', { annulable: true });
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
        avantModification = null;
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
    form.querySelector('button.principal').className = 'danger plein';
  };
  lecteur.onerror = () => toast('Lecture du fichier impossible.');
  lecteur.readAsText(fichier);
}

// ---------- Actions ----------

const actions = {
  saisie: (ds) => ouvrirSaisie({ date: ds.date || null }),
  'modifier-mouvement': (ds) => ouvrirMouvement(ds.id, ds.ligne),
  debite: (ds, el) => cocher(el, () => marquerDebite(ds.ligne)),
  annuler: () => annulerModification(),
  'toutes-depenses': () => ouvrirToutesDepenses(),
  'detail-reste': () => ouvrirDetailReste(),
  'voir-mois': (ds) => {
    const enCours = D.moisEnCours(donnees);
    etat.moisVu = enCours && enCours.cle === ds.cle ? null : ds.cle;
    rendre();
  },
  aller: (ds) => {
    const cible = document.getElementById(ds.cible);
    if (!cible) return;
    if (cible.matches('details')) cible.open = true;
    cible.scrollIntoView({ behavior: animationsReduites() ? 'auto' : 'smooth', block: 'start' });
  },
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
  'ajouter-categorie': () => ouvrirCategorie(null),
  'nouveau-projet': () => ouvrirProjetForm(null),
  regles: (ds) => ouvrirRegles({ premierLancement: ds.premier === '1' }),
  'modifier-projet': (ds) => ouvrirProjetForm(ds.id),
  'ouvrir-projet': (ds) => { fermerFeuilles(); location.hash = `#projet-${ds.id}`; },
  'payer-poste': (ds, el) => cocher(el, () => payerPoste(ds.id)),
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
// Semaines dépliées dans Loisirs : gardées ouvertes quand l'écran se met à jour.
document.addEventListener('toggle', (e) => {
  if (e.target.matches?.('details[data-semaine]')) etat.semaines.set(e.target.dataset.semaine, e.target.open);
}, true);
// Toucher un montant déjà rempli le sélectionne : la saisie le remplace, sans avoir à l'effacer.
document.addEventListener('focusin', (e) => {
  const el = e.target;
  if (el.matches('input[inputmode]') && el.value && !el.readOnly) setTimeout(() => { if (document.activeElement === el) el.setSelectionRange(0, el.value.length); }, 0);
});
// Retoucher l'onglet déjà ouvert remonte en haut de l'écran.
document.querySelector('.onglets').addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (a && a.getAttribute('href') === (location.hash || '#accueil')) {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: animationsReduites() ? 'auto' : 'smooth' });
  }
});
document.addEventListener('touchstart', () => {}, { passive: true }); // active l'effet « appuyé » sur iPhone

// Les feuilles suivent la zone visible : leur bouton reste au-dessus du clavier.
if (window.visualViewport) {
  const vv = window.visualViewport;
  const suivre = () => {
    if (Math.abs(vv.scale - 1) > 0.05) return; // zoom à deux doigts : on ne touche à rien
    const r = document.documentElement;
    r.style.setProperty('--vue-haut', `${vv.offsetTop}px`);
    r.style.setProperty('--vue-hauteur', `${vv.height}px`);
    r.classList.toggle('clavier', window.innerHeight - vv.height > 120);
  };
  vv.addEventListener('resize', suivre);
  vv.addEventListener('scroll', suivre);
}

let ecranPrecedent = ecranCourant();
let defilement = 0;
window.addEventListener('scroll', () => { defilement = window.scrollY; }, { passive: true });
window.addEventListener('hashchange', () => {
  const avant = ecranPrecedent;
  const apres = ecranCourant();
  etat.defilement[avant] = defilement;
  ecranPrecedent = apres;
  if (apres === 'reglages' && !['modele', 'reglages'].includes(avant)) etat.avantReglages = avant === 'projet' ? 'projets' : avant;
  fermerFeuilles();
  rendre();
  // En revenant d'un détail, on retrouve la liste là où on l'avait laissée.
  const retour = (avant === 'projet' && apres === 'projets') || (avant === 'modele' && apres === 'reglages');
  window.scrollTo(0, retour ? etat.defilement[apres] || 0 : 0);
  if (!animationsReduites()) $('#vue').animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' });
  if (avant === 'modele' && apres !== 'modele') proposerSauvegardeModele();
});

/** En quittant le Modèle après l'avoir changé : proposer une fois d'exporter une sauvegarde. */
function proposerSauvegardeModele() {
  if (!modeleASauvegarder() || etat.modelePropose === donnees.modeleModifieLe) return;
  etat.modelePropose = donnees.modeleModifieLe;
  feuille('Sauvegardez votre modèle', `
    <div class="alerte-sauvegarde"><span class="carte-modele-icone">${svg('nuage')}</span>
      <p>Votre <strong>modèle des mois</strong> vient de changer. C'est la base de tous vos mois et le plus long à remplir.</p></div>
    <p>Exportez une sauvegarde et rangez-la hors du téléphone : choisissez <strong>Enregistrer dans Fichiers</strong>, puis <strong>iCloud Drive</strong> (ou Google Drive). Vous pourrez tout restaurer en cas de perte, de changement de téléphone ou de problème avec l'appli.</p>`, {
    texteValider: 'Sauvegarder',
    texteAnnuler: 'Plus tard',
    onValider: () => { exporter(); return true; },
  });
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
