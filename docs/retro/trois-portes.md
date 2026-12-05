# Rétrospective : la refonte « trois portes » (ADR 0077)

- Période : du 2026-11-26 au 2026-12-05
- Livré : le plan et les maquettes dans la PR #169, puis les étapes 1 à 12 et 14 dans les PR #170 à #201, et l'étape 13
  (ce parcours, la documentation, cette rétrospective) dans la dernière

## Ce qui était visé

Que le produit se raconte en trois phrases : **apprendre** un sujet sur un chemin de leçons courtes, **s'entraîner** en
boucle comme en entretien, **jouer** à plusieurs sur les mêmes questions. Les trois quarts existaient ; la refonte
devait les présenter autrement, puis ajouter la révision intensive, les parties à code, les amis et le droit « Plus ».
Sans vies, sans correction par IA, sans paiement, et sans toucher à la répétition espacée.

Le critère de fin : un nouveau venu choisit son but, suit une leçon, fait ses révisions du jour, s'entraîne en boucle
sur deux sujets, et joue une partie avec un ami qui l'a rejointe par un code. `e2e/tests/three-doors.spec.ts` le joue
d'un seul tenant, avec un compte créé pour l'occasion et un ami sans compte.

## Ce qui a été produit

| Étape | Ce qui est livré | ADR | PR |
|---|---|---|---|
| 1 | Rico en seize poses, les tokens des portes, les recettes des maquettes (`components/ui/`) | 0077 | #170 |
| 2 | La navigation à quatre destinations, l'accueil à une carte dominante, « Ta progression » | 0077 | #172, #177 |
| 3 | Le chemin d'un sujet sur la porte « Apprendre », les révisions du jour | 0077 | #178, #179 |
| 4 | La leçon : ses pages, ses questions une à la fois, sa fin ; deux colonnes sur ordinateur | 0077 | #180, #181 |
| 5 | L'exercice de code et ses tests dans le nouveau style | 0077 | #182 |
| 6 | La révision intensive : un tirage sans état, « formuler d'abord », un bilan par notion | 0078 | #171, #184 |
| 7 | Les parties à code : six chiffres, les réglages, l'hôte qui joue ou présente, « rejouer » | 0080 | #185, #188 |
| 8 | Jouer sans compte : un invité, un jeton opaque pour une seule partie | 0082 | #196, #199 |
| 9 | « Plus » et les codes d'accès, la limite du jour de la révision intensive | 0079 | #173, #186 |
| 10 | Les amis : le lien d'invitation, la série à deux, la quête à deux, la ligue de la semaine | 0081 | #187, #195 |
| 11 | Le premier contact : la page publique, le premier login en un écran par étape, le test de niveau | 0077 | #197 |
| 12 | La finition : chaque écran dans les deux thèmes, ses états, l'accessibilité de chaque route | 0077 | #200 |
| 14 | Le classé à points de ligue : la promotion, le rang protégé, l'échelle d'un sujet | 0083 | #183, #198, #201 |
| 13 | Le parcours du critère de fin, la documentation, cette rétrospective | 0077 | celle-ci |

Deux modules sont apparus, `entitlement` et `friend` ; `live` porte les parties à code et les invités, `review` la
révision intensive, `ranked` les points de ligue. Six migrations, de `V35` à `V40`, qui ajoutent sans rien retirer.
Trente-neuf planches dans `docs/maquettes/trois-portes/`.

## Ce que les parcours couvrent

| Étape | Parcours de bout en bout |
|---|---|
| 1 | Aucun écran en propre : `accessibility` (toutes les routes, deux thèmes), `theme`, `motion` ; les règles du design system sont des tests du front |
| 2 | `navigation` (les quatre destinations, l'avatar, aussi sur mobile), `review-session` (l'accueil reprend la leçon, l'XP mène à « Ta progression »), `three-doors` |
| 3 | `navigation` (le chemin, ses unités, la leçon en cours), `review-session` (les révisions du jour), `three-doors` (le chemin avance d'une leçon) |
| 4 | `tour` (exécuter, valider, « À toi », s'entraîner), `three-doors` |
| 5 | `review-session`, `exercise`, `mistakes` |
| 6 | `intensive-drill`, `three-doors` (deux sujets, dont un non suivi) |
| 7 | `code-game` (créer, rejoindre, jouer, rejouer), `three-doors` |
| 8 | `code-game` (un invité, une partie réservée aux comptes, l'adresse d'une partie), `three-doors` (l'ami est un invité) |
| 9 | `plus` (un lot, un code activé, la révocation, l'entrée du menu), `intensive-drill` (le mur des vingt réponses, qui mène à « Plus ») |
| 10 | `friends` |
| 11 | `landing`, `trial`, `onboarding` (préparer un entretien), `three-doors` (apprendre un langage), `level-check` |
| 12 | `accessibility` (toutes les routes, ou exclues avec leur raison), `states`, `speed` |
| 14 | `ranked` (un duel à deux, son résultat sans points pendant le placement, l'échelle) |

Un trou a été comblé à l'étape 13 : le mur de la révision intensive, la seule chose que « Plus » lève, n'était joué par
aucun parcours. Trois écrans restent sans parcours, faute d'un état qu'un parcours atteigne en un temps raisonnable :
l'écran de l'hôte qui présente (une partie entière de plus), la promotion (un placement de cinq duels, puis cent
points), et le but « Je débute », fermé tant que « Programmer de zéro » est en brouillon. Les tests du front les
couvrent.

## Ce qui a bien marché

- **Le serveur d'abord, l'écran ensuite.** Chaque ajout a eu sa PR de serveur avec son ADR (0078 à 0083), puis sa PR
  d'écrans. La section « Ce qui attend » de chaque ADR a servi de consigne à la PR suivante, et le client généré
  portait déjà les routes.
- **La refonte a rangé, sans rien déplacer.** Aucune adresse n'a changé : chaque écran est rangé sous sa porte par son
  adresse, et le plan du site est resté valable.
- **La répétition espacée n'a pas bougé.** Ni une leçon, ni la révision intensive, ni une partie n'écrivent dans FSRS :
  les ajouts passent par les routes qui corrigent sans enregistrer, ce qui a évité toute migration du journal.
- **Là où une planche contredisait une règle, la règle a gagné**, et l'écart est noté dans l'ADR 0077, étape par
  étape : Rico ne bouge pas en boucle, aucune durée que rien ne mesure, aucun bouton qui promet ce qui n'existe pas.
- **Le garde-fou des routes** (étape 12) : une route ajoutée sans figurer dans les pages contrôlées fait échouer la CI.

## Ce qui a coûté, et ce qu'on change

- **Les parcours ont vérifié des écrans, pas leur enchaînement.** Le premier parcours joué d'une porte à l'autre a
  trouvé deux défauts en une heure : l'accueil annonçait comme « prochaine leçon » celle qu'on venait de valider
  (corrigé ici : la carte suit désormais la même règle que le chemin), et les révisions du jour annoncent 20 nouvelles
  cartes à qui apprend et n'en a qu'une à réviser (laissé, voir plus bas). Règle : un parcours par critère de fin de
  phase, écrit avec la première étape, pas avec la dernière.
- **Les maquettes ont montré des données que le serveur ne donne pas** : des durées, un graphe des jours qui viennent,
  un corrigé de duel, un onglet « Mes amis ». Chacune a coûté un écart à décider en cours de PR. Règle : une planche
  ne montre que ce qu'une route rend, ou nomme la route qui manque.
- **Le job `e2e` a grossi de moitié.** Ses parcours prenaient un peu plus de 5 minutes début décembre, de 7 min 30 à
  8 min 20 après la finition (41 pages dans deux thèmes), et le job de 11 min 30 à 13 minutes, dont 3 min 30 à 4 pour
  monter la pile : autant que `runner` et `content`, les plus longs. Cette étape ajoute environ 2 minutes. À faire si
  la durée gêne : deux jobs en parallèle, chacun avec sa pile, l'un pour `accessibility` et `speed`, l'autre pour les
  parcours (`--grep` ou `--shard`). Non fait ici : cela double les minutes de CI et le temps de montage, pour gagner 3
  à 4 minutes d'attente.
- **Les aides des parcours étaient recopiées** d'un fichier à l'autre. Celles que plusieurs parcours partagent sont
  maintenant dans `e2e/tests/support/`.
- **Quatorze étapes au lieu de treize, et une dizaine de jours de plus avant la mise en service**, sur une intuition : rien ne dit
  encore que trois portes valent mieux que cinq onglets. La page « Bêta » le dira.

## Ce qui attend

Ce que les planches ou les ADR promettent, et qui n'est pas fait :

- **Le graphe des « jours qui viennent »** des révisions du jour : aucune route ne donne les cartes prévues par jour.
- **« Garder mon score en créant un compte »** pour un invité : l'écran de fin propose un compte, sans rien promettre
  (ADR 0082).
- **Les notifications « À toi ! »** des amis : la phrase se lit à l'ouverture de l'écran ; l'envoyer demande un ADR
  (fréquence, consentement).
- **L'onglet « Mes amis » de l'échelle** : il demande de réviser l'ADR 0081 (ce qu'un ami voit) et la politique de
  confidentialité.
- **Le corrigé d'un duel fini**, et les coches par question de la planche `DuelResultat` : le résultat ne donne que
  les scores et les temps.
- **L'objectif de la quête à deux** : 12 leçons dans le code, 30 sur la planche `Amis`.
- **« Créer mon compte gratuit »**, sur la page publique, ouvre la page de connexion : il faut encore y choisir
  « Créer un compte ».
- **Le sommaire du Tour** : son chevron mène à `/learn`, qui ouvre le chemin du sujet de la dernière session, pas
  forcément celui du Tour qu'on quitte ; et le premier login conduit à ce sommaire (`/subjects/<sujet>/tour`), pas au
  chemin.
- **« Reprendre le Tour »**, sur ce sommaire, rouvre la dernière page lue même si sa leçon est validée (ADR 0037) :
  l'accueil et le chemin, eux, passent à la suivante.
- **Les révisions du jour comptent le quota, pas les cartes** : qui apprend (parcours « apprendre », ADR 0059) lit
  « 20 nouvelles cartes à découvrir », alors que seules les notions validées dans le Tour en donnent. Le nombre vient
  du serveur (`/api/v1/me/review-stats`).
- **Les tableaux de la politique de confidentialité** défilent de côté sur un téléphone, comme l'ADR 0074 l'a voulu.
- **Ce que « Plus » débloque d'autre, son prix, le paiement** (ADR 0079) ; **exclure un joueur** d'une salle d'attente
  (ADR 0082) ; **un blocage entre amis**, le signalement d'un nom affiché, la série à deux en image (ADR 0081) ; **une
  décote des points de ligue** par inactivité (ADR 0083).
- **Les parties, les jetons d'invité et les essais ratés vivent en mémoire** d'une seule instance : rien à faire tant
  qu'il n'y en a qu'une (ADR 0021, 0080, 0082).

Ce qui n'a jamais été vérifié à la main, et qu'aucun parcours ne remplace (`docs/accessibilite.md`) :

- un lecteur d'écran, sur les écrans de la refonte ;
- un vrai téléphone : le clavier virtuel sous les actions collées en bas, la barre flottante, l'installation ;
- Safari, sur iPhone comme sur ordinateur : les parcours ne tournent que dans Chromium ;
- le partage natif d'une image (le classement d'une partie, une promotion) ;
- une partie à code à plus de deux, sur un vrai réseau.

## À faire ensuite

- La mise en service (`docs/deploiement.md`, section 13), dont le parcours d'un nouveau venu refait sur un téléphone.
- Les tests avec cinq utilisateurs (`docs/tests-utilisateurs.md`), sur la nouvelle forme.
- Relire puis publier « Programmer de zéro » : c'est lui qui ouvre le but « Je débute ».
