# Cahier des charges — Budget
Version 1.9.1 — 07/12/2026

## 1. Objectif
Remplacer un tableau Google Sheets de suivi mensuel. À l'ouverture, l'utilisateur voit en un coup d'œil ce qui doit apparaître sur son compte bancaire et ce qui lui reste en loisirs (sur le mois et sur la semaine), pour comparer avec son appli bancaire. Quand les chiffres ne concordent pas, il consulte ses derniers mouvements et les prélèvements attendus pour trouver l'écart.
Son salaire varie fortement d'un mois à l'autre : chaque mois repart d'un modèle, avec sa propre paye et son propre budget loisirs.

## 2. Vocabulaire
- Modèle : la liste des lignes de dépenses permanentes, qui sert à créer chaque mois.
- Mois : une période de paye, créée à partir du modèle.
- Ligne : un poste de dépense prévu dans le mois, avec un montant prévu.
- Mouvement : une dépense réelle saisie (montant, date, note facultative), rattachée à une ligne ou aux loisirs.
- Catégorie : regroupement de lignes pour l'affichage, avec sous-total (ex. Logement, Abonnements).
- Loisirs : budget « fourre-tout » du mois (bar, restaurant, jeux, vêtements…), suivi par semaine.
- Projet : un budget à part pour une dépense exceptionnelle (cadeaux de Noël, fête, vacances…), fait de postes (section 10).

## 3. Types de lignes
Toute ligne a un montant prévu et une liste de mouvements. Restant d'une ligne = prévu − somme de ses mouvements. Il peut être négatif en cas de dépassement, et doit l'être, car l'argent est réellement sorti du compte.
- Débit unique : prélèvement ou virement en une seule fois (abonnement, loyer, prêt). Jour de débit prévu facultatif (1 à 31). Un bouton « Débité » crée en un geste un mouvement égal au prévu, dont le montant reste modifiable si le débit réel diffère.
  Un débit unique peut être composé de sous-postes (libellé + montant) dont la somme donne le prévu. Exemple : « Virement compte joint » = électricité + assurance + courses, versés en un seul virement.
- Enveloppe : budget consommé en plusieurs fois. Exemple : coiffeur, 80 € prévus, consommés par mouvements de 20 €. Affiche dépensé / prévu et le restant.
- Paiement échelonné : débit unique avec un nombre d'échéances et un mois de départ. Il est inclus automatiquement dans les seuls mois concernés, affiché « échéance 2/4 », puis disparaît.
Chaque ligne a : libellé, type, montant prévu, catégorie (facultative), jour de débit (facultatif), ordre d'affichage. L'utilisateur choisit le type de chaque ligne ; l'appli n'en impose aucun.

## 4. Mois
- « Nouveau mois » crée le mois à partir du modèle. L'utilisateur saisit la paye et le budget loisirs, préremplis avec les valeurs du mois précédent.
- Avant la création, un aperçu se met à jour pendant la saisie : frais prévus du modèle pour ce mois (dont les paiements échelonnés, avec leur échéance), budget loisirs et son montant par semaine, reste prévu, et une barre qui montre la part de la paye prise par les frais, les loisirs et le reste.
- Les lignes sont copiées dans le mois : modifier le modèle ensuite ne change pas les mois existants.
- Dans un mois, on peut ajouter une ligne pour ce mois seulement, modifier ou retirer une ligne. Quand on modifie une ligne issue du modèle, proposer « Appliquer aussi au modèle ».
- Quand on ajoute une ligne au modèle alors qu'un mois est en cours, proposer « Ajouter aussi à [mois en cours] » (coché par défaut).
- Créer un nouveau mois clôture le précédent et affiche son bilan (section 7). Un mois clôturé reste consultable et corrigible.

## 5. Calculs
Cœur de l'appli : chaque règle de cette section est couverte par des tests.

### Montants du mois
- Frais prévus = somme des prévus des lignes du mois.
- Reste prévu = paye − frais prévus − budget loisirs. L'utilisateur le met de côté en début de mois : il n'entre pas dans le solde attendu.
- Loisirs restants du mois = budget loisirs − somme des mouvements loisirs.
- Solde attendu sur le compte = somme des restants de toutes les lignes + loisirs restants du mois. C'est le montant qui doit apparaître sur le compte bancaire à l'instant présent.
- Projets : par défaut, ils n'entrent dans aucun de ces calculs. Seuls les projets que l'utilisateur a explicitement intégrés à ce mois comptent (section 10) : en mode « enveloppe », la part du mois s'ajoute aux frais prévus et son restant (part − achats rattachés au mois) au solde attendu ; en mode « mis de côté », la part est seulement retirée du reste prévu.

### Période de paye et semaines
- Jour de paye : le 1er du mois ; si le 1er tombe un samedi ou un dimanche, le vendredi qui précède. Modifiable à la main pour un mois donné (jour férié, par exemple).
- Période du mois M : du jour de paye de M (inclus) au jour de paye de M+1 (exclu).
- Nombre de semaines = nombre de samedis dans la période. Modifiable à la main.
- Découpage : la semaine 1 commence le jour de paye ; chaque semaine se termine le dimanche qui suit son samedi ; les jours restants après le dernier dimanche rejoignent la dernière semaine. Un mouvement loisirs est rattaché à la semaine de sa date.
- Exemples de contrôle :
  - Octobre 2026 : paye le jeudi 01/10, période jusqu'au vendredi 30/10 exclu → 4 semaines.
  - Novembre 2026 : le 1er novembre est un dimanche, donc paye le vendredi 30/10, période jusqu'au mardi 01/12 exclu → 5 semaines (samedis 31/10, 07/11, 14/11, 21/11, 28/11).
  - Décembre 2026 : du 01/12 au 01/01/2027 exclu → 4 semaines.
  - Janvier 2027 : du 01/01 au 01/02 exclu → 5 semaines.

### Budget loisirs par semaine
- Budget de base par semaine = budget loisirs ÷ nombre de semaines.
- Ce qui n'est pas dépensé une semaine n'est pas reporté : il reste dans les loisirs du mois et grossit le reste de fin de mois.
- Un dépassement est reporté : budget de la semaine n = base − dépassement de la semaine n−1, avec dépassement = max(0, dépenses de la semaine − budget de cette semaine). Le report est cumulatif, et un budget de semaine peut devenir négatif.
- Exemple : 600 € sur 4 semaines → base 150 €. S1 dépense 180 → budget S2 = 120. S2 dépense 100 → budget S3 = 150 (les 20 € non dépensés ne sont pas reportés). S3 dépense 200 → budget S4 = 100.
- Variante : S2 dépense 300 sur un budget de 120 → budget S3 = −30 ; S3 dépense 0 → budget S4 = 120.
- Un dépassement de la dernière semaine s'affiche comme dépassement du mois.

## 6. Écrans
- Accueil : en grand, le solde attendu (« Votre compte devrait afficher »), avec sa composition (frais restants + loisirs restants) ; les loisirs restants de la semaine en cours et du mois (avec le budget, le numéro de la semaine et sa date de fin), réunis dans un bloc « Loisirs » teinté avec son icône, qui ouvre l'écran Loisirs ; le reste prévu, en vert précédé de « + » ; une alerte « À vérifier » pour chaque débit unique dont le jour prévu est passé sans être marqué débité ; les 10 dernières dépenses, montants en rouge précédés de « − » ; un bouton « + » pour la saisie rapide, présent sur l'Accueil seulement (les autres écrans ont leurs propres boutons d'ajout).
- Saisie rapide (« + ») : montant (clavier numérique) → destination (Loisirs par défaut, ou une ligne du mois) → date (aujourd'hui par défaut) → note facultative. Objectif : une dépense loisirs saisie en 3 gestes.
- Frais du mois : un récapitulatif en trois couleurs : à débiter en orange, enveloppes en vert (rouge quand il n'y reste plus rien), déjà débité en rouge précédé de « − ». En dessous, dans le même ordre : les débits uniques pas encore débités, triés par jour, avec un bouton rond « Débité » ; les enveloppes (dépensé / prévu, restant, ajout de dépense) ; tout en bas, les débits déjà passés (pastille grise avec le jour, montant en rouge précédé de « − »). Toucher une ligne ouvre son détail : prévu / débité / restant, sous-postes, dépenses, modification. Sous-totaux par catégorie dépliables, puis paye, frais prévus, budget loisirs et reste prévu.
- Loisirs : en haut, ce qui reste sur le mois avec une jauge ; puis chaque semaine avec ses dates, son budget, son dépensé, son restant et ses dépenses. La semaine en cours est entièrement encadrée, les semaines à venir sont atténuées, et un dépassement reporté est expliqué (« base − dépassement de la semaine précédente »).
- Modèle (dans Réglages, « Modèle des mois ») : les lignes rangées en trois listes, Débits, Enveloppes et Paiements en plusieurs fois, chacune du plus gros au plus petit montant, avec son total ; ajouter, modifier et supprimer les lignes ; ajouter, modifier, supprimer et réordonner (bouton « Réordonner ») les catégories.
- Historique (onglet « Mois ») : la liste des mois avec leur reste réel (vert avec « + », rouge s'il est négatif) ; toucher un mois ouvre son bilan.
- Réglages : en tête, une carte « Modèle des mois » bien visible (total des débits, des enveloppes et par mois, nombre de lignes) qui ouvre le Modèle ; puis sauvegarde, restauration, date de la dernière sauvegarde ; affichage (thème Clair par défaut, Sombre, ou Auto qui suit l'iPhone ; ce choix reste propre au téléphone et n'est pas dans la sauvegarde) ; numéro de version de l'appli.
- Projets (onglet de la barre du bas, à la place de Modèle) : la liste des projets avec budget, dépensé, restant et mode ; le détail d'un projet (section 10).

## 7. Bilan de mois
Affiché à la clôture et consultable dans l'historique : paye ; frais prévus et réellement débités (avec les projets intégrés en enveloppe) ; loisirs prévus et dépensés ; montant mis de côté pour les projets s'il y en a ; reste prévu ; reste réel = paye − total des mouvements du mois. Les lignes restées non débitées sont signalées.

## 8. Sauvegarde
Les données restent uniquement sur le téléphone.
- Export de toutes les données dans un fichier JSON daté, via la feuille de partage d'iOS quand elle est disponible, sinon par téléchargement.
- Import avec aperçu (nombre de mois, date de l'export) et confirmation, car il remplace les données actuelles.
- Rappel dans l'écran Réglages uniquement si aucune sauvegarde n'a été faite depuis 30 jours ou depuis la création du dernier mois.
- Modèle : chaque modification du modèle est datée. Tant qu'aucune sauvegarde n'a été exportée depuis :
  - un bandeau « Modèle modifié » avec un bouton « Sauvegarder » s'affiche en haut du Modèle, et la carte du Modèle dans Réglages porte la mention « modifié, à sauvegarder » ;
  - en quittant le Modèle, une fenêtre propose une fois d'exporter la sauvegarde et de la ranger hors du téléphone (Fichiers → iCloud Drive ou Google Drive), avec « Plus tard » ; elle ne revient qu'après une nouvelle modification.

## 9. Hors périmètre de la v1
Graphiques et statistiques, synchronisation entre appareils, connexion bancaire, plusieurs utilisateurs.

## 10. Projets (budgets à part)
But : prévoir une dépense exceptionnelle sans alourdir le suivi mensuel. Par défaut, un projet est totalement à part : il ne touche à aucun calcul des mois.
- Un projet a un nom et des postes (libellé + montant prévu). Exemple « Cadeaux de Noël » : Mathieu 50 €, Florian 50 €, Manon 50 €, Noélie 50 €.
- Budget total = somme des prévus des postes. Dépensé = somme des montants payés. Restant = total − dépensé.
- Toucher le rond d'un poste le marque payé : montant = prévu, date = aujourd'hui, tous deux modifiables en touchant la ligne. Toucher à nouveau le rond annule le paiement.
- À la création ou à la modification, l'utilisateur choisit le mode :
  - « Non, à part » (par défaut) : aucun effet sur les mois ;
  - « En enveloppe » sur un ou plusieurs mois : une ligne « Projets intégrés » apparaît dans Frais ; la part compte dans les frais prévus et le reste prévu, et les achats rattachés au mois dans le solde attendu ;
  - « Mis de côté » sur un ou plusieurs mois : la part est seulement retirée du reste prévu ; le solde attendu ne change pas.
- Rattachement d'un achat : au mois choisi dont la période contient sa date ; sinon au mois choisi suivant ; sinon au dernier mois choisi.
- Part d'un mois = (budget total − ce qu'ont pris les mois choisis d'avant) ÷ nombre de mois choisis restants, jamais négative ; le dernier mois prend le reste exact. Un mois d'avant « prend » ce qui y a été dépensé s'il est terminé (le non-dépensé passe aux mois suivants), sinon sa part ou plus s'il l'a dépassée.
  - Exemple : 200 € sur Décembre et Janvier → 100 € chacun. Décembre terminé avec 60 € dépensés → Janvier 140 €. Décembre avec 130 € dépensés → Janvier 70 €.
- Les achats d'un projet en enveloppe apparaissent dans les dernières dépenses de l'Accueil, et l'aperçu d'un nouveau mois montre les projets qui y sont intégrés.

