# 0083. Le classé à points de ligue : des points visibles, la promotion, la protection et l'échelle d'un sujet

- Statut : accepté
- Date : 2026-12-03
- Révise : ADR 0046 (le classé : le rang affiché ne découle plus directement de la cote ; l'API gagne des champs et une
  route)
- Prolonge : ADR 0077 (la refonte « trois portes », étape 14, note du 2026-12-02), ADR 0043 (le profil public, privé
  par défaut), ADR 0045 (la promotion se partage), ADR 0056 (`PersonalData`), ADR 0074 (la politique de confidentialité
  dit ce que le code garde), ADR 0081 (ce qu'un ami voit), ADR 0001 (monolithe modulaire)
- Origine : la refonte « trois portes », étape 14 ; cet ADR couvre le serveur, les écrans viennent dans la PR suivante

## Contexte

Le classé existe (ADR 0046) : une cote Glicko-2 cachée par sujet, un rang qui en découle (Bronze à Maître, en
divisions), cinq duels de placement, des saisons. Le rang affiché est aujourd'hui une simple lecture de la cote : il
bouge sans prévenir, d'un duel à l'autre, sans que le joueur sache ce qui lui manque pour monter.

Le propriétaire veut un classé qui se lise comme celui des jeux compétitifs (`CLAUDE.md`, section 9, étape 14) : des
**points de ligue** visibles, de 0 à 100 dans une division, des promotions, un rang protégé après une promotion, et une
**échelle** des meilleurs joueurs d'un sujet. Quatre planches disent ce que les écrans demanderont :

- `Classe` : « Or III », « 64 points de ligue », « Encore 36 PL avant Or II », les derniers duels avec leur variation
  (« V Inès Or II · 4 à 3 +21 PL »), « Jouer en direct : 2 joueurs dans la file », « Voir l'échelle Java » ;
- `DuelResultat` : « +21 points de ligue », « 64 PL · encore 36 avant Or II », « Inès était mieux classée que toi :
  cette victoire rapporte plus » ;
- `Promotion` : « Tu passes Platine ! », « Or I » vers « Platine IV », « Rang protégé pendant 3 duels », « C'est ton
  meilleur rang de la saison » ;
- `Echelle` : les meilleurs, leur place et leurs points, « Toi », à la place 1 284, « Parmi les 18 % les mieux
  classés », et « Seuls les profils publics ont leur nom ici. Le tien est privé : toi seul vois ta place. »

Quatre contraintes :

- **la cote reste cachée et inchangée** : elle apparie les duels, tire leurs questions et évalue les joueurs ; les
  points de ligue sont une couche d'affichage au-dessus ;
- **le profil est privé par défaut** (ADR 0043) : une échelle ne doit nommer personne qui ne l'a pas choisi ;
- **rétrocompatible** (`CLAUDE.md`, section 7) : les comptes déjà classés gardent leur rang, et le code d'avant doit
  pouvoir tourner sur le nouveau schéma ;
- **un classement se calcule en SQL, dans un index**, pas en chargeant tous les joueurs.

## Options envisagées

**D'où viennent les points d'un duel** :

- **Un barème fixe** (+20 la victoire, −20 la défaite) : lisible, mais le rang affiché se détache de la cote. Un joueur
  bien plus fort que son rang y resterait des dizaines de duels, et l'échelle ne dirait plus qui est le meilleur.
- **La variation de la cote, convertie en points** : le rang resterait une lecture de la cote, et bougerait de 80
  points en un duel pendant qu'elle est incertaine. C'est ce que les points de ligue doivent adoucir.
- **Un barème réglé par l'écart entre la cote et le rang affiché** (retenu) : 20 points quand le rang affiché est celui
  de la cote ; plus à gagner et moins à perdre quand la cote est au-dessus, l'inverse quand elle est dessous, entre un
  plancher et un plafond. Le rang affiché rejoint la cote sans jamais sauter.

**La cote prise pour mesurer l'écart** :

- **Celle d'avant le duel** : battre plus fort que soi ne rapporterait rien de plus.
- **Celle d'après le duel** (retenu) : une victoire contre mieux coté fait plus monter la cote, donc l'écart, donc les
  points. « Cette victoire rapporte plus » est vrai sans règle de plus.

**Le surplus d'une promotion** :

- **Remis à zéro** : des points gagnés disparaissent, et la dernière victoire d'une division vaut moins que les autres.
- **Reporté** (retenu) : 92 points et une victoire à 20 font 12 points dans la division du dessus.

**Une égalité** :

- **Un petit pas vers la cote** : une règle de plus à expliquer, pour un cas qui demande le même nombre de bonnes
  réponses et le même temps au millième près.
- **Zéro point** (retenu) ; elle compte parmi les duels protégés.

**Les points à la remise de saison** :

- **Gardés, ou remis à zéro dans le même rang** : le rang affiché contredirait la cote, qui vient de se rapprocher de
  1500, et le placement n'aurait plus rien à dire.
- **Repartis avec le placement** (retenu) : le rang et les points sont cachés pendant les cinq duels de placement, puis
  fixés d'après la cote, comme à la première saison. Une seule règle pour entrer sur l'échelle.

**Les joueurs privés sur l'échelle** :

- **Absents** : la place des autres mentirait. Le troisième joueur d'un sujet serait « premier » si les deux meilleurs
  sont privés, et « Parmi les 18 % les mieux classés » compterait sur une partie des joueurs.
- **Présents sous leur nom affiché** : c'est publier un nom et un niveau sans consentement.
- **Une ligne anonyme** (retenu) : sa place, son rang, ses points ; ni nom, ni adresse, ni identifiant, ni aucune clé.
  Les places sont vraies, et personne n'est nommé qui ne l'a pas choisi.

**L'onglet « Mes amis » de la planche `Echelle`** :

- **Le servir maintenant** : il montrerait à un ami le rang et les points d'un compte. L'ADR 0081 dit qu'un ami voit
  le nom affiché, les jours tenus, la série et la quête, « rien d'autre » ; et `friend` n'a pas d'API publique.
- **L'attendre** (retenu) : il demande de réviser l'ADR 0081 et d'ouvrir une interface dans `friend`. Voir « Ce qui
  attend ».

**Qui lit l'échelle** :

- **Tout le monde, sans compte** : les noms des profils publics sont déjà publics, mais l'échelle les rassemble en une
  liste que l'on moissonne en une requête, et elle n'a pas sa place dans le plan du site (ADR 0065).
- **Un compte** (retenu) : elle sert à se situer, et montre la place de celui qui lit.

## Décision

### Le rang affiché et les points de ligue

Les rangs forment une **échelle de 21 échelons**, de Bronze IV (0) à Maître (20). La place affichée d'un joueur dans un
sujet (`League`, dans le domaine, en Java pur) est un rang, des **points de ligue** dans ce rang (de 0 à 99 ; sans
plafond en Maître) et le nombre de duels encore protégés. Elle n'existe pas pendant le placement.

La cote Glicko-2 (ADR 0046) ne change en rien : même calcul, mêmes appariements, mêmes tirages, toujours cachée.

**Ce que vaut une cote** : le rang de l'ADR 0046 (Bronze sous 1300, 200 points de cote par rang, 50 par division,
Maître à 2100), et pour points l'avancée dans la division : **2 points de ligue par point de cote**. 1571,5 vaut Or III,
43 points. Sous 1100, Bronze IV, 0 point. En Maître, 2 points par point de cote au-dessus de 2100 : 2306 vaut 412.

### La formule

Après chaque duel hors placement, la cote est mise à jour, puis :

```
écart      = hauteur de la cote d'après duel − hauteur affichée        (en points de ligue, 100 par échelon)
ajustement = arrondi(écart / 5)
victoire   : + borné(20 + ajustement, 10, 40)
défaite    : − borné(20 − ajustement, 10, 30)
égalité    : 0
```

| Constante (`League`) | Valeur | Rôle |
|---|---|---|
| `DIVISION_POINTS` | 100 | les points d'une division |
| `BASE_POINTS` | 20 | un duel quand le rang affiché est celui de la cote |
| `GAP_PER_POINT` | 5 | un point de plus ou de moins par tranche de 5 points d'écart |
| `MIN_GAIN`, `MAX_GAIN` | 10, 40 | une victoire rapporte toujours, jamais plus de 40 |
| `MIN_LOSS`, `MAX_LOSS` | 10, 30 | une défaite coûte toujours, jamais plus de 30 |
| `PROTECTED_DUELS` | 3 | les duels protégés après une promotion |
| `DEMOTION_POINTS` | 75 | les points à l'arrivée dans la division du dessous |

Trois exemples, pour un joueur affiché **Or III, 64 points** (hauteur 964) :

| Sa cote après le duel | Ce qu'elle vaut | Écart | Victoire | Défaite |
|---|---|---|---|---|
| 1582 | Or III, 64 (964) : au niveau | 0 | **+20** → 84 | **−20** → 44 |
| 1587 | Or III, 74 (974) : un peu au-dessus | +10 | **+22** → 86 | **−18** → 46 |
| 1660 | Or I, 20 (1120) : bien au-dessus | +156 | **+40** (51, plafonné) → promotion, Or II, 4 | **−10** (plancher) → 54 |

Et à l'inverse, affiché **Or I, 50 points** (1150) avec une cote de 1560, qui vaut Or III, 20 (920) : écart −230, une
victoire rapporte **+10** (le plancher), une défaite coûte **−30** (le plafond).

À 50 % de victoires, un joueur dont la cote ne bouge plus voit son rang affiché se poser sur elle : au-dessus, il perd
plus qu'il ne gagne ; dessous, l'inverse.

### Promotion, protection, rétrogradation, Maître

- **À 100 points, la promotion** à la division du dessus (ou au rang du dessus, depuis une division I), **le surplus
  reporté**. Un gain est de 40 au plus : une seule promotion par duel.
- **Le rang est alors protégé pendant 3 duels**, à chaque promotion, de division comme de rang. Chacun des trois duels
  suivants en consomme un, qu'il soit gagné, perdu ou nul. Pendant ce temps, une défaite retire des points, qui
  s'arrêtent à 0, et ne fait pas redescendre. Une nouvelle promotion remet la protection à 3.
- **La rétrogradation** : hors protection, une défaite **à 0 point** fait descendre d'un échelon, à **75 points**. Une
  défaite qui coûte plus que ce qui reste s'arrête d'abord à 0 : il faut une défaite de plus pour descendre. Personne ne
  descend sous Bronze IV.
- **Maître** : des points sans plafond, à partir du surplus de la promotion. À 0 point, une défaite hors protection
  ramène en Diamant I, à 75 points.
- **La variation gardée avec le duel** est celle de la hauteur sur l'échelle : le gain d'une victoire, même quand elle
  fait monter (+20 de Or I, 92 à Platine IV, 12) ; −25 pour une rétrogradation (de 0 dans un rang à 75 dans celui du
  dessous).

### Le placement et les saisons

- **Le placement reste de 5 duels** par saison et par sujet, rang et points cachés. **Le cinquième duel fixe le rang
  et les points** d'après la cote (« ce que vaut une cote », plus haut), sans protection : le placement n'est pas une
  promotion.
- **Une saison reste un trimestre civil.** Au premier duel d'une nouvelle saison, la cote se rapproche de 1500 de
  moitié (ADR 0046), le placement recommence, **le rang et les points repartent avec lui**. L'insigne de la saison finie
  est son **meilleur rang affiché** (et non plus le rang de sa meilleure cote).
- **Les comptes déjà classés** : la migration `V40` leur donne le rang que leur cote affichait, les points de leur
  avancée dans la division, aucune protection, et pour meilleur rang celui de leur meilleure cote. Le calcul SQL est le
  même que `League.placed` ; un test les compare.
- **Le classé en direct et les duels asynchrones** suivent la même règle : c'est le règlement d'un duel
  (`DuelResolution`) qui l'applique, quel que soit le mode. Rien dans FSRS, l'XP ni la série.

### Ce qui est gardé

`V40__league_points.sql` n'ajoute que des colonnes, toutes facultatives pour le code d'avant :

- `ranked_standing` : `league_step` (l'échelon, de 0 à 20), `league_points`, `league_shield`, `peak_step` (le meilleur
  échelon de la saison), `league_reached_at` (quand le joueur est arrivé à cette place) ; un index partiel,
  `ranked_standing_ladder_idx (subject_slug, season, league_step desc, league_points desc, league_reached_at, user_id)` ;
- `duel_player` : `league_movement` (`PLACEMENT`, `PLACED`, `NONE`, `PROMOTION`, `DEMOTION`), l'échelon, les points et
  la protection avant et après, `league_delta`, `league_season_best`. **Chaque variation est gardée avec le duel** :
  l'historique se relit sans rien recalculer, et ne change pas quand la formule change.

Un duel réglé avant cette migration n'a pas ces colonnes : il garde ses rangs d'après les cotes, comme alors, sans
points. Une place classée que le code d'avant aurait écrite sans rang retrouve le sien d'après sa cote, à la lecture.

### L'API

Aucune route ne rend de cote. Les réponses existantes s'étendent ; une route s'ajoute.

**`GET /api/v1/me/ranked`** : chaque sujet (`SubjectRank`) gagne `points`, `pointsToPromotion` et `nextRank` (absents
pendant le placement ; les deux derniers aussi en Maître), `shieldDuels`, `peakRank` (le meilleur rang de la saison) et
`liveWaiting` (les autres joueurs dans la file du direct de ce sujet).

**`GET /api/v1/ranked/duels/{id}`** : `result` gagne `opponentRank` (le rang de l'adversaire avant le duel) et `league` :
`movement`, `pointsBefore`, `pointsAfter`, `pointsDelta`, `pointsToPromotion`, `nextRank`, `shieldDuels` (après le
duel), `seasonBest`. `rankBefore` et `rankAfter` sont désormais les rangs affichés ; `promoted` reste « monté d'un
rang », ce que la carte de partage attend (ADR 0045).

**`GET /api/v1/me/ranked/duels`** : accepte `?subject=` ; chaque duel gagne `opponentRank`, `myCorrect`,
`opponentCorrect`, `pointsDelta` et `movement`.

**`GET /api/v1/ranked/ladders/{subject}?page=0&size=20`** (compte requis, `size` de 1 à 50, sujet publié sinon 404) :

- `subject`, `title`, `season`, `seasonEndsOn`, `page`, `size`, `players` (les joueurs classés du sujet cette saison) ;
- `rows` : `position`, `rank`, `points`, `me`, et, **pour un profil public seulement**, `displayName` et `handle` ;
- `mine` : `position`, `rank`, `points`, `topPercent` ; absent pendant le placement ;
- `publicProfile` : vrai si le profil de celui qui lit est public.

### L'échelle et la vie privée

- **Qui y figure** : les joueurs dont le placement est fini **dans la saison en cours**. Ni les joueurs en placement,
  ni ceux qui n'ont pas joué cette saison.
- **L'ordre** : l'échelon, puis les points. **À égalité, le premier arrivé à ce total est devant**
  (`league_reached_at`) : rattraper quelqu'un ne suffit pas à le dépasser. L'identifiant du compte départage en dernier,
  pour un ordre stable ; il ne sort pas.
- **Les noms** viennent de `user.PublicProfiles.visibleAmong`, ajoutée à l'API publique du module `user` : parmi des
  comptes, ceux dont le profil est public, avec leur adresse et leur nom affiché. `ranked` ne lit aucune table de `user`.
- **Une ligne privée** rend sa place, son rang et ses points. Rien ne permet de la suivre d'une page ou d'un jour à
  l'autre, sinon sa place elle-même.
- **Chacun lit sa place** (`mine`), même privé, même hors de la page demandée, calculée par une requête qui compte les
  lignes devant lui dans l'index. `topPercent` est la part de l'échelle que sa place ferme, arrondie au-dessus.
- **Bornes** : 50 lignes par page au plus, et l'échelle ne se lit pas au-delà de la millième ligne ; `mine` reste rendu.
- **L'adversaire d'un duel voit le rang** de l'autre, avec son nom affiché (qu'il voyait déjà, ADR 0046) : c'est le
  rang au moment du duel, gardé avec lui.

### Données personnelles, statistiques

- `RankedPersonalData` exporte déjà `ranked_standing` et `duel_player` en entier : les nouvelles colonnes y sont. À la
  suppression du compte, sa place part, donc sa ligne de l'échelle ; ses duels joués restent, avec leur variation,
  parce qu'ils sont aussi ceux de ses adversaires (ADR 0056).
- `UsageStatistics` ne change pas : `RANKED_DUEL` compte déjà les joueurs du classé.
- **La politique de confidentialité** gagne ce que l'échelle montre : une ligne sans nom pour un profil privé, le nom
  et l'adresse pour un profil public ; et le rang vu par l'adversaire (ADR 0074).

## Conséquences

- **Le rang affiché n'est plus celui de la cote** à chaque instant : il la suit. Le profil public (ADR 0043) et les
  insignes montrent le rang affiché.
- **Les points rejoignent la cote par pas bornés** : après un placement chanceux, le rang redescend de 30 points par
  défaite au plus ; un joueur sous-classé monte de 40 par victoire au plus.
- **La protection peut tenir un rang au-dessus de la cote pendant trois duels** ; ensuite l'écart négatif fait perdre
  30 points par défaite et gagner 10 par victoire. C'est voulu : une promotion ne se perd pas au duel suivant.
- **« Cette victoire rapporte plus »** est vrai, mais de peu : battre mieux coté ajoute quelques points de cote, donc
  un à trois points de ligue. L'écran peut le dire quand `opponentRank` est au-dessus de `rankBefore` ; il ne doit pas
  promettre un bonus chiffré.
- **Changer la formule ne réécrit pas l'historique** : chaque duel garde sa variation.
- **Le coût de l'échelle** : une page est un parcours de l'index ; `players` et la place de celui qui lit comptent des
  entrées de l'index, donc au plus autant que de joueurs classés du sujet. À des dizaines de milliers de joueurs par
  sujet, ces deux comptes se mettront en cache quelques secondes.
- **L'échelle se vide à chaque saison**, puis se remplit au fil des placements : en début de trimestre, elle a peu de
  lignes. L'écran doit le dire plutôt que de montrer une liste vide.
- **Une ligne privée n'est pas tout à fait anonyme pour qui connaît le joueur** : un adversaire qui a vu son nom et son
  rang dans un duel peut reconnaître sa ligne à son rang. Il n'apprend que ses points.
- **Pendant un retour au code d'avant**, les places qu'il écrirait n'auraient pas leurs points à jour : elles
  resteraient à leur dernière valeur jusqu'au prochain duel sous le nouveau code. L'échelle écarte celles dont le
  placement n'est pas fini.
- **`user.PublicProfiles` a une méthode de plus** ; les frontières entre modules ne changent pas (`ranked` dépendait
  déjà de `user`).

### Ce qui attend

- **Les écrans** : `Classe`, `DuelResultat`, `Promotion`, `Echelle`. Sans eux, les points ne se voient pas.
- **L'onglet « Mes amis » de l'échelle** : montrer à un ami un rang et des points demande de réviser l'ADR 0081 (« ce
  qu'un ami voit »), de le dire dans la politique de confidentialité, et d'ouvrir une interface dans `friend`.
- **« 2 victoires de suite »** (planche `Classe`) n'est pas rendu par le serveur : l'écran le lit dans les derniers
  duels du sujet (`GET /api/v1/me/ranked/duels?subject=`), qui portent leur résultat.
- **Ce qui sépare de la ligne du dessus** sur l'échelle : la planche ne le montre pas.
- **Une décote des points par inactivité**, comme dans les jeux compétitifs : la saison y pourvoit pour l'instant.
- **`CLAUDE.md`** : la section 6.3 (« Classé ») et l'étape 14 de la refonte.
