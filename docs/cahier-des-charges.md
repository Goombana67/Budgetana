# Cahier des charges — Budget
Version 3.0 — 22/12/2026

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
- « Nouveau mois » crée le mois à partir du modèle. L'utilisateur saisit la paye et le budget loisirs, préremplis avec les valeurs du mois précédent, et la date où la paye est arrivée (proposée selon la règle 1, section 5). Le mois copie les règles du mois en vigueur.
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

### Règles du mois (réglables)
Trois règles, choisies au premier lancement (écran de bienvenue ou Modèle vide) et modifiables ensuite dans Réglages → Règles du mois. Chaque mois garde les règles qu'il avait à sa création ; changer les règles vaut pour les prochains mois, et pour le mois en cours seulement si l'utilisateur coche « Appliquer aussi à [mois en cours] ». Les mois clôturés ne changent jamais. Les données créées avant ces réglages gardent les règles d'origine (marquées « par défaut » ci-dessous).
1. Quand commence le mois (jour de paye) :
   - le 1er du mois (par défaut) ;
   - à la fin du mois précédent : le dernier jour du mois précédent ;
   - un jour précis N du mois précédent (ex. le 25 : janvier commence le 25 décembre).
   Dans tous les cas, si le jour tombe un samedi ou un dimanche : le vendredi qui précède. En créant un mois, la date de paye est proposée selon la règle et peut être corrigée (paye sans date fixe) ; elle reste modifiable ensuite dans « Paye, loisirs et dates ».
2. Une semaine où l'on dépense moins que son budget (non-dépensé) :
   - le reste reste dans le mois (par défaut) : les semaines suivantes ne changent pas ;
   - le reste passe à la semaine suivante ;
   - le reste se répartit à parts égales sur les semaines restantes.
3. Une semaine où l'on dépasse son budget (dépassement) :
   - retiré de la semaine suivante (par défaut) ;
   - réparti à parts égales sur les semaines restantes.

### Période de paye et semaines
- Jour de paye : selon la règle 1 ; modifiable à la main pour un mois donné (jour férié, paye sans date fixe).
- Période du mois M : du jour de paye de M (inclus) au jour de paye de M+1 (exclu). Tant que M+1 n'est pas créé, sa paye est calculée avec la règle de M : changer la règle pour les prochains mois ne raccourcit pas le mois en cours ; la nouvelle date s'applique quand on crée M+1.
- Nombre de semaines = nombre de samedis dans la période. Modifiable à la main.
- Découpage : la semaine 1 commence le jour de paye ; chaque semaine se termine le dimanche qui suit son samedi ; les jours restants après le dernier dimanche rejoignent la dernière semaine. Un mouvement loisirs est rattaché à la semaine de sa date.
- Exemples de contrôle (règle par défaut) :
  - Octobre 2026 : paye le jeudi 01/10, période jusqu'au vendredi 30/10 exclu → 4 semaines.
  - Novembre 2026 : le 1er novembre est un dimanche, donc paye le vendredi 30/10, période jusqu'au mardi 01/12 exclu → 5 semaines (samedis 31/10, 07/11, 14/11, 21/11, 28/11).
  - Décembre 2026 : du 01/12 au 01/01/2027 exclu → 4 semaines.
  - Janvier 2027 : du 01/01 au 01/02 exclu → 5 semaines.
- Exemples avec les autres règles : « le 25 du mois précédent » → décembre 2026 du mercredi 25/11 au vendredi 25/12 exclu ; « fin du mois précédent » → février 2027 commence le vendredi 29/01 (le 31/01 est un dimanche).
- Date prévue d'un débit (jour J) : le J du mois ; si le mois commence dans le mois précédent (règles 1b et 1c), le J qui tombe dans la période (ex. période du 25/11 au 24/12 : le 28 → 28/11).

### Budget loisirs par semaine
- Budget de base par semaine = budget loisirs ÷ nombre de semaines (les centimes restants vont aux premières semaines).
- Écart d'une semaine = son budget − ses dépenses. Un écart positif suit la règle 2, un écart négatif (dépassement = −écart) suit la règle 3. Le budget d'une semaine = sa base + les reports reçus ; il peut devenir négatif, et une semaine à budget négatif reporte à son tour ce qui reste dû.
- La dernière semaine ne reporte rien : son dépassement s'affiche comme dépassement du mois.
- Exemple avec les règles par défaut : 600 € sur 4 semaines → base 150 €. S1 dépense 180 → budget S2 = 120. S2 dépense 100 → budget S3 = 150 (les 20 € non dépensés restent dans le mois). S3 dépense 200 → budget S4 = 100.
- Variante : S2 dépense 300 sur un budget de 120 → budget S3 = −30 ; S3 dépense 0 → budget S4 = 120.
- Avec « le reste passe à la semaine suivante » : 400 € sur 4 semaines, S1 dépense 80 → S2 = 120.
- Avec « réparti sur les semaines restantes » : S1 dépense 70 sur 100 → +10 € pour S2, S3 et S4 ; S1 dépense 130 sur 100 → −10 € pour S2, S3 et S4.
- L'écran Loisirs rappelle les règles du mois et explique chaque report (« 100 € − 6,67 € dépassés avant », « 100 € + 20 € non dépensés avant »).

## 6. Écrans
### Règles communes
- Barre du bas à cinq onglets : Accueil, Frais, Loisirs, Projets, Mois. Réglages s'ouvre par l'engrenage en haut à droite de ces écrans.
- Une couleur par domaine, la même partout : orange = à débiter, vert = enveloppes et ce qui reste, bleu = loisirs et boutons, violet = projets, rouge avec « − » = dépensé ou dépassé.
- Chaque dépense porte une icône choisie d'après sa note ou son libellé (courses, restaurant, essence…), sinon celle de sa destination.
- Après une saisie, une modification, un « Débité » ou une suppression, un message propose « Annuler » pendant 6 secondes : les données redeviennent exactement celles d'avant. Les suppressions demandent toujours une confirmation.
- Les fenêtres se ferment par la croix, en les glissant vers le bas ou en touchant à côté, sauf si une saisie serait perdue. Leur bouton de validation reste visible au-dessus du clavier.
### Écrans
- Accueil : en grand, le solde attendu (« Votre compte devrait afficher »), avec une barre et les montants qui le composent (frais restants + loisirs restants) ; un bloc « Loisirs » (restant de la semaine en cours et du mois avec leur budget, numéro de la semaine, somme possible par jour jusqu'à la fin de la semaine = restant ÷ jours restants, arrondie à l'euro du dessous) ; une alerte « À vérifier » pour chaque débit unique dont le jour prévu est passé sans être marqué débité ; le reste prévu, en vert précédé de « + », qui ouvre son explication (paye − frais − loisirs) ; les 5 dernières dépenses, montants en rouge précédés de « − », et « Tout voir » ; un bouton « + Dépense » pour la saisie rapide, présent sur l'Accueil seulement (les autres écrans ont leurs propres boutons d'ajout).
- Toutes les dépenses (« Tout voir ») : les dépenses du mois regroupées par jour avec le total du jour, et une recherche par nom ou par montant, pour comparer avec le relevé de la banque.
- Saisie rapide : montant (clavier numérique) → destination (Loisirs par défaut, enveloppes en un toucher, débits dans une liste) → date (Aujourd'hui par défaut, Hier, ou une autre date) → note facultative. Pendant la saisie, l'appli montre ce qu'il restera après cette dépense. Objectif : une dépense loisirs saisie en 3 gestes. Une dépense déjà saisie peut changer de montant, de date, de note et de destination.
- Frais du mois : un récapitulatif en trois couleurs (à débiter, enveloppes, déjà débité), chaque case menant à sa liste. En dessous, dans le même ordre : les débits uniques pas encore débités, triés par jour, avec l'échéance en clair (« dans 6 jours ») et un bouton rond « Débité » ; les enveloppes (dépensé / prévu, restant, ajout de dépense), en rouge quand il n'y reste plus rien ; tout en bas, les débits déjà passés (pastille grise avec le jour, montant en rouge précédé de « − »). Toucher une ligne ouvre son détail : prévu / débité / restant, sous-postes, dépenses, modification. Sous-totaux par catégorie dépliables, puis la répartition de la paye.
- Loisirs : en haut, ce qui reste sur le mois et une frise des semaines ; puis la semaine en cours, encadrée, avec ses dates, son budget, son dépensé, son restant et ses dépenses ; les semaines à venir et passées sont repliées et s'ouvrent au toucher. Un report est expliqué (« base − dépassement de la semaine précédente »). Le dépassement non reporté de la dernière semaine est affiché en haut.
- Frais et Loisirs : des flèches permettent de passer d'un mois à l'autre ; un mois clôturé est signalé.
- Modèle (dans Réglages, « Modèle des mois ») : les lignes rangées en trois listes, Débits, Enveloppes et En plusieurs fois, chacune du plus gros au plus petit montant, avec son total ; ajouter, modifier et supprimer les lignes ; ajouter, modifier, supprimer et réordonner (bouton « Réordonner ») les catégories.
- Historique (onglet « Mois ») : la liste des mois avec leur reste réel (vert avec « + », rouge s'il est négatif) ; toucher un mois ouvre son bilan. Le bouton de création du mois suivant n'est mis en avant que dans les 5 derniers jours de la période, car il clôture le mois en cours.
- Nouveau mois : l'aperçu (section 4), des boutons − et + pour ajuster les loisirs de 10 €, et le reste prévu rappelé au-dessus des boutons.
- Réglages : en tête, une carte « Modèle des mois » bien visible (total des débits, des enveloppes et par mois, nombre de lignes) qui ouvre le Modèle ; puis « Règles du mois » ; sauvegarde, restauration, date de la dernière sauvegarde ; affichage (thème Clair par défaut, Sombre, ou Auto qui suit l'iPhone ; ce choix reste propre au téléphone et n'est pas dans la sauvegarde) ; numéro de version de l'appli.
- Projets : la liste des projets avec budget, dépensé, restant et mode ; le détail d'un projet (section 10).
- Premier lancement : trois étapes (règles, modèle, premier mois), la prochaine étant mise en avant. Dans Safari, l'appli conseille de l'installer sur l'écran d'accueil avant de la remplir.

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

