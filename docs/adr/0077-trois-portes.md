# 0077. La refonte « trois portes » : Apprendre, S'entraîner, Jouer

- Statut : accepté
- Date : 2026-11-26
- Révise : ADR 0052 (la navigation Accueil, Cours, Tour, Révisions et Jouer), ADR 0058 (Rico : son dessin et ses
  poses)
- Prolonge : ADR 0037 (le Tour), ADR 0038 (l'entraînement libre), ADR 0048 et 0063 (la session de révision), ADR 0059
  (le Tour ouvre la révision), ADR 0021 à 0024 (le mode live), ADR 0049 (les règles du design system)
- Origine : une demande du propriétaire, le 2026-11-26, après la préparation du déploiement ; les maquettes sont dans
  `docs/maquettes/trois-portes/`

## Contexte

L'application a cinq onglets (Accueil, Cours, Tour, Révisions, Jouer) et une douzaine de modes : le Tour, le cours, la
révision espacée, l'entraînement libre, l'examen blanc, le carnet d'erreurs, le défi du jour, les groupes, le live, le
classé. Chacun est né d'une étape de la feuille de route, et chacun fonctionne. Personne ne les a encore utilisés.

Le propriétaire veut que le produit se raconte en trois phrases :

- **apprendre** un sujet pas à pas, sur un chemin de leçons courtes ;
- **s'entraîner** en boucle, tous sujets mélangés, comme en entretien ;
- **jouer** à plusieurs : les mêmes questions, un chrono, des points pour la justesse et la vitesse, un classement à
  partager.

Les trois quarts existent déjà : le chemin est le parcours « apprendre » sur les notions du Tour, l'entraînement en
boucle est l'entraînement libre étendu à plusieurs sujets, le jeu est le mode live sorti des groupes. La refonte est
d'abord une façon de présenter l'existant, puis quatre ajouts : la révision intensive, les parties à code, les amis,
et une offre payante.

Le propriétaire a aussi tranché l'ordre : la refonte passe avant la mise en service (étape 7.7 du déploiement).

## Options envisagées

**Quand** :

- **A. Après la bêta**, une fois que la page « Bêta » (ADR 0076) a dit quels modes servent. C'est ce que Claude a
  recommandé : on refond en sachant.
- **B. Avant la mise en service.** Les premiers testeurs découvrent le produit dans sa forme voulue, et leurs retours
  portent sur elle. Le risque : plusieurs semaines de travail sur une intuition, et un déploiement repoussé d'autant.

**Les vies** (une erreur en coûte une, et l'on attend ou l'on paie quand il n'y en a plus) :

- **A. Des vies**, comme levier de l'offre payante.
- **B. Pas de vies.** Le public a une date d'entretien : bloqué une semaine avant, il part. La révision espacée a
  besoin des erreurs, et des vies poussent à éviter les questions difficiles.

**La correction des réponses rédigées** :

- **A. Par une IA** : un coût à chaque réponse, des corrections parfois fausses, et les réponses envoyées à un
  prestataire.
- **B. « Formuler d'abord »** : la question s'affiche sans ses choix ; on écrit ou l'on dit sa réponse, qui ne quitte
  pas le téléphone ; puis les choix apparaissent et le serveur corrige, comme partout (ADR 0051).

**L'offre payante** :

- **A. Le paiement tout de suite** : il demande un statut, des conditions de vente, la TVA et un prestataire.
- **B. Le droit « Plus » et des codes d'accès d'abord**, le paiement après la bêta.

## Décision

**B partout** : la refonte avant la mise en service, sans vies, sans IA, et le droit « Plus » ouvert par des codes
avant tout paiement.

### Ce que deviennent les écrans

| Porte | Ce qu'on y trouve | D'où ça vient |
|---|---|---|
| Accueil | la leçon à continuer, les révisions du jour, les deux autres portes | l'accueil (ADR 0058) |
| Apprendre | le chemin d'un sujet, ses leçons, le cours, les exercices, les révisions du jour | le Tour, le cours, le parcours, la session de révision |
| S'entraîner | la révision intensive, l'examen blanc, le carnet d'erreurs | l'entraînement libre, l'examen blanc, le carnet (ADR 0038, 0044, 0057) |
| Jouer | les parties à code, le défi du jour, le classé, les groupes | le live, le défi du jour, le classé, les groupes |

Le profil s'ouvre depuis l'avatar. Aucune fonctionnalité n'est retirée : celles qui n'ont pas de maquette gardent
leur écran, rangé sous sa porte et passé au nouveau style.

### Les règles

- **Une unité est un chapitre du référentiel, une leçon est une notion.** Le chemin range les leçons dans l'ordre du
  référentiel, comme le sommaire du Tour.
- **Une leçon** montre les pages de la notion dans le Tour (le texte, le programme à exécuter, le « À toi »), puis ses
  questions de validation. La valider, c'est valider la notion dans le Tour : rien ne change dans la règle de l'ADR
  0059. Une notion sans page a pour leçon son cours et ses questions.
- **La répétition espacée ne change pas.** Les « révisions du jour » sont la session de révision (ADR 0048, 0063) :
  les cartes dues d'abord, un quota de nouvelles cartes par sujet, une carte par notion et par jour (ADR 0031). Ni la
  leçon, ni la révision intensive, ni une partie n'écrivent dans FSRS.
- **La révision intensive** est un entraînement libre (ADR 0038) sur plusieurs sujets, sans fin, corrigé par le
  serveur, avec un bilan par notion. Elle fera l'objet de son ADR.
- **Une partie à code** se joue hors d'un groupe, sur un ou plusieurs sujets, et se rejoint par un code à six chiffres.
  Elle reprend le déroulé, le chrono et les points du live (ADR 0022, 0023). Jouer **sans compte** contredit la section
  4.5 de `CLAUDE.md` : c'est une étape à part, avec son ADR.
- **Les amis** sont des données personnelles : le module répond de ses données par `PersonalData` (ADR 0056), le
  profil reste privé par défaut, et la politique de confidentialité est mise à jour dans la même PR (ADR 0074).
- **La ligue de la semaine** classe sur la régularité (les jours où l'objectif est tenu), jamais sur le volume
  (section 6.3).
- **« Plus »** est un droit attaché au compte, avec une date de fin. Pendant la bêta, seuls des codes d'accès l'ouvrent ;
  un admin en crée des lots. Il lève la limite quotidienne de la révision intensive. Ce qu'il débloque d'autre, et son
  prix, se décident avec le paiement : l'examen blanc et le compte à rebours restent gratuits d'ici là.

### Les maquettes font référence

`docs/maquettes/trois-portes/` contient les 35 planches et leur feuille de style (`kit.css`). Chaque étape reprend de
ses planches la structure, les textes, les tailles, les espacements et les couleurs. Trois réserves :

- **là où une maquette contredit une règle, la règle gagne**, comme dans l'ADR 0058 : les tokens du design system, les
  contrastes calculés, `button()`, les états par `LoadingState`, `ErrorState` et `EmptyState`, le garde-fou
  `motion-safe:` ;
- **les couleurs qu'une maquette ajoute** (le bleu de « S'entraîner », les quatre tuiles d'une question en direct)
  entrent dans les tokens, en clair et en sombre, avec leur contraste vérifié par le test existant ;
- **les données des maquettes sont des exemples** : les noms, les scores, les 20 questions gratuites par jour.

Les maquettes n'ont pas été contrôlées sur un rendu : un écart entre une planche et ce qu'elle voulait montrer se
corrige dans le code, et la planche est mise à jour.

### Rico

Rico gagne du volume (une ombre, un ventre plus sombre, un reflet), des bras, des pieds, des joues, et seize poses. Il
reste dessiné avec les tokens, sans dégradé, dans `Rico.tsx`. C'est toujours un dessin de principe : un illustrateur
fera mieux les mains.

## Conséquences

- **Le déploiement attend.** La refonte compte treize étapes, une quinzaine de PR. `main` reste déployable à chaque
  merge : la mise en service peut être avancée à tout moment si le propriétaire change d'avis.
- **La navigation de l'ADR 0052 est remplacée**, et avec elle les parcours de bout en bout qui la suivent.
- **Trois modules arrivent** : les parties à code (dans `live`, ou à côté, à décider dans son ADR), les amis, et le
  droit « Plus » avec ses codes. Chacun a son ADR et ses migrations.
- **La politique de confidentialité change** deux fois : pour les amis, et pour les codes.
- **Le budget de 200 Ko** de JavaScript à l'ouverture (étape 8.3) tient toujours : les seize poses de Rico, toutes
  chargées à l'ouverture, pèsent 2,2 Ko (152,2 Ko mesurés à l'étape 1).
- **Rien n'est mesuré** : on ne sait pas si trois portes valent mieux que cinq onglets. La page « Bêta » le dira, sur la
  nouvelle forme.
- **Ce qui reste hors de la refonte** : le paiement, la correction par IA, les vies.

## Note du 2026-12-02 : une quatorzième étape, le classé à points de ligue

Le propriétaire veut un classé qui se lise comme celui des jeux compétitifs : des points de ligue visibles, des
promotions, une échelle des meilleurs. Le classé existe (ADR 0046) : sa cote cachée, ses rangs, son placement et ses
saisons restent. L'étape 14 ajoute les points de ligue, la protection après une promotion et l'échelle d'un sujet ; son
ADR révisera l'ADR 0046. Quatre planches la décrivent (`Classe`, `DuelResultat`, `Promotion`, `Echelle`), ce qui en
fait 39. Claude a recommandé d'attendre la bêta, un classement n'ayant de sens qu'avec des joueurs ; le propriétaire
l'inscrit dans la refonte. L'échelle ne nomme que les profils publics : le profil reste privé par défaut (ADR 0043).

## Note du 2026-12-03 : le premier contact (étape 11)

La page publique, le premier login et le test de niveau prennent le style des planches `Landing`, `Onboarding` et
`TestNiveau`, sans changement du backend ni des règles (ADR 0052, 0064, 0066, 0068).

- **La page publique** : un bloc d'accroche à la couleur de la marque, avec Rico devant son disque jaune, la première
  question de l'essai dans une carte claire, les trois portes et « Créer mon compte gratuit ». Sur un téléphone,
  l'en-tête se pose sur le bloc (mode `hero` de la mise en page) : il garde sa place, rien ne bouge quand la page
  arrive. Sous le bloc, ce que la planche, d'un seul écran, ne montre pas : les chiffres du catalogue, les trois portes
  en détail, « Comment ça marche » et les sujets.
- **Elle n'annonce que ce qui existe** : « sans compte » ne se dit que de l'essai ; s'entraîner et jouer demandent un
  compte, et la page ne promet pas le contraire. Ni prix, ni amis.
- **Le premier login**, une étape par écran, avec une progression en segments et un retour : le but, puis le sujet,
  puis la date de l'entretien (qui prépare un entretien) ou le choix entre le Tour et le test de niveau (qui apprend un
  langage) ; qui débute n'a que deux écrans. Rien n'est enregistré avant le dernier écran, par les mêmes appels
  qu'avant, vers les mêmes destinations. Sans la navigation sur un téléphone.
- **Le test de niveau**, sans la navigation sur un téléphone, avec une croix : une question à la fois ; le serveur
  corrigeant un domaine entier, le verdict arrive après la dernière question du domaine, dans le panneau d'une leçon,
  avec la correction de chaque question. « Je ne sais pas encore » envoie une réponse vide, que le serveur compte
  fausse.
- **Écarts avec les planches** : la navigation reste sur la page publique, qui est aussi l'accueil d'un visiteur ; les
  choix de l'essai en liste et un bouton « Vérifier », comme en révision ; Rico ne bouge pas (ADR 0058) ; pas de
  retour au premier écran du premier login, où il n'y a rien avant ; pas d'écran « temps par jour », la durée se
  choisissant sur l'écran de la première session (ADR 0048) ; les domaines du test en pastilles numérotées qui passent
  à la ligne, un sujet en comptant une douzaine, et seul le domaine en cours est nommé.

## Note du 2026-12-01 : le chemin (étape 3)

Le chemin est livré sur la porte « Apprendre » (`frontend/src/learn/`), sans changement du backend : il lit le sommaire
du Tour et sa progression.

- **Les unités sont les chapitres du Tour**, donc les notions qui ont des pages. La règle ci-dessus range aussi sur le
  chemin les notions sans page, dont la leçon est le cours et ses questions : elles y entreront avec l'étape 4, qui
  construit cette leçon. D'ici là, le cours du sujet les montre, à un lien du chemin.
- **Une leçon à venir porte un cadenas, mais elle s'ouvre.** Le Tour se lit librement, sans compte (ADR 0037, 0065), et
  qui connaît déjà une notion n'a pas à en être empêché. Le chemin met en avant la leçon suivante, il ne verrouille pas.
- **Seule l'unité en cours montre ses leçons** ; les autres se déplient. Le Tour de Java a plus de cent leçons : tout
  déplier ferait des milliers de pixels sur un téléphone (audit, élément 5).
- **Qui a un chemin ouvre « Apprendre » dessus** : celui du sujet de l'adresse (`?subject=`), sinon de sa dernière
  session, sinon du premier sujet suivi qui a un Tour. Les sujets restent à `/learn?view=catalog`, et sont toujours ce
  que voit un visiteur : la page reste publique et dans le plan du site (ADR 0065).
- **Écarts avec les planches** : l'anneau de la leçon en cours ne pulse pas et Rico ne bouge pas (ADR 0058) ; pas de
  durée de leçon, que rien ne mesure ; pas de « Sauter » sur une unité, le test de niveau (ADR 0068) ne sautant pas une
  unité précise : un lien y mène sous le chemin ; un exercice n'est jamais montré comme fait, la progression du Tour ne
  le disant pas.

## Note du 2026-12-01 : les révisions du jour (étape 3)

`/review` s'ouvre sur les révisions du jour pour qui suit au moins un sujet : le nombre de cartes à revoir, tous sujets
confondus, puis chaque sujet suivi avec ses cartes dues et ses nouvelles cartes.

- **Une session porte toujours sur un sujet** (ADR 0048), là où la planche n'a qu'un bouton pour tous. « Commencer »
  lance la session du sujet qui a le plus de cartes à revoir, sinon le plus de nouvelles cartes, pour la durée de la
  dernière session ; il nomme ce sujet quand on en suit plusieurs. Un sujet de la liste ouvre le choix de sa durée.
- **Tous les sujets restent à `/review?view=catalog`** : on peut réviser un sujet qu'on ne suit pas encore, ce qui le
  fait suivre. C'est aussi ce que voit qui n'en suit aucun.
- **Écarts avec la planche** : pas de durée estimée (« environ 5 min »), que rien ne mesure ; pas de flèche de retour,
  la navigation restant affichée ; le logo du sujet à la place de son monogramme. Le graphe des « jours qui viennent »
  n'est pas fait : aucune route ne donne les cartes prévues par jour, il viendra avec elle.

## Note du 2026-12-01 : les questions d'une leçon (étape 4)

Sur la dernière page d'une notion du Tour, « Passer aux questions » ouvre les questions de la leçon
(`/subjects/<sujet>/tour/<notion>?step=questions`), sans la navigation, comme une session de révision.

- **Une question à la fois, puis son verdict** dans le panneau de la révision (ADR 0058) : juste ou faux, avec
  l'explication, et « Continuer ». Le serveur corrige chaque réponse par la route de l'entraînement libre (ADR 0038),
  qui n'enregistre rien.
- **La validation ne change pas** (ADR 0037, 0059) : à la dernière question, toutes les réponses partent ensemble vers
  la route qui valide la notion, et il les faut toutes justes. Aucune route ni règle nouvelle côté serveur.
- **La fin de leçon** : validée, « Leçon terminée ! », les réponses justes, la série, et « Continuer » vers le chemin ;
  sinon, « Presque ! », et les questions se refont depuis la première. Une leçon déjà validée garde ses questions à
  refaire.
- **Écarts avec les planches** : ni XP ni quête sur l'écran de fin, une leçon n'en rapportant pas par elle-même ; pas de
  « Partager ma série » ; les choix en liste plutôt qu'en grille de deux colonnes, comme en révision, pour des réponses
  longues ; pas d'indice au-dessus de la question.
- **Reste pour l'étape 4** : les pages de la leçon dans le nouveau style (la croix, la progression en segments,
  « Continuer »), les deux colonnes sur ordinateur, et la leçon d'une notion sans page.

## Note du 2026-12-01 : les pages d'une leçon (étape 4)

Les pages d'une notion du Tour prennent le style des planches `LeconCode` et `LeconBureau`, sans changer d'adresse ni
de route.

- **L'en-tête de la leçon**, le même sur ses pages et sur ses questions : la croix qui la quitte, et une progression en
  segments, verte pour ce qui est fait, à la couleur de la marque là où l'on en est. Elle compte les pages de la leçon,
  plus celles de tout le Tour. La croix ramène au chemin ; un visiteur, qui n'en a pas, retourne au sommaire du Tour.
- **Sans la navigation sur téléphone**, comme une session de révision ; sur ordinateur, le menu latéral reste.
- **Le programme** est un panneau sombre : le nom du fichier, « Réinitialiser » et « Exécuter » en jaune dans sa barre.
  **L'« À toi »** est un panneau jaune pâle, **« Teste-toi »** un panneau violet pâle, avec Rico.
- **Le bas de la page** : « Précédent », puis « Continuer » dans la leçon. À la dernière page, les questions sont
  l'action principale ; « Leçon suivante » reste là pour qui veut seulement lire, un visiteur d'abord.
- **Deux colonnes sur ordinateur** : le cours à gauche, le code à droite, un peu plus large, qui reste en vue.
- **Écarts avec les planches** : la sortie du programme est sous le panneau, pas dedans, et sans sa durée, que le
  serveur ne donne pas ; pas de série dans l'en-tête, le bandeau de la page la montre déjà ; « Précédent » aussi sur
  téléphone, où la planche n'a que la croix ; pas d'encart « À retenir », le texte d'une page étant un seul bloc de
  Markdown.
- **Abandonné** : la leçon d'une notion sans page. Le chemin est fait des notions du Tour, qui ont toutes des pages.

## Note du 2026-12-01 : la révision et l'exercice (étape 5)

La carte de révision et ses verdicts avaient déjà été rapprochés des maquettes (note du 2026-11-24 dans l'ADR 0058) :
cette étape porte sur l'exercice de code, d'après la planche `Exercice`, et sur la leçon d'avant une carte.

- **L'exercice** : le code dans le panneau sombre des leçons, un onglet par fichier ; « Essayer » et « Rendre » côte à
  côte, en bas de l'écran sur un téléphone. « Lancer les tests » devient « Essayer », en révision comme à
  l'entraînement.
- **« Les tests »**, dans un encart : combien passent, puis chaque test avec une icône pleine, verte ou rouge, et ce
  qu'il attendait.
- **Sa correction** : le verdict de Rico, comme pour une question, puis les tests, la solution et l'explication ;
  « Carte suivante » reçoit le focus.
- **La leçon d'avant une carte** : un panneau violet pâle, et « Passer à la carte » en bas de l'écran.
- **Écarts avec la planche** : pas de pastille « + 60 XP », l'XP d'une carte n'étant connue qu'après la réponse ; pas de
  marque « ici » dans le code, les tests ne donnant pas de ligne ; le nom du test tel qu'il est écrit dans le code, pas
  une phrase ; pas de titre d'exercice, une carte n'en ayant pas ; l'en-tête reste celui de la session (la croix et
  l'objectif du jour).

## Note du 2026-12-05 : la finition (étape 12)

Un audit de chaque route, en visiteur et connecté, à 390 px en clair et en sombre, à 1440 px en clair et en sombre, et à
320 px, avec axe-core et la mesure du défilement latéral ; puis les corrections. Ni règle métier, ni route, ni texte
légal, ni dépendance : le front, ses parcours et `docs/accessibilite.md`.

- **Les écrans d'avant la refonte prennent les recettes** (`components/ui/`) sans changer ce qu'ils font : le
  catalogue, un sujet, un thème, la leçon du cours, le cours, le sommaire du Tour, les Tours, les révisions par sujet,
  l'entraînement d'une notion, le carnet d'erreurs, l'examen blanc, le défi du jour, les groupes, un défi de groupe,
  le profil, le profil public, les pages des admins et les pages légales. Un seul en-tête pour tous
  (`PageHeader` : le retour en chevron, un surtitre, le titre) ; les cartes en relief ; les titres de section, les
  champs et les pastilles des maquettes ; les boutons écrits à la main passent par `button()`.
- **L'essai sans compte** (`/try/<sujet>`) est l'écran des questions d'une leçon : sans la navigation sur un téléphone,
  une croix, une progression en segments, une question à la fois, et le verdict dans le panneau du bas. La question
  posée sur la page publique ne mène plus dans l'ancien habillage.
- **Les états** : un écran qui a échoué en entier est celui de la planche `Erreur` (Rico surpris, « Ça n’a pas
  chargé », « Réessayer », le retour à l'accueil), comme le filet d'erreur d'une page ; un écran dont le sujet n'existe
  pas (un sujet, un thème, une notion, un groupe, un défi, une invitation, un lot, un profil, une adresse) a le sien,
  avec Rico, son seul titre et un lien pour repartir (`NotFoundState`), comme « Connexion requise » ; le bandeau hors
  ligne est la bande sombre de la planche `Chargement` ; les silhouettes prennent la forme d'une porte, d'une liste ou
  de l'accueil.
- **Un refus du serveur n'est plus redemandé** (`api/queryClient.ts`) : une page introuvable (404) ou refusée (403)
  attendait sept secondes derrière sa silhouette, le temps de trois essais perdus d'avance. Une panne se réessaie
  toujours.
- **Les sujets d'une partie à code portent leur titre**, lu dans le catalogue : le serveur n'en donne que
  l'identifiant, qui ne s'affiche plus (« java et go »). Un sujet que le catalogue ne montre pas à ce joueur est
  compté, pas nommé ; rien ne s'écrit tant que le catalogue charge.
- **L'accessibilité** : un bloc de code, l'éditeur et un tableau qui défilent de côté prennent le focus ; les liens
  d'une liste dans un texte sont soulignés ; chaque écran a un seul titre de niveau 1, donc un titre d'onglet ; plus
  aucun défilement latéral à 320 px.
- **Contrôlé en CI** : `accessibility.spec.ts` ouvre toutes les routes (un visiteur, un utilisateur connecté, un
  admin, dans les deux thèmes), et échoue si une route de `routes.tsx` n'est ni ouverte ni exclue avec sa raison ; un
  seul `h1`, un titre d'onglet et aucun défilement latéral à 320 px sur chacune ; une question jouée au clavier seul.
  `speed.spec.ts` mesure aussi `/play/join` et `/friends/invite`.
- **Les tests du front** : le premier test d'un fichier payait, sur le délai de sa première attente, le temps que
  Vitest met à transformer le code d'une page chargée à la demande. `renderAt` déclare désormais les pages qu'il
  charge, et une attente ne commence qu'une fois leur code arrivé (`src/test/pageLoads.ts`).
- **Laissé tel quel** : les tableaux de la politique de confidentialité défilent de côté sur un téléphone, comme
  l'ADR 0074 l'a voulu ; le graphe des « jours qui viennent » attend toujours sa route ; les écrans du classé sont
  réécrits par l'étape 14.

## Note du 2026-12-05 : la clôture (étape 13)

La refonte est livrée : les étapes 1 à 12 et 14 dans les PR #170 à #201, l'étape 13 avec cette note. Le bilan est dans
`docs/retro/trois-portes.md`.

- **Le critère de fin est un parcours** : `e2e/tests/three-doors.spec.ts` crée un compte, choisit le but « J'apprends
  un autre langage », suit la première leçon de Go jusqu'à « Leçon terminée ! », fait ses révisions du jour, s'entraîne
  sur Go et Java en révision intensive, puis joue une partie à code qu'un ami rejoint sans compte, jusqu'au classement.
  Un second parcours joue le mur des vingt réponses gratuites, qui mène à « Plus ».
- **Un défaut trouvé par ce parcours, corrigé** : la carte « Apprendre » de l'accueil reprenait la dernière page lue,
  même une fois sa leçon validée, et annonçait donc comme « prochaine leçon » celle qu'on venait de finir. Elle suit
  désormais la règle du chemin (note du 2026-12-01) : la page où l'on s'était arrêté si sa leçon reste à faire, sinon
  la première à découvrir (`dashboard/learnStep.ts`).
- **Un défaut trouvé, laissé** : les révisions du jour annoncent à qui apprend ses nouvelles cartes d'après son quota
  (« 20 nouvelles »), alors que seules les notions validées dans le Tour lui en donnent (ADR 0059). Le nombre vient du
  serveur : le corriger est une règle, donc une décision.
- **La documentation suit** : `docs/architecture.md` (les trois portes côté front, le schéma jusqu'à `V40`),
  `CLAUDE.md` (sections 2 et 6), `README.md`, la liste de la mise en service.
- **Ce qui attend** est listé dans la rétrospective : le graphe des « jours qui viennent », « Garder mon score en
  créant un compte », les notifications des amis, l'onglet « Mes amis » de l'échelle, le corrigé d'un duel, l'objectif
  de la quête à deux, « Créer mon compte gratuit » qui ouvre la connexion, le premier login qui mène au sommaire du
  Tour plutôt qu'au chemin, et ce qu'aucune machine n'a vérifié (un lecteur d'écran, un vrai téléphone, Safari, le
  partage natif).
- **Rien n'est mesuré**, comme au premier jour : la page « Bêta » dira si trois portes valent mieux que cinq onglets.
