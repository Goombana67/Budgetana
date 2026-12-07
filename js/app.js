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
const etat = { moisVu: null };
const ECRANS = ['accueil', 'frais', 'loisirs', 'modele', 'historique', 'reglages'];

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
  fn(donnees);
  sauver();
  rendre();
}
function ecranCourant() {
  const h = location.hash.replace('#', '');
  return ECRANS.includes(h) ? h : 'accueil';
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
function feuille(titre, html, { onValider = null, texteValider = 'Enregistrer', extra = '' } = {}) {
  const fond = document.createElement('div');
  fond.className = 'fond-feuille';
  fond.innerHTML = `<form class="feuille" novalidate>
      <h2>${esc(titre)}</h2>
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
  document.querySelectorAll('.onglets a').forEach((a) => a.classList.toggle('actif', a.dataset.onglet === ecran));
  rendreBandeaux();
  const vue = $('#vue');
  vue.innerHTML = ({
    accueil: vueAccueil, frais: vueFrais, loisirs: vueLoisirs,
    modele: vueModele, historique: vueHistorique, reglages: vueReglages,
  })[ecran]();
  $('#bouton-plus').hidden = !D.moisEnCours(donnees);
}

let majDisponible = null;
function rendreBandeaux() {
  const b = [];
  if (majDisponible) {
    b.push(`<div class="bandeau info"><span>Nouvelle version disponible</span><button class="petit-bouton principal" data-action="recharger">Recharger</button></div>`);
  }
  const dernier = D.moisEnCours(donnees);
  const rappel = C.rappelSauvegarde({
    derniereSauvegarde: donnees.derniereSauvegarde,
    dernierMoisCreeLe: dernier ? dernier.creeLe : null,
    aDesDonnees: donnees.mois.length > 0 || donnees.modele.lignes.length > 0,
  }, new Date().toISOString());
  if (rappel) {
    b.push(`<div class="bandeau"><span>${donnees.derniereSauvegarde ? 'Pensez à refaire une sauvegarde.' : 'Aucune sauvegarde pour l\'instant.'}</span><button class="petit-bouton" data-action="exporter">Sauvegarder</button></div>`);
  }
  $('#bandeaux').innerHTML = b.join('');
}

function enteteMois(mois, titreEcran) {
  const p = D.periodeDe(donnees, mois);
  const enCours = D.moisEnCours(donnees);
  const consulte = enCours && mois.cle !== enCours.cle;
  return `<div class="entete"><h1>${esc(titreEcran)} · ${esc(C.libelleMois(mois.cle))}</h1></div>
    <p class="doux petit">Période du ${C.formatDateLongue(p.debut)} au ${C.formatDateLongue(C.ajouterJours(p.fin, -1))}
    ${mois.clos ? ' · <span class="badge gris">clôturé</span>' : ''}</p>
    ${consulte ? `<div class="bandeau info"><span>Vous consultez un mois passé (corrections possibles).</span><button class="petit-bouton" data-action="mois-courant">Mois en cours</button></div>` : ''}`;
}

function ligneMouvement(m, { avecDestination = true } = {}) {
  return `<li data-action="modifier-mouvement" data-id="${esc(m.id)}" data-ligne="${esc(m.ligneId || '')}">
    <div class="texte"><div>${avecDestination ? esc(m.destination) : esc(m.note || 'Dépense')}</div>
      <div class="doux petit">${C.formatDateLongue(m.date)}${avecDestination && m.note ? ' · ' + esc(m.note) : ''}</div></div>
    <span class="montant">${fm(m.montant)}</span></li>`;
}

// ---------- Accueil ----------

function vueAccueil() {
  const mois = D.moisEnCours(donnees);
  if (!mois) {
    const cle = D.cleProposee(donnees);
    const nbLignes = donnees.modele.lignes.length;
    return `<div class="entete"><h1>Budget</h1></div>
      <div class="carte"><h3>Bienvenue</h3>
        <ol class="etapes">
          <li>Préparez votre <strong>modèle</strong> : les dépenses qui reviennent chaque mois (${nbLignes} ligne${nbLignes > 1 ? 's' : ''} pour l'instant).</li>
          <li>Créez votre premier <strong>mois</strong> avec votre paye et votre budget loisirs.</li>
        </ol>
        <div class="boutons"><a class="bouton" href="#modele">Préparer le modèle</a>
        <button class="principal" data-action="nouveau-mois">Créer ${esc(C.libelleMois(cle))}</button></div>
        <p class="aide">Vous avez déjà une sauvegarde ? <a href="#reglages">Restaurez-la dans Réglages</a>.</p>
      </div>`;
  }
  const auj = aujourdhui();
  const t = C.montantsMois(mois);
  const p = D.periodeDe(donnees, mois);
  const l = C.etatLoisirs(mois, D.payeDateSuivant(donnees, mois.cle), auj);
  const sem = l.indexCourant !== null ? l.semaines[l.indexCourant] : null;
  const verif = C.aVerifier(mois, auj);
  const derniers = C.derniersMouvements(mois, 10);
  const termine = auj >= p.fin;

  return `<div class="entete"><h1>${esc(C.libelleMois(mois.cle))}</h1>
      <span class="doux">du ${C.formatDateCourte(p.debut)} au ${C.formatDateCourte(C.ajouterJours(p.fin, -1))}</span></div>
    ${termine ? `<div class="bandeau info"><span>La période est terminée.</span><button class="petit-bouton principal" data-action="nouveau-mois">Créer ${esc(C.libelleMois(D.cleProposee(donnees)))}</button></div>` : ''}
    <div class="carte accent">
      <div class="etiquette">Solde attendu sur le compte</div>
      <div class="solde montant" data-test="solde">${fm(t.soldeAttendu)}</div>
    </div>
    <div class="grille">
      <a class="carte" href="#loisirs" style="color:inherit;text-decoration:none">
        <div class="etiquette">${sem ? `Semaine ${sem.numero}/${l.semaines.length}` : 'Semaine'}</div>
        <div class="chiffre montant${sem ? cls(sem.restant) : ''}" data-test="semaine">${sem ? fm(sem.restant) : '—'}</div>
        <div class="doux petit">${sem ? `restant sur ${fm(sem.budget)}` : 'période terminée'}</div>
      </a>
      <a class="carte" href="#loisirs" style="color:inherit;text-decoration:none">
        <div class="etiquette">Loisirs du mois</div>
        <div class="chiffre montant${cls(t.loisirsRestants)}" data-test="loisirs-mois">${fm(t.loisirsRestants)}</div>
        <div class="doux petit">restant sur ${fm(t.loisirsBudget)}</div>
      </a>
    </div>
    <div class="carte rangee" style="margin-top:10px"><span class="etiquette">Reste prévu (mis de côté)</span>
      <strong class="montant${cls(t.restePrevu)}" data-test="reste-prevu">${fm(t.restePrevu)}</strong></div>
    ${verif.length ? `<div class="carte alerte"><h3>À vérifier</h3>
      <ul class="liste">${verif.map((v) => `<li><div class="texte"><div>${esc(v.ligne.libelle)}</div>
        <div class="petit">prévu le ${C.formatDateCourte(v.date)} · ${fm(v.ligne.prevu)}</div></div>
        <button class="petit-bouton" data-action="debite" data-ligne="${esc(v.ligne.id)}">Débité</button></li>`).join('')}</ul></div>` : ''}
    <h2>Derniers mouvements</h2>
    <div class="carte">${derniers.length
    ? `<ul class="liste">${derniers.map((m) => ligneMouvement(m)).join('')}</ul>`
    : '<p class="doux vide">Aucun mouvement. Touchez « + » pour saisir une dépense.</p>'}</div>`;
}

// ---------- Frais du mois ----------

function vueFrais() {
  const mois = moisAffiche();
  if (!mois) return pasDeMois('Frais');
  const t = C.montantsMois(mois);
  const groupes = C.regrouperParCategorie(mois);
  return `${enteteMois(mois, 'Frais')}
    <div class="carte">
      <div class="rangee"><span class="etiquette">Paye</span><strong class="montant">${fm(t.paye)}</strong></div>
      <div class="rangee"><span class="etiquette">Frais prévus</span><strong class="montant">${fm(t.fraisPrevus)}</strong></div>
      <div class="rangee"><span class="etiquette">Budget loisirs</span><strong class="montant">${fm(t.loisirsBudget)}</strong></div>
      <div class="rangee"><span class="etiquette">Reste prévu</span><strong class="montant${cls(t.restePrevu)}">${fm(t.restePrevu)}</strong></div>
      <div class="boutons"><button data-action="parametres-mois">Paye, loisirs, dates</button></div>
    </div>
    ${groupes.map((g) => `<div class="groupe-titre"><h2>${esc(g.categorie ? g.categorie.nom : 'Sans catégorie')}</h2>
        <span class="doux petit montant">${fm(g.prevu)} · reste <span class="${cls(g.restant)}">${fm(g.restant)}</span></span></div>
      ${g.lignes.map((l) => carteLigne(mois, l)).join('')}`).join('')}
    ${groupes.length ? '' : '<div class="carte vide doux">Aucune ligne ce mois-ci.</div>'}
    <div class="boutons"><button data-action="ajouter-ligne-mois">+ Ajouter une ligne (ce mois seulement)</button></div>`;
}

function carteLigne(mois, l) {
  const dep = C.depenseLigne(l);
  const rest = C.restantLigne(l);
  const debit = C.estTypeDebit(l);
  const pct = l.prevu > 0 ? Math.min(100, Math.round((dep / l.prevu) * 100)) : (dep > 0 ? 100 : 0);
  const infos = [];
  if (l.echeance) infos.push(`<span class="badge">échéance ${l.echeance.numero}/${l.echeance.total}</span>`);
  if (l.type === 'enveloppe') infos.push('<span class="badge gris">enveloppe</span>');
  if (l.jour) infos.push(`<span class="doux petit">le ${l.jour}</span>`);
  if (!l.modeleId) infos.push('<span class="badge gris">ce mois</span>');
  const mvts = [...l.mouvements].sort((a, b) => (a.date < b.date ? 1 : -1));
  let bas = '';
  if (debit) {
    bas = C.estDebitee(l)
      ? `<ul class="liste">${mvts.map((m) => `<li data-action="modifier-mouvement" data-id="${esc(m.id)}" data-ligne="${esc(l.id)}">
          <span class="debite">✓ Débité le ${C.formatDateCourte(m.date)}</span><span class="montant">${fm(m.montant)}</span></li>`).join('')}</ul>`
      : `<div class="actions"><button class="principal petit-bouton" data-action="debite" data-ligne="${esc(l.id)}">Débité</button>
          <button class="petit-bouton" data-action="ajouter-mouvement" data-ligne="${esc(l.id)}">Autre montant</button></div>`;
  } else {
    bas = `<div class="jauge${rest < 0 ? ' depasse' : ''}"><span style="width:${pct}%"></span></div>
      ${mvts.length ? `<ul class="liste">${mvts.map((m) => `<li data-action="modifier-mouvement" data-id="${esc(m.id)}" data-ligne="${esc(l.id)}">
        <div class="texte"><div>${esc(m.note || 'Mouvement')}</div><div class="doux petit">${C.formatDateLongue(m.date)}</div></div>
        <span class="montant">${fm(m.montant)}</span></li>`).join('')}</ul>` : ''}
      <div class="actions"><button class="petit-bouton" data-action="ajouter-mouvement" data-ligne="${esc(l.id)}">+ Mouvement</button></div>`;
  }
  return `<div class="carte ligne-frais" data-test-ligne="${esc(l.libelle)}">
    <div class="haut"><div><div class="titre">${esc(l.libelle)}</div><div>${infos.join(' ')}</div></div>
      <button class="discret petit-bouton" data-action="modifier-ligne-mois" data-ligne="${esc(l.id)}">Modifier</button></div>
    <div class="trio"><div>Prévu<strong>${fm(l.prevu)}</strong></div><div>${l.type === 'enveloppe' ? 'Dépensé' : 'Débité'}<strong>${fm(dep)}</strong></div>
      <div>Restant<strong class="${cls(rest)}">${fm(rest)}</strong></div></div>
    ${l.sousPostes && l.sousPostes.length ? `<details><summary>Détail (${l.sousPostes.length} sous-postes)</summary>
      <ul class="liste">${l.sousPostes.map((s) => `<li><span>${esc(s.libelle)}</span><span class="montant">${fm(s.montant)}</span></li>`).join('')}</ul></details>` : ''}
    ${bas}
  </div>`;
}

function pasDeMois(titre) {
  return `<div class="entete"><h1>${esc(titre)}</h1></div>
    <div class="carte vide"><p class="doux">Aucun mois pour l'instant.</p>
    <button class="principal" data-action="nouveau-mois">Créer ${esc(C.libelleMois(D.cleProposee(donnees)))}</button></div>`;
}

// ---------- Loisirs ----------

function vueLoisirs() {
  const mois = moisAffiche();
  if (!mois) return pasDeMois('Loisirs');
  const auj = aujourdhui();
  const t = C.montantsMois(mois);
  const l = C.etatLoisirs(mois, D.payeDateSuivant(donnees, mois.cle), auj);
  const enCours = D.moisEnCours(donnees);
  const estCourant = enCours && enCours.cle === mois.cle;
  return `${enteteMois(mois, 'Loisirs')}
    <div class="carte">
      <div class="rangee"><span class="etiquette">Budget du mois</span><strong class="montant">${fm(t.loisirsBudget)}</strong></div>
      <div class="rangee"><span class="etiquette">Dépensé</span><strong class="montant">${fm(t.loisirsDepenses)}</strong></div>
      <div class="rangee"><span class="etiquette">Restant</span><strong class="montant${cls(t.loisirsRestants)}">${fm(t.loisirsRestants)}</strong></div>
      ${l.depassementMois > 0 ? `<div class="rangee"><span class="etiquette negatif">Dépassement du mois</span><strong class="montant negatif">${fm(l.depassementMois)}</strong></div>` : ''}
      <p class="aide">${l.semaines.length} semaines${mois.nbSemaines ? ' (nombre choisi à la main)' : ''} · base ${fm(l.semaines[0].base)} par semaine. Un dépassement est retiré du budget de la semaine suivante ; ce qui n'est pas dépensé reste dans le mois.</p>
    </div>
    ${l.semaines.map((s, i) => `<div class="carte semaine${estCourant && i === l.indexCourant ? ' courante' : ''}" data-test-semaine="${s.numero}">
      <div class="rangee"><h3>Semaine ${s.numero}${estCourant && i === l.indexCourant ? ' <span class="badge">en cours</span>' : ''}</h3>
        <span class="doux petit">${C.formatDateLongue(s.debut).slice(0, -5)} → ${C.formatDateLongue(s.fin).slice(0, -5)}</span></div>
      <div class="trio"><div>Budget<strong class="${cls(s.budget)}">${fm(s.budget)}</strong></div><div>Dépensé<strong>${fm(s.depense)}</strong></div>
        <div>Restant<strong class="${cls(s.restant)}">${fm(s.restant)}</strong></div></div>
      ${s.mouvements.length ? `<ul class="liste">${s.mouvements.map((m) => ligneMouvement({ ...m, ligneId: '' }, { avecDestination: false })).join('')}</ul>` : ''}
      <div class="actions" style="margin-top:8px"><button class="petit-bouton" data-action="saisie" data-date="${auj >= s.debut && auj <= s.fin ? auj : s.debut}">+ Dépense</button></div>
    </div>`).join('')}`;
}

// ---------- Modèle ----------

function vueModele() {
  const m = donnees.modele;
  const lignes = [...m.lignes].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
  const permanentes = lignes.filter((l) => l.type !== 'echelonne');
  const echelonnes = lignes.filter((l) => l.type === 'echelonne');
  const reference = (D.moisEnCours(donnees) || { cle: D.cleProposee(donnees) }).cle;
  const total = C.somme(permanentes, (l) => l.prevu);
  const ligneModele = (l, liste, i) => {
    let info = `${C.TYPES[l.type]}${l.jour ? ` · le ${l.jour}` : ''}${l.categorieId ? ` · ${esc(categorieNom(m.categories, l.categorieId))}` : ''}`;
    if (l.type === 'echelonne') {
      const et = C.etatEchelonne(l, reference);
      const k = C.ecartMois(l.moisDepart, reference) + 1;
      info = `${l.nbEcheances} échéances dès ${esc(C.libelleMois(l.moisDepart))} · ${et === 'en-cours' ? `échéance ${k}/${l.nbEcheances}` : et === 'a-venir' ? 'à venir' : 'terminé'}`;
    }
    return `<li><div class="texte" data-action="modifier-ligne-modele" data-ligne="${esc(l.id)}">
        <div>${esc(l.libelle)}</div><div class="doux petit">${info}</div></div>
      <span class="montant">${fm(l.prevu)}</span>
      <span class="ordre"><button class="carre discret" aria-label="Monter" data-action="deplacer-ligne" data-ligne="${esc(l.id)}" data-sens="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="carre discret" aria-label="Descendre" data-action="deplacer-ligne" data-ligne="${esc(l.id)}" data-sens="1" ${i === liste.length - 1 ? 'disabled' : ''}>↓</button></span></li>`;
  };
  return `<div class="entete"><h1>Modèle</h1><span class="doux montant">${fm(total)} / mois</span></div>
    <p class="doux petit">Sert à créer chaque nouveau mois. Le modifier ne change pas les mois déjà créés.</p>
    <details class="carte" ${m.lignes.length ? '' : 'open'}><summary>Comment remplir le modèle ?</summary>
      <p><strong>Une ligne = un mouvement sur votre relevé bancaire.</strong></p>
      <ul class="etapes">
        <li><strong>Débit unique</strong> : part en une fois, un jour précis (loyer, abonnement).</li>
        <li><strong>Enveloppe</strong> : se dépense en plusieurs fois (courses, coiffeur).</li>
        <li><strong>Sous-postes</strong> : le détail d'<em>un seul</em> débit qui paie plusieurs choses (virement compte joint = courses + électricité + assurance).</li>
        <li><strong>Catégorie</strong> : un simple rangement avec sous-total. Deux prélèvements Free à des jours différents = deux lignes, rangées dans la catégorie « Free ».</li>
      </ul></details>
    <h2>Lignes permanentes</h2>
    <div class="carte">${permanentes.length ? `<ul class="liste">${permanentes.map((l, i) => ligneModele(l, permanentes, i)).join('')}</ul>` : '<p class="doux">Aucune ligne.</p>'}
      <div class="boutons"><button data-action="ajouter-ligne-modele">+ Ligne</button></div></div>
    <h2>Paiements échelonnés</h2>
    <div class="carte">${echelonnes.length ? `<ul class="liste">${echelonnes.map((l, i) => ligneModele(l, echelonnes, i)).join('')}</ul>` : '<p class="doux">Aucun paiement échelonné.</p>'}
      <div class="boutons"><button data-action="ajouter-ligne-modele" data-type="echelonne">+ Paiement échelonné</button></div></div>
    <h2>Catégories</h2>
    <p class="doux petit">Rangement des lignes pour l'affichage, avec sous-total. Vous pouvez aussi en créer une directement depuis une ligne.</p>
    <div class="carte">${m.categories.length ? `<ul class="liste">${m.categories.map((c, i) => `<li>
        <div class="texte" data-action="renommer-categorie" data-id="${esc(c.id)}"><div>${esc(c.nom)}</div>
          <div class="doux petit">${m.lignes.filter((l) => l.categorieId === c.id).length} ligne(s)</div></div>
        <span class="ordre"><button class="carre discret" aria-label="Monter" data-action="deplacer-categorie" data-id="${esc(c.id)}" data-sens="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="carre discret" aria-label="Descendre" data-action="deplacer-categorie" data-id="${esc(c.id)}" data-sens="1" ${i === m.categories.length - 1 ? 'disabled' : ''}>↓</button></span></li>`).join('')}</ul>` : '<p class="doux">Aucune catégorie.</p>'}
      <div class="boutons"><button data-action="ajouter-categorie">+ Catégorie</button></div></div>`;
}

// ---------- Historique ----------

function vueHistorique() {
  const liste = [...donnees.mois].reverse();
  return `<div class="entete"><h1>Mois</h1></div>
    <div class="boutons" style="margin-top:0;margin-bottom:12px"><button class="principal" data-action="nouveau-mois">Nouveau mois (${esc(C.libelleMois(D.cleProposee(donnees)))})</button></div>
    ${liste.length ? `<div class="carte"><ul class="liste">${liste.map((m) => {
    const b = C.bilanMois(m);
    return `<li data-action="voir-bilan" data-cle="${esc(m.cle)}"><div class="texte"><div><strong>${esc(C.libelleMois(m.cle))}</strong>
      ${m.clos ? '<span class="badge gris">clôturé</span>' : '<span class="badge">en cours</span>'}</div>
      <div class="doux petit">Paye ${fm(b.paye)} · reste réel <span class="${cls(b.resteReel)}">${fm(b.resteReel)}</span></div></div>
      <span class="doux">›</span></li>`;
  }).join('')}</ul></div>` : '<div class="carte vide doux">Aucun mois pour l\'instant.</div>'}`;
}

function htmlBilan(mois) {
  const b = C.bilanMois(mois);
  const r = (lib, v) => `<div class="rangee"><span class="etiquette">${lib}</span><strong class="montant${cls(v)}">${fm(v)}</strong></div>`;
  return `<div class="carte">
      ${r('Paye', b.paye)}
      ${r('Frais prévus', b.fraisPrevus)}
      ${r('Frais réellement débités', b.fraisDebites)}
      ${r('Loisirs prévus', b.loisirsPrevus)}
      ${r('Loisirs dépensés', b.loisirsDepenses)}
      ${r('Reste prévu', b.restePrevu)}
      ${r('Reste réel', b.resteReel)}
    </div>
    ${b.nonDebitees.length ? `<div class="carte alerte"><h3>Lignes non débitées</h3><ul class="liste">${b.nonDebitees.map((l) => `<li><span>${esc(l.libelle)}</span><span class="montant">${fm(l.prevu)}</span></li>`).join('')}</ul></div>`
    : '<p class="doux petit">Toutes les lignes à débit unique ont été débitées.</p>'}`;
}

function ouvrirBilan(cle, titre) {
  const mois = D.trouverMois(donnees, cle);
  if (!mois) return;
  const form = feuille(titre || `Bilan · ${C.libelleMois(cle)}`, htmlBilan(mois), {
    extra: `<div class="boutons"><button type="button" data-ouvrir>Ouvrir ce mois</button>
      <button type="button" class="danger" data-supprimer>Supprimer ce mois</button></div>`,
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
    if (!await confirmer(`Supprimer ${C.libelleMois(cle)} et ses ${n} mouvement(s) ? Cette action est définitive.`)) return;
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

let stockageProtege = null;
function vueReglages() {
  const nbMvts = C.somme(donnees.mois, (m) => C.mouvementsDuMois(m).length);
  return `<div class="entete"><h1>Réglages</h1></div>
    <h2>Sauvegarde</h2>
    <div class="carte">
      <p>Dernière sauvegarde : <strong>${donnees.derniereSauvegarde ? dateHeure(donnees.derniereSauvegarde) : 'jamais'}</strong></p>
      <p class="aide">Vos données restent uniquement sur ce téléphone (${donnees.mois.length} mois, ${nbMvts} mouvements). Exportez une sauvegarde régulièrement et rangez-la dans Fichiers ou iCloud Drive.</p>
      <div class="boutons"><button class="principal" data-action="exporter">Exporter une sauvegarde</button></div>
      <div class="boutons"><button data-action="importer">Restaurer une sauvegarde</button></div>
    </div>
    <h2>Appli</h2>
    <div class="carte">
      <div class="rangee"><span class="etiquette">Version</span><strong>Budget ${esc(VERSION)}</strong></div>
      <div class="rangee"><span class="etiquette">Stockage protégé</span><strong>${stockageProtege === null ? '—' : stockageProtege ? 'oui' : 'non'}</strong></div>
      <div class="boutons"><button data-action="verifier-maj">Rechercher une mise à jour</button></div>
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
  const form = feuille(`Nouvelle dépense · ${C.libelleMois(mois.cle)}`, `
    <label for="s-montant">Montant (€)</label>
    <input id="s-montant" name="montant" class="grand" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${montant !== null ? esc(C.montantPourSaisie(montant)) : ''}">
    <label for="s-dest">Destination</label>
    <select id="s-dest" name="destination">${optionsDestination(mois, ligneId)}</select>
    <div class="deux"><div><label for="s-date">Date</label><input id="s-date" name="date" type="date" value="${esc(date || aujourdhui())}"></div>
    <div><label for="s-note">Note</label><input id="s-note" name="note" autocomplete="off" placeholder="facultatif"></div></div>`, {
    texteValider: 'Ajouter',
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
  const form = feuille(`Mouvement · ${r.dest}`, `
    <label for="m-montant">Montant (€)</label>
    <input id="m-montant" name="montant" class="grand" inputmode="decimal" autocomplete="off" value="${esc(C.montantPourSaisie(r.m.montant))}">
    <div class="deux"><div><label for="m-date">Date</label><input id="m-date" name="date" type="date" value="${esc(r.m.date)}"></div>
    <div><label for="m-note">Note</label><input id="m-note" name="note" autocomplete="off" value="${esc(r.m.note)}"></div></div>`, {
    onValider: (f) => {
      const montantC = C.parseMontant(f.montant.value);
      if (montantC === null) return erreurFeuille(f, 'Montant invalide (ex. 12,50).');
      if (!f.date.value) return erreurFeuille(f, 'Indiquez une date.');
      modifier(() => { Object.assign(r.m, { montant: montantC, date: f.date.value, note: f.note.value.trim() }); });
      toast('Mouvement modifié');
      return true;
    },
    extra: '<div class="boutons"><button type="button" class="danger" data-supprimer>Supprimer ce mouvement</button></div>',
  });
  form.querySelector('[data-supprimer]').addEventListener('click', async () => {
    fermerFeuilles();
    if (!await confirmer(`Supprimer ce mouvement de ${fm(r.m.montant)} ?`)) return;
    modifier(() => { r.liste.splice(r.liste.indexOf(r.m), 1); });
    toast('Mouvement supprimé');
  });
}

function marquerDebite(ligneId) {
  const mois = moisAffiche();
  const l = trouverLigne(mois, ligneId);
  if (!l) return;
  const auj = aujourdhui();
  const prevue = C.dateDebitPrevue(mois.cle, l.jour);
  const date = prevue && prevue <= auj ? prevue : auj;
  modifier(() => { l.mouvements.push(nouveauMouvement(l.prevu, date, '')); });
  toast(`${l.libelle} : débité (${fm(l.prevu)}) — touchez la ligne pour corriger le montant`);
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
    <p class="aide">Simple rangement pour l'affichage, avec un sous-total ; ne change aucun calcul. Ex. une catégorie « Free » qui regroupe Free Internet et Free Téléphone.</p>
    ${contexte === 'modele' && type === 'echelonne' ? `<div class="deux">
      <div><label for="l-nb">Nombre d'échéances</label><input id="l-nb" name="nbEcheances" inputmode="numeric" pattern="[0-9]*" value="${l.nbEcheances || ''}" placeholder="ex. 3"></div>
      <div><label for="l-depart">Premier mois</label><input id="l-depart" name="moisDepart" type="month" value="${esc(l.moisDepart || '')}"></div></div>` : ''}
    <div data-zone-sous-postes ${type === 'debit' ? '' : 'hidden'}>
      <label>Ce débit paie plusieurs choses ? Sous-postes (facultatif)</label>
      <p class="aide">Pour <strong>un seul</strong> mouvement sur votre compte qui regroupe plusieurs dépenses. Ex. le virement vers le compte joint = courses + électricité + assurance. Le montant prévu devient leur somme.<br>Si les montants partent à des jours différents, créez plutôt une ligne par débit (et rangez-les dans une même catégorie).</p>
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
  const form = feuille(existante ? 'Modifier la ligne du modèle' : (typeNouveau === 'echelonne' ? 'Nouveau paiement échelonné' : 'Nouvelle ligne du modèle'),
    formulaireLigne(l, { contexte: 'modele', categories: m.categories }), {
      onValider: (f) => {
        const r = lireFormulaireLigne(f, 'modele');
        if (r.erreur) return erreurFeuille(f, r.erreur);
        modifier((d) => {
          if (r.nouvelleCategorie) r.valeurs.categorieId = ajouterCategorie(d.modele.categories, r.nouvelleCategorie);
          if (existante) Object.assign(existante, r.valeurs);
          else d.modele.lignes.push({ id: D.genId(), ordre: Math.max(-1, ...d.modele.lignes.map((x) => x.ordre ?? 0)) + 1, ...r.valeurs });
        });
        toast(existante ? 'Ligne modifiée' : 'Ligne ajoutée au modèle');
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
  const form = feuille(existante ? `Modifier · ${C.libelleMois(mois.cle)}` : `Ligne pour ${C.libelleMois(mois.cle)} seulement`,
    formulaireLigne(l, { contexte: 'mois', categories: mois.categories }), {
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

function ouvrirNouveauMois() {
  const cleDefaut = D.cleProposee(donnees);
  const v = D.valeursProposees(donnees);
  const apercu = (cle) => {
    if (!/^\d{4}-\d{2}$/.test(cle)) return '';
    const lignes = C.lignesPourMois(donnees.modele, cle, () => '');
    const ech = lignes.filter((l) => l.echeance).length;
    const p = C.periodeMois(cle);
    return `${lignes.length} ligne(s) du modèle seront copiées${ech ? `, dont ${ech} échéance(s)` : ''}.
      Période du ${C.formatDateCourte(p.debut)} au ${C.formatDateCourte(C.ajouterJours(p.fin, -1))} · ${C.decouperSemaines(p.debut, p.fin).semaines.length} semaines.`;
  };
  const enCours = D.moisEnCours(donnees);
  const form = feuille('Nouveau mois', `
    <label for="n-cle">Mois</label><input id="n-cle" name="cle" type="month" value="${esc(cleDefaut)}">
    <label for="n-paye">Paye (€)</label><input id="n-paye" name="paye" inputmode="decimal" autocomplete="off" value="${v.paye ? esc(C.montantPourSaisie(v.paye)) : ''}" placeholder="0,00">
    <label for="n-loisirs">Budget loisirs (€)</label><input id="n-loisirs" name="loisirs" inputmode="decimal" autocomplete="off" value="${v.loisirsBudget ? esc(C.montantPourSaisie(v.loisirsBudget)) : ''}" placeholder="0,00">
    <p class="aide" data-apercu>${apercu(cleDefaut)}</p>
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
      const r = D.creerMois(donnees, { cle, paye, loisirsBudget: loisirs });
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
  form.cle.addEventListener('change', () => { form.querySelector('[data-apercu]').textContent = apercu(form.cle.value).replace(/\s+/g, ' '); });
}

function ouvrirParametresMois() {
  const mois = moisAffiche();
  const p = D.periodeDe(donnees, mois);
  const l = C.etatLoisirs(mois, D.payeDateSuivant(donnees, mois.cle), aujourdhui());
  const form = feuille(`Paramètres · ${C.libelleMois(mois.cle)}`, `
    <div class="deux"><div><label for="p-paye">Paye (€)</label><input id="p-paye" name="paye" inputmode="decimal" value="${esc(C.montantPourSaisie(mois.paye))}"></div>
    <div><label for="p-loisirs">Budget loisirs (€)</label><input id="p-loisirs" name="loisirs" inputmode="decimal" value="${esc(C.montantPourSaisie(mois.loisirsBudget))}"></div></div>
    <label for="p-date">Jour de paye</label><input id="p-date" name="payeDate" type="date" value="${esc(p.debut)}">
    <p class="aide">Par défaut : ${C.formatDateLongue(C.jourDePayeParDefaut(mois.cle))}. À changer pour un jour férié, par exemple.</p>
    <label for="p-sem">Nombre de semaines</label><input id="p-sem" name="nbSemaines" inputmode="numeric" pattern="[0-9]*" value="${mois.nbSemaines || ''}" placeholder="automatique : ${l.nbAuto}">
    <p class="aide">Laisser vide pour le calcul automatique (nombre de samedis : ${l.nbAuto}). Maximum possible : ${l.nbMax}.</p>`, {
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
        mois.payeDate = date && date !== C.jourDePayeParDefaut(mois.cle) ? date : null;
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
$('#fichier-import').addEventListener('change', (e) => {
  const fichier = e.target.files && e.target.files[0];
  if (fichier) importerFichier(fichier);
});
window.addEventListener('hashchange', () => { fermerFeuilles(); rendre(); window.scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') rendre(); });

// ---------- Démarrage ----------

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
