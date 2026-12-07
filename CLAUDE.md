# Règles techniques — appli Budget
(Ce fichier est aussi le CLAUDE.md à la racine du dépôt : même contenu.)

## Projet
Appli web personnelle (PWA) de suivi de budget mensuel, installée sur l'écran d'accueil d'un iPhone et hébergée sur GitHub Pages depuis la branche main (racine du dépôt). Un seul utilisateur, francophone, non développeur : il décrit ses besoins en langage courant et teste sur son téléphone.
Le fonctionnement attendu est décrit dans docs/cahier-des-charges.md : lis-le avant toute modification et mets-le à jour dans la même modification quand une règle change.

## Contraintes techniques
- HTML, CSS et JavaScript natifs (modules ES), sans framework ni étape de build : GitHub Pages sert les fichiers tels quels et l'utilisateur ne peut pas entretenir une chaîne de build.
- Aucune dépendance externe, aucun CDN, aucune requête réseau hors des fichiers de l'appli, aucun traceur : l'appli doit marcher hors ligne et les données financières ne quittent jamais le téléphone.
- Le site est servi sous un sous-chemin (https://<compte>.github.io/<dépôt>/) : chemins relatifs partout (manifest, service worker, icônes, scope).
- Données dans le stockage local du navigateur, sous une clé versionnée, avec un numéro de version de schéma et une migration à chaque changement de structure : une mise à jour de l'appli ne doit jamais perdre les données existantes. Demande le stockage persistant (navigator.storage.persist).
- Service worker : met en cache les fichiers pour le hors-ligne ; change la version du cache à chaque livraison ; affiche « Nouvelle version disponible — Recharger » quand une mise à jour est prête.
- Toute la logique de calcul dans un module pur (js/calculs.js, sans accès au DOM ni au stockage), couverte par des tests `node --test` dans tests/. Les écrans affichent ses résultats et ne recalculent rien eux-mêmes.
- Montants stockés en centimes (entiers) pour éviter les erreurs d'arrondi ; affichage au format français (1 234,56 €). Dates en heure locale (Europe/Paris).

## Dépôt public
Le dépôt est public (condition de GitHub Pages gratuit). N'y mets jamais de données personnelles réelles : ni montants, ni salaires, ni noms de créanciers, ni fichiers de sauvegarde. Exemples et tests avec des valeurs fictives.

## Interface
- Mobile d'abord (iPhone, mode écran d'accueil) : zones tactiles d'au moins 44 px, respect des zones de sécurité (encoche, barre d'accueil), clavier numérique pour les montants (inputmode="decimal"), thème clair par défaut avec choix Clair / Sombre / Auto dans Réglages.
- Tout en français, avec le vocabulaire du cahier des charges.
- L'information clé est visible à l'ouverture sans défiler : solde attendu, loisirs restants du mois et de la semaine.
- Toute suppression demande confirmation ; tout mouvement est modifiable et supprimable.

## Façon de travailler
- Explique en français simple ce que tu as changé et ce que l'utilisateur doit tester, sans jargon.
- Avant de livrer : tests au vert (`node --test`), aucune erreur dans la console, et si un navigateur est disponible, parcours de l'appli en affichage mobile (390 × 844).
- Une demande = une branche de travail. La publication (fusion dans main, qui met l'appli à jour sur le téléphone) se fait seulement après l'accord explicite de l'utilisateur, car main est la version qu'il utilise au quotidien.
- Chaque publication incrémente le numéro de version de l'appli (affiché dans Réglages) et ajoute une entrée datée dans docs/journal.md : ce qui change, en une à trois lignes.
- Ne modifie pas une règle de calcul du cahier des charges sans le dire explicitement à l'utilisateur. Les améliorations non demandées se proposent en fin de réponse au lieu d'être codées.
- Si une demande est ambiguë sur une règle de calcul, pose la question. Pour le reste (visuel, libellés), décide et indique ton choix.
