# 0082. Jouer sans compte : un invité, pour une seule partie à code

- Statut : accepté
- Date : 2026-12-03
- Révise : la section 4.5 de `CLAUDE.md` (une exception de plus à « toute route demande un JWT »), ADR 0080 (chercher un
  code et rejoindre sa partie ne demandent plus de compte ; un réglage de plus ; la revanche ne reprend que les
  comptes ; l'hôte ne passe jamais à un invité), ADR 0021 (le WebSocket s'ouvre aussi avec un jeton d'invité), ADR 0023
  (une ligne du résultat peut être celle d'un invité), ADR 0054 (seul `Authorization: Bearer` dispense de la limite de
  débit ; une zone pour les codes de partie)
- Prolonge : ADR 0077 (la refonte « trois portes », étape 8), ADR 0050 et 0055 (une route publique et ses bornes), ADR
  0056 (`PersonalData`), ADR 0070 (ni adresse IP ni jeton dans les logs), ADR 0074 (la politique de confidentialité), ADR
  0076 (`UsageStatistics`)
- Origine : la refonte « trois portes », étape 8 ; cet ADR couvre le serveur, les écrans viennent dans la PR suivante

## Contexte

La planche `Rejoindre` l'annonce : « Pas besoin de compte ». Une partie à code (ADR 0080) se lance dans une pièce, avec
qui est là : demander à chacun de créer un compte avant de taper six chiffres, c'est perdre la moitié de la salle.
L'ADR 0080 exigeait un compte et renvoyait la question ici, parce qu'elle contredit la section 4.5 de `CLAUDE.md` :
toute route demande un JWT, sauf une courte liste.

Cinq contraintes :

- **fermé par défaut** : ce qu'un invité atteint est une liste, écrite et testée. Le reste de l'API le refuse comme
  aujourd'hui ;
- **rien de personnel ne reste** : un invité n'a pas de compte d'où exporter ou effacer quoi que ce soit (ADR 0056) ;
- **la limite d'essais par compte ne protège plus** : un visiteur anonyme n'a pas de compte à bloquer, et le serveur ne
  garde aucune adresse IP (ADR 0070) ;
- **l'hôte a toujours un compte**, et ce qui existait ne bouge pas : rejoindre avec un compte, les parties de groupe ;
- **aucun cookie** : l'application n'en pose pas (ADR 0074).

## Options envisagées

**L'identité d'un invité** :

- **Un JWT signé par le backend** : rien à garder côté serveur. Mais il faudrait une clé de signature de plus, à
  protéger et à faire tourner, un second émetteur que `quarkus-oidc` devrait accepter, et de quoi révoquer un jeton
  quand sa partie ferme : une liste en mémoire, ce que l'on voulait éviter.
- **Un compte anonyme chez Keycloak** : toute l'API verrait un utilisateur comme un autre. C'est l'inverse de ce que
  l'on veut : il faudrait alors fermer chaque route une par une.
- **Un jeton opaque, gardé en mémoire avec la partie** (retenu) : les parties y sont déjà (ADR 0021). Le jeton ne
  porte aucune information, ne vaut que là où il est rangé, et disparaît avec la partie sans qu'il y ait rien à
  révoquer.

**Comment le serveur reconnaît un invité** :

- **Un mécanisme d'authentification de plus**, qui donnerait à l'invité une identité de sécurité : chaque route
  `@Authenticated` de l'API le laisserait alors passer. Fermé par défaut deviendrait ouvert par défaut.
- **Des routes ouvertes une par une, qui vérifient elles-mêmes le jeton** (retenu) : pour le reste de l'API, un invité
  reste un anonyme, refusé par un 401.

**Par où le jeton voyage** :

- **Dans l'adresse** : il s'écrirait dans le journal d'accès et dans l'historique du navigateur.
- **Dans un cookie** : envoyé tout seul, donc à protéger des requêtes d'un autre site, et à déclarer.
- **Dans un en-tête à part, `X-Guest-Token`** (retenu) : ni `Authorization`, que le backend lit comme un JWT et que
  nginx prend pour un compte, ni une adresse. Pour le WebSocket, le sous-protocole, comme le JWT (ADR 0021).

**Une route à part pour rejoindre sans compte** (`/guest-joins`), ou la même :

- **La même, `/joins`** (retenu) : l'écran `Rejoindre` fait le même appel, connecté ou non. Sa réponse gagne deux
  champs, à plat à côté de ceux de la partie : les clients existants ne changent pas.

**Ce que devient la ligne d'un invité dans le résultat conservé** (ADR 0023) :

- **Rien** : le plus sobre. Mais le classement gardé n'aurait plus de sens : un compte y serait « deuxième » sans
  premier, « troisième sur deux ».
- **Sa ligne avec son pseudo** : un pseudo est ce que l'invité a bien voulu taper, parfois son nom. Personne ne
  pourrait le faire effacer : il n'y a pas de compte pour le demander.
- **Sa ligne sans son pseudo** (retenu) : la place, les points, les bonnes réponses, sous le nom « Invité ».

**Le défaut du réglage « ouverte aux invités »** :

- **Fermée** : plus prudent. Mais l'hôte devrait chercher un réglage pour obtenir ce que la planche promet à ceux
  qu'il invite.
- **Ouverte** (retenu) : un invité n'obtient rien de plus qu'un compte créé pour l'occasion, et un compte se crée en
  une minute. Fermer par défaut ne protégerait de personne de décidé.

## Décision

### L'invité

Un invité est une **place sans compte** dans une partie à code : un identifiant tiré pour la partie, un pseudo, une
couleur, et l'empreinte du jeton qui prouve que la place est la sienne. Il n'a ni profil, ni ligne dans `app_user`, ni
rien dans aucun autre module. `GuestPlayService` porte tout ce qu'il peut faire ; `CodeGameService` et
`LiveGameService` ne connaissent toujours que des comptes dans leurs méthodes publiques.

### Le jeton

- **32 octets tirés par `SecureRandom`**, écrits en base64 pour les adresses : 43 caractères, des lettres, des
  chiffres, `-` et `_`. Il tient dans un en-tête comme dans un sous-protocole.
- **Lié à une partie et à une place** : il est rangé dans la partie, avec la place. Présenté pour une autre partie, il
  ne correspond à rien.
- **Le serveur n'en garde que l'empreinte** (SHA-256), en mémoire. Le jeton sort une fois, dans la réponse de
  `/joins`, et n'est écrit nulle part : ni base, ni log, ni état diffusé. `GuestToken.toString()` le masque.
- **Comparé en temps constant** (`MessageDigest.isEqual`), à l'empreinte de chaque invité de la partie, sans s'arrêter
  à la première qui convient.
- **Il meurt avec la partie** : fermée, expirée ou oubliée dix minutes après sa fin, elle emporte ses places. Et **au
  plus tard 90 minutes** après avoir été rendu, même si la partie est encore là : une partie vit au plus une
  demi-heure en salle d'attente, vingt questions d'une minute et leurs corrections, puis dix minutes de classement,
  soit un peu plus d'une heure.
- **Aucun cookie.** Le jeton voyage dans l'en-tête `X-Guest-Token` ; à l'ouverture du WebSocket, dans le
  sous-protocole (`quarkus-http-upgrade#X-Guest-Token#<jeton>`, avec `bearer-token-carrier`), que Quarkus replace en
  en-tête avant toute vérification, comme il le fait pour le JWT.
- **Un JWT l'emporte** : une requête qui porte les deux est celle du compte. Un JWT invalide est refusé (401), même
  sur une route ouverte aux invités : ce n'est pas un invité.

### Ce qu'un invité atteint : une liste fermée

| Route ou message | Sans compte |
|---|---|
| `POST /api/v1/code-games/lookups` | ce que le code désigne, sans rien présenter |
| `POST /api/v1/code-games/joins` | une place, sous un pseudo ; la réponse porte `playerId` et `guestToken` |
| `GET /api/v1/live-games/{id}` | l'état de sa partie, avec son jeton |
| `POST /api/v1/live-games/{id}/answers` | sa réponse, avec son jeton |
| WebSocket `/api/v1/live/{id}` | le direct de sa partie, avec son jeton ; il n'y reçoit que `{"type": "game", …}`, comme tous |

S'y ajoute ce que tout visiteur atteignait déjà (la santé, le catalogue, le Tour, l'essai, les profils publics, le plan
du site) : un jeton d'invité n'y change rien.

**Tout le reste répond 401**, avec ou sans jeton d'invité : ouvrir une partie, changer ses réglages, la démarrer,
passer à la réponse, rejouer, et toute autre route de l'API. Sur ses quatre routes, un jeton absent, inventé, expiré ou
d'une autre partie reçoit aussi 401, et le WebSocket est refusé avant le changement de protocole.

Comment c'est fermé :

- `application.properties` ne dispense de JWT que les chemins `/code-games/lookups`, `/code-games/joins` et
  `/live-games/*` ; les deux ressources restent `@Authenticated`, et seules ces quatre méthodes sont `@PermitAll`.
  Elles demandent alors qui appelle (`LiveCallers`) : un compte, ou un invité de cette partie, sinon 401 ;
- le chemin du WebSocket a sa propre règle (`LiveSocketAccessPolicy`) : un compte, ou le jeton d'un invité de la
  partie que l'adresse désigne ;
- **un test parcourt toutes les routes de la spécification OpenAPI avec un jeton d'invité valable**, et vérifie que
  seules ces quatre-là répondent autre chose que 401 ou 403. Une route ajoutée demain sous ces chemins, sans
  annotation, hérite du `@Authenticated` de sa classe ; ouverte par erreur, elle fait échouer le test.

### Ce qu'un invité ne fait pas

- **Il n'est jamais l'hôte.** Si l'hôte quitte la salle d'attente, le rôle passe au premier arrivé **qui a un
  compte**, même si un invité est arrivé avant lui. S'il ne reste que des invités, **la partie ferme** : ses
  connexions reçoivent 4410, son code retourne au tirage, ses jetons meurent. Personne n'aurait pu la démarrer. Une
  fois la partie démarrée, rien ne change : le serveur seul la fait avancer (ADR 0024), même pour un invité resté seul.
- **Il ne suit pas « Rejouer avec les mêmes joueurs ».** La partie suivante ne reprend que les places des comptes. Un
  invité voit `rematchGameId` passer dans l'état de la partie finie, mais son jeton n'y vaut rien : il rejoint la
  nouvelle partie par son nouveau code, que l'écran de l'hôte affiche, et reçoit un nouveau jeton. Reporter son jeton
  d'une partie à l'autre aurait défait la règle qui le rend sûr : un jeton, une partie.
- **Il ne retrouve pas sa place en rejoignant de nouveau.** Un compte qui refait `/joins` met à jour son pseudo ; un
  invité, que rien ne permet de reconnaître sans son jeton, reçoit une place de plus. L'écran garde le jeton et ne
  rejoint qu'une fois.

### Le pseudo

- **Obligatoire** sans compte : il n'y a pas de profil d'où tirer un nom.
- **De 1 à 30 caractères**, des lettres et des chiffres de toute écriture, séparés par un espace, un point, un tiret,
  un tiret bas ou une apostrophe ; il commence par une lettre ou un chiffre. Les espaces autour sont retirés, les
  espaces doublés réduits. Sinon : 422 `live.guest-name-invalid` (au-delà de 30 caractères, 400, comme pour un compte).
- **Unique dans la partie**, à la casse près : un second « Sam » devient « Sam 2 ». Un invité ne prend donc pas le nom
  de l'hôte ni celui d'un autre joueur. Les comptes gardent la règle de l'ADR 0080.
- **Marqué** : `players[].guest` et `standings[].guest` disent qui joue sans compte, pour que l'écran puisse le
  montrer.
- **Aucun filtre de grossièretés.** C'est une limite connue : une liste de mots se contourne, et l'hôte voit chaque
  pseudo entrer dans sa salle.

### Le réglage « ouverte aux invités »

`settings.guestsAllowed`, **vrai par défaut**, que l'hôte change en salle d'attente comme les autres réglages. Une
partie réservée aux comptes répond à un visiteur sans compte **comme un code inconnu** : 404
`live.game-code-unknown`, le même message, sur `/lookups` comme sur `/joins`, et l'essai compte comme raté. Fermer la
partie aux invités n'en fait pas sortir ceux qui y sont déjà : il n'y a pas d'exclusion d'un joueur, avec ou sans
compte.

Une **partie de groupe** n'a ni code ni réglage : aucun invité n'y entre, et aucun jeton n'y correspond.

### Les bornes d'une route publique

Trois bornes, dont aucune ne demande au serveur de connaître une adresse :

| Borne | Valeur | Où |
|---|---|---|
| débit sans compte, par adresse | 1 requête par seconde sur `/lookups` et `/joins`, rafale de 30 (`RATE_LIMIT_CODES`) | nginx, en mémoire (ADR 0054) |
| codes ratés sans compte, **tous visiteurs confondus** | 600 par fenêtre de 10 minutes, puis 429 `live.too-many-guest-attempts` pour tout visiteur sans compte, **même avec le bon code**, jusqu'à la fin de la fenêtre | backend, en mémoire |
| places | 50 par partie, invités et comptes ensemble (ADR 0080) | backend |

La limite par compte de l'ADR 0080 (10 codes ratés en 10 minutes) ne change pas, et les comptes ne sont pas touchés
par celle des invités : quand elle tombe, le message invite à se connecter.

Il n'y a **pas de limite d'invités à part** : les 50 places suffisent. Réserver des places aux comptes aurait fermé la
porte au cas le plus simple, une salle entière sans compte.

nginx ne compte plus pour un compte que les requêtes qui portent `Authorization: Bearer …`. Avant, tout en-tête
`Authorization` dispensait de la limite, y compris un en-tête que le backend ne lit pas : sur une route publique, la
requête passait alors sans limite et sans jeton. Les invités, eux, sont comptés par adresse sur toute l'API, comme tout
visiteur sans compte : 20 requêtes par seconde, rafale de 40, ce qui laisse répondre une salle de cinquante personnes
derrière la même adresse.

### Ce que vaut un million de codes face à un anonyme

Un code n'ouvre toujours qu'une chose : une place dans une salle d'attente, sous un pseudo que l'hôte voit arriver. Il
ne donne ni droit, ni donnée, ni contenu qui ne soit déjà public.

- **Une adresse seule** fait au plus 1 800 essais, plus la rafale, pendant la demi-heure que dure au plus une salle
  d'attente. Elle trouve une salle donnée moins d'une fois sur 500.
- **Toutes les adresses du monde ensemble** ne font pas mieux : au-delà de 600 codes ratés en dix minutes, soit 1 800
  en une demi-heure, le backend ne répond plus aux visiteurs sans compte. Trouver une salle donnée avant qu'elle ne
  ferme : au plus 1 800 chances sur un million, **moins de 0,2 %**. Entrer dans une salle quelconque : 1,8 % s'il y en
  a dix d'ouvertes aux invités, et 30 % dans le pire cas, les 200 parties de l'instance (ADR 0024) toutes en salle
  d'attente, toutes ouvertes aux invités.
- **En pratique** une salle démarre en une ou deux minutes : pendant ce temps-là, 120 à 180 essais, soit moins de 0,02 %
  pour une salle donnée.

Les deux limites sont réglées l'une sur l'autre : au débit que nginx lui laisse, une adresse seule atteint à peine la
réserve commune en dix minutes. Il en faut plusieurs pour fermer la porte aux invités, et ce qu'elles obtiennent est
une gêne, pas un accès : les comptes entrent toujours.

### Ce que le serveur garde

- **En mémoire, le temps de la partie** : le pseudo, la couleur, les réponses, les temps de réponse, l'empreinte du
  jeton. Tout disparaît avec la partie.
- **En base, une ligne par invité dans le résultat d'une partie finie** (`live_game_player`, migration `V39`, colonne
  `guest`) : sa place, ses points, ses bonnes réponses. `display_name` vaut « Invité » ; `user_id` est l'identifiant de
  sa place, tiré pour la partie, qui ne désigne aucun compte et ne se retrouve nulle part ailleurs. Le classement des
  joueurs à compte reste entier.
- **Dans les logs : rien.** Ni jeton, ni pseudo, ni adresse. Le jeton ne passe jamais dans une adresse ; le journal
  d'accès de nginx n'écrit aucun en-tête.
- **`PersonalData`** : un invité n'a rien à exporter ni à effacer. Sa ligne ne porte ni son pseudo, ni rien qui le
  relie à une personne, et l'export comme la suppression partent d'un compte, que cette ligne ne désigne pas.
  `LivePersonalData` ne change pas.
- **Ni XP, ni série, ni FSRS, ni statistique par invité.** `UsageFeature.GUEST_PLAY` compte les places prises sans
  compte dans les parties à code finies sur la période. Ce ne sont pas des comptes : la page « Bêta » en donne le
  nombre, sans part des comptes actifs, et ils n'entrent pas dans les comptes actifs. `CODE_GAME` ne compte que les
  comptes.
- Deux compteurs sur `/q/metrics` : `recallio.live.code.guests.joined` et
  `recallio.live.code.lobbies.left-to-guests`. Un code raté sans compte s'ajoute à
  `recallio.live.code.attempts.failed`.
- La politique de confidentialité gagne une ligne, « Une partie à code jouée en invité », sous « Sans compte ».

### Ce qui change dans le contrat

- `JoinCodeGameRequest.displayName` : obligatoire sans compte.
- La réponse de `/joins` (`JoinedCodeGame`) : les champs de la partie, à plat comme avant, plus `playerId` (la ligne de
  l'appelant parmi les joueurs et au classement ; pour un compte, son identifiant) et `guestToken` (absent avec un
  compte).
- `CodeGameSettings.guestsAllowed`, en lecture comme en écriture ; absent d'une requête, il vaut vrai.
- `LivePlayer.guest` et `LiveStanding.guest`.
- `GET /live-games/{id}` et `POST …/answers` acceptent l'en-tête `X-Guest-Token`.
- Un refus de plus : 429 `live.too-many-guest-attempts` ; et 422 `live.guest-name-invalid`.
- Le WebSocket ne gagne aucun message. Il se ferme en 4410 quand l'hôte ne laisse que des invités dans la salle
  d'attente.

## Conséquences

- **La section 4.5 de `CLAUDE.md` gagne une exception** : une partie à code se cherche, se rejoint et se joue sans
  compte, avec un jeton d'invité.
- **Un seul visiteur décidé, avec plusieurs adresses, peut fermer la porte aux invités** pour dix minutes, en ratant
  600 codes. C'est le prix d'une limite qui ne connaît pas les adresses : elle échoue fermée. Les comptes ne sont pas
  touchés, et `recallio.live.code.attempts.failed` le montre.
- **Qui a le code peut remplir la salle** de faux invités, jusqu'aux 50 places, au débit que nginx lui laisse. Le code
  est l'invitation : la parade de l'hôte est de fermer la partie aux invités, ou d'en ouvrir une autre. Exclure un
  joueur serait une autre décision.
- **Un hôte dont la connexion tombe en salle d'attente, avec seulement des invités, perd sa partie.** Avec un compte
  dans la salle, il perdait déjà son rôle (ADR 0024).
- **Une salle de classe derrière une même adresse** entre par rafale de 30 requêtes, puis une par seconde : chacun en
  fait deux (chercher, rejoindre). Trente personnes qui tapent leur code dans la même minute passent ; au-delà, les
  dernières voient « Trop de demandes » et réessaient. `RATE_LIMIT_CODES` se règle sans reconstruire l'image.
- **Les jetons, comme les parties et les essais ratés, ne survivent pas à un redémarrage**, et devraient passer dans le
  stockage partagé que l'ADR 0021 prévoit si l'application avait plusieurs instances.
- **Le résultat conservé d'une partie à code n'est plus fait que de comptes** : toute requête qui compte des comptes
  dans `live_game_player` écarte les lignes `guest`.
- **Changer les réglages sans dire `guestsAllowed` rouvre la partie aux invités**, comme tout réglage absent reprend
  son défaut (ADR 0080).

### Ce qui attend

- **Les écrans** : rejoindre sans compte (le pseudo, la couleur), la marque « invité » dans la salle et au
  classement, le réglage de l'hôte, la fin de partie d'un invité. Ils garderont le jeton **en mémoire, ou dans
  `sessionStorage`** pour survivre à un rechargement de la page : jamais dans `localStorage`, jamais dans une adresse.
  Un 401 sur la partie veut dire qu'elle n'existe plus pour cet invité.
- **« Garder mon score en créant un compte »**, que la planche `Rejoindre` promet : pas fait. Il faudrait une route
  authentifiée qui reçoit le jeton de l'invité tant que la partie est en mémoire, rattache sa place au compte
  (l'identifiant du joueur dans la partie, puis `user_id`, `display_name` et `guest` dans le résultat s'il est déjà
  écrit), une seule fois, et refuse si le compte a déjà sa place dans la partie. Après les dix minutes où la partie
  finie reste en mémoire, il n'y a plus de jeton à présenter : la ligne « Invité » ne se réclame plus, et c'est voulu.
  Cela demanderait aussi de dire ce que le compte gagne (ni XP ni série aujourd'hui : rien d'autre qu'une ligne dans
  son export).
- **Exclure un joueur** de la salle d'attente, si la bêta montre que des salles sont gênées.
