# Journal des versions

## v3.0 — 22/12/2026
- Visuel refait sur tous les écrans, en clair et en sombre : une couleur par domaine, icônes automatiques, grands montants plus lisibles, cinq onglets et Réglages en haut à droite.
- Ergonomie : saisie par boutons avec le restant affiché en direct, « Annuler » après chaque action, toutes les dépenses par jour avec recherche, destination d'une dépense modifiable, semaines passées repliées, flèches entre les mois, budget par jour.
- Aucune règle de calcul changée, structure des données inchangée (schéma 3).

## v2.0 — 07/12/2026
- Règles du mois réglables : jour de paye (1er du mois, fin du mois précédent, jour précis), non-dépensé (reste dans le mois, semaine suivante, réparti) et dépassement (semaine suivante, réparti). Proposées au premier lancement, modifiables dans Réglages ; les données existantes gardent les règles d'origine.
- Nouveau mois : date de paye proposée et modifiable. Données au schéma 3 (migration automatique).

## v1.9.1 — 07/12/2026
- Accueil : les deux cases semaine et mois sont réunies dans un bloc « Loisirs » avec icône et lien vers le détail.

## v1.9 — 07/12/2026
- Thème clair par défaut, même si l'iPhone est en mode sombre ; choix Clair / Sombre / Auto dans Réglages → Affichage.

## v1.8 — 07/12/2026
- Rappel de sauvegarde du Modèle : bandeau dans le Modèle, mention sur sa carte dans Réglages, et fenêtre « Sauvegardez votre modèle » en quittant le Modèle après une modification.

## v1.7.1 — 07/12/2026
- Réglages : carte « Modèle des mois » mise en avant, avec ses totaux (plus de texte souligné).

## v1.7 — 07/12/2026
- Nouvel onglet Projets : budgets à part (cadeaux, fête, vacances…) faits de postes à cocher ; à part par défaut, intégrables au choix en enveloppe ou mis de côté sur un ou plusieurs mois.
- Le Modèle passe dans Réglages. Données au schéma 2 (ajout des projets, migration automatique).

## v1.6 — 07/12/2026
- Frais : « Déjà débité » plus lisible (pastille grise, montant rouge) et montants du récapitulatif jamais coupés.
- Modèle : Débits, Enveloppes et Paiements en plusieurs fois, chacun trié du plus gros au plus petit montant, avec total.
- Fenêtres : titres courts avec sous-titre, aides du formulaire de ligne raccourcies.

## v1.5 — 07/12/2026
- Frais en couleurs : à débiter en orange, enveloppes en vert (rouge à 0), déjà débité en rouge avec « − ». « Frais restants » sur l'Accueil.
- Modèle, Mois, bilan et Réglages redessinés en listes ; mode « Réordonner » dans le Modèle.

## v1.4 — 07/12/2026
- Accueil plus lisible : « Votre compte devrait afficher » avec frais pas encore payés et loisirs restants, tuiles semaine et mois, reste prévu en vert (+), dépenses en rouge (−).
- Loisirs : résumé du mois, semaine en cours entièrement encadrée, semaines à venir atténuées, report de dépassement expliqué.

## v1.3.1 — 07/12/2026
- Le bouton « + » de saisie rapide n'apparaît plus que sur l'Accueil.

## v1.3 — 07/12/2026
- Nouveau mois : aperçu en direct des frais prévus (dont paiements en plusieurs fois), des loisirs par semaine et du reste prévu, avec une barre de répartition de la paye.

## v1.2 — 07/12/2026
- Nouveau visuel (bleu marine et cobalt, listes façon iOS) ; Frais réorganisé : à débiter en haut par jour, enveloppes, puis déjà débité en bas ; détail d'une ligne au toucher.
- Accueil : composition du solde attendu (frais restants + loisirs). Rappel de sauvegarde seulement dans Réglages.
- Modèle : « Ajouter aussi au mois en cours » pour une nouvelle ligne.

## v1.1 — 07/12/2026
- Explications dans le formulaire de ligne et dans le Modèle : différence entre débit unique, enveloppe, sous-postes et catégorie.
- Création d'une catégorie directement depuis le formulaire d'une ligne (« + Nouvelle catégorie… »).

## v1.0 — 07/12/2026
- Première version : accueil (solde attendu, loisirs du mois et de la semaine, reste prévu, « À vérifier », derniers mouvements), saisie rapide, frais du mois, loisirs par semaine avec report des dépassements, modèle, historique avec bilan, réglages.
- Installation sur l'écran d'accueil, fonctionnement hors ligne, sauvegarde et restauration en fichier JSON.
- Choix d'interprétation : nombre de semaines saisi à la main borné aux découpages possibles (les semaines restent coupées au dimanche) ; « Débité » date le mouvement du jour de débit prévu s'il est passé ; une dépense datée hors période va dans la première ou la dernière semaine.
