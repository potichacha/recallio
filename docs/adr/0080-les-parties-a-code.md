# 0080. Les parties à code : une partie live hors d'un groupe, rejointe par six chiffres

- Statut : accepté
- Date : 2026-12-02
- Révise : ADR 0021 (une partie n'appartient plus forcément à un groupe ; une place remplace l'appartenance), ADR 0022
  (le chrono vient des réglages de l'hôte, qui peut passer à la réponse), ADR 0023 (le classement dit aussi ce que
  chacun vient de gagner ; un résultat peut ne pas avoir de groupe), ADR 0024 (une salle d'attente occupée expire, une
  limite de parties par compte, trois métriques de plus)
- Prolonge : ADR 0077 (la refonte « trois portes », étape 7), ADR 0051 et 0063 (tous les formats se corrigent sur leurs
  choix), ADR 0079 (la limite d'essais ratés), ADR 0016 (un secret à usage borné), ADR 0054 (la limite de débit), ADR
  0056 (`PersonalData`), ADR 0074 (la politique de confidentialité), ADR 0076 (`UsageStatistics`), ADR 0001 (monolithe
  modulaire)
- Origine : la refonte « trois portes », étape 7 ; cet ADR couvre le serveur, les écrans viennent dans la PR suivante

## Contexte

Le mode live (ADR 0021 à 0024) se joue dans un groupe : un membre ouvre une partie sur un sujet du groupe, les membres
la rejoignent. La porte « Jouer » de la refonte (ADR 0077) veut une partie que l'on lance avec n'importe qui, comme un
quiz de salle : « une partie à code se joue hors d'un groupe, sur un ou plusieurs sujets, et se rejoint par un code à
six chiffres. Elle reprend le déroulé, le chrono et les points du live ».

Sept planches disent ce que les écrans demanderont au serveur (`docs/maquettes/trois-portes/`) :

- `Partie` : le code, les joueurs présents, les sujets (plusieurs), le nombre de questions (10, 15, 20), le temps par
  question (15, 20, 30 s) ;
- `Rejoindre` : le code, ce qu'il désigne avant de rejoindre (« Partie de Lina · Java et Kubernetes · 3 joueurs »), un
  pseudo, une couleur parmi six ;
- `Live` : la question, le sujet et le thème au-dessus (« Java · Collections »), le score, la place, l'écart avec le
  joueur devant, combien ont répondu ;
- `LiveVerdict` : juste ou faux, les points gagnés et leur détail (« 500 pour la réponse · 420 pour tes 3 secondes »),
  la bonne réponse, combien l'ont trouvée, le classement avec le mouvement de chacun, le temps avant la suite ;
- `Classement` et `Partage` : le podium, « 7 justes sur 10 · 6 s par réponse », les sujets, et « Rejouer avec les mêmes
  joueurs » ;
- `HoteBureau` : un écran projeté, sans choix à cocher, avec « Passer à la réponse ».

Quatre contraintes :

- **pas de groupe** : le module `live` vérifiait l'appartenance au groupe à chaque route. Une partie à code ne doit
  rien demander au module `group` ;
- **un code court est un petit secret** : un million de valeurs se balaient vite si rien ne l'empêche ;
- **les parties de groupe ne bougent pas** : leurs routes, leurs messages et leurs tests restent ;
- **jouer sans compte** (la planche `Rejoindre` l'annonce) contredit la section 4.5 de `CLAUDE.md` : c'est l'étape 8,
  avec son ADR. Cette étape exige un compte, sans fermer la porte.

## Options envisagées

**Où ranger les parties à code** :

- **Un module à part** : une seconde machine à états, un second WebSocket, un second barème. Tout ce que l'ADR 0077
  demande de reprendre serait copié, et divergerait.
- **Un groupe caché par partie** : le module `live` ne changerait pas. Mais un groupe a des membres, des réglages, un
  classement de la semaine et des défis ; chaque partie laisserait un groupe à nettoyer, et `live` continuerait de
  dépendre de `group` pour une partie qui n'en a pas.
- **Étendre le module `live`** (retenu) : la partie (`LiveGame`) devient de l'une de deux sortes. Le déroulé, le chrono,
  les points, la diffusion et les réveils sont les mêmes ; seuls changent l'entrée (un code au lieu d'un groupe) et le
  droit de voir la partie (une place au lieu d'une appartenance).

**Où porter le code pour rejoindre** :

- **Dans l'adresse du WebSocket** (`/api/v1/live/by-code/483921`) : un seul aller-retour. Mais le code passerait dans
  les journaux du serveur web, le pseudo et la couleur n'auraient pas de place, et un joueur déconnecté en pleine
  partie ne pourrait pas revenir, son code ne valant plus.
- **Dans le corps d'une requête REST, qui donne une place** (retenu) : `POST /api/v1/code-games/joins` rend
  l'identifiant de la partie. On la suit ensuite par cet identifiant, comme une partie de groupe, et l'on s'y
  reconnecte à tout moment : la place reste.

**Où garder les essais ratés** :

- **En base**, comme les codes d'accès (ADR 0079) : commun à plusieurs instances, et durable. Mais les parties et
  leurs codes vivent en mémoire (ADR 0021) : un redémarrage ferme toutes les salles, il n'y a alors plus rien à
  deviner. Et ce serait une donnée personnelle de plus à exporter, à effacer et à déclarer.
- **En mémoire, par compte** (retenu) : même durée de vie que ce qu'ils protègent. Le jour où les parties passeront
  dans un stockage partagé (ADR 0021), les essais y passeront avec elles.

**Le statut d'un code qui ne mène nulle part** :

- **422**, comme un code d'accès invalide (ADR 0079).
- **404** (retenu) : le code désigne une ressource, la salle d'attente, et elle n'existe pas. C'est aussi ce que reçoit
  qui demande une partie qu'il ne peut pas voir.

**L'hôte** :

- **Il joue toujours**, comme dans un groupe : la planche `HoteBureau` n'aurait pas de sens dans une salle où un écran
  est projeté pour tous.
- **Il ne joue jamais**, comme dans les quiz de salle : deux amis ne pourraient pas jouer l'un contre l'autre.
- **Il choisit** (retenu) : il joue par défaut ; il peut présenter la partie sans y répondre.

**Les sujets en brouillon** :

- **Ceux que l'hôte peut voir** : un admin ouvrirait une partie sur un brouillon, et ceux qui la rejoignent liraient
  un contenu réservé aux admins (section 2.5).
- **Les sujets publiés seulement** (retenu), pour tout le monde.

## Décision

### Une partie, deux sortes

`LiveGame` porte soit un groupe, soit un code. Une partie à code a en plus :

- ses **réglages** (`CodeGameSettings`), que l'hôte change tant qu'elle est en salle d'attente ;
- des **places** : qui a donné le bon code en a une, avec son pseudo et sa couleur, et la garde jusqu'à la fin. Une
  place n'est pas une connexion : on peut se déconnecter et revenir ;
- la **partie suivante**, si l'hôte a choisi de rejouer.

Le droit de voir une partie (`LiveGameService.visibleGame`) devient : être membre de son groupe, **ou** y avoir sa
place. Dans les deux cas, qui ne l'a pas reçoit 404 (et 4404 sur le WebSocket), sans savoir si la partie existe. Une
partie à code ne consulte jamais le module `group` ; un test le vérifie avec des ports qui échouent s'ils sont appelés.

`CodeGameService` ouvre, trouve, rejoint, règle et rejoue. `LiveGameService` garde ce qui est commun : suivre,
démarrer, répondre, passer à la réponse, les réveils et les échéances. Le module `live` dépend toujours de `group`,
pour les parties de groupe, de `content` et de `user` ; ses frontières ne changent pas.

### Les réglages

| Réglage | Bornes | Défaut | Ce que la planche propose |
|---|---|---|---|
| `subjects` | 1 à 5 sujets publiés, sans doublon | obligatoire | des pastilles |
| `questionCount` | 5 à 20 | 10 | 10, 15, 20 |
| `questionSeconds` | 10 à 60 | 20 | 15, 20, 30 |
| `hostPlays` | vrai ou faux | vrai | (l'écran de l'hôte) |

Les bornes sont validées par Bean Validation sur la requête, et de nouveau par le domaine. La planche ne règle ni le
niveau ni les formats : ils n'existent donc pas. Le temps de lire la correction reste celui du live
(`recallio.live.reveal-seconds`, 5 s).

Si les sujets comptent moins de questions à choix que demandé, la partie en pose autant qu'ils en ont ; en dessous de
trois (`recallio.live.min-questions`), le départ est refusé (422 `live.not-enough-questions`), comme pour un groupe.

### Le code

- **Six chiffres tirés par `SecureRandom`**, uniformément parmi un million, zéros de tête compris.
- **Unique parmi les salles d'attente** : l'enregistrement de la partie sous son code est atomique
  (`computeIfAbsent`). Si le code est pris, on en tire un autre, vingt fois au plus.
- **Il cesse de valoir quand la partie démarre**, quand elle ferme, ou quand sa salle d'attente expire. Il retourne
  alors au tirage. La partie ne le rend plus dans son état une fois démarrée.
- **La saisie est normalisée** : les espaces et les tirets ne comptent pas (la planche l'écrit « 483 921 »).
- **Jamais dans une adresse** : il voyage dans le corps de la requête, donc dans aucun journal.

### Pourquoi un million de valeurs suffit

Un code n'ouvre qu'une chose : une place dans une salle d'attente, où l'hôte et les joueurs voient arriver chaque
pseudo. Il ne donne ni droit, ni donnée, ni contenu qui ne soit déjà public. Trois choses bornent ce que vaut un essai
au hasard :

- **la durée de vie** : une salle d'attente ferme au plus tard 30 minutes après son ouverture, et le plus souvent en
  une ou deux, quand l'hôte démarre ;
- **le nombre de salles** : 200 parties au plus en mémoire (ADR 0024), toutes sortes et toutes étapes confondues. Un
  essai au hasard tombe sur une salle ouverte au mieux 2 fois sur 10 000 ; viser une salle précise, une fois sur un
  million ;
- **la limite d'essais** : **10 codes ratés par compte en 10 minutes**, puis un 429, **même avec le bon code**, jusqu'à
  la fin de la fenêtre. À ce rythme, soit 30 essais en une demi-heure, un compte a moins d'une chance sur 30 000 de
  trouver une salle donnée avant qu'elle ne ferme, et moins d'une sur 100 d'entrer dans une salle quelconque, même
  quand l'instance est pleine.

La fenêtre est de dix minutes, non d'une heure comme pour les codes d'accès (ADR 0079) : on tape ce code dans une
pièce, avec l'hôte à côté, et une heure d'attente gâcherait la partie.

Les deux routes qui lisent un code (`/lookups` et `/joins`) comptent leurs essais ratés ensemble. Un code inconnu, mal
formé, expiré ou d'une partie déjà commencée reçoit **la même réponse**, 404 `live.game-code-unknown`, avec le même
message. Seule une partie **complète** répond autrement (409 `live.game-full`) : il faut bien dire au joueur pourquoi
il n'entre pas, et cela ne révèle que l'existence d'une salle où il n'entrera pas.

Créer des comptes à la chaîne multiplie les essais ; la création de compte passe par Keycloak, qui a ses propres
protections, et le gain reste une place dans le quiz d'inconnus. La limite de débit de nginx (ADR 0054) ne compte que
les requêtes sans compte : elle n'est pas modifiée à cette étape.

### L'hôte

- **Il joue ou il présente**, au choix (`hostPlays`), et peut changer d'avis en salle d'attente ; ses connexions le
  suivent. Les planches montrent les deux : sur `Partie` et `Classement`, l'hôte est un joueur ; `HoteBureau` est un
  écran qui ne répond pas.
- **Un hôte qui présente** n'est ni dans les joueurs, ni au classement, ni attendu pour la correction anticipée. Il ne
  peut pas démarrer une partie que personne n'a rejointe (409 `live.no-players`), ni répondre (409
  `live.not-in-game`).
- **L'écran de l'hôte n'est pas un rôle** : tout ce qu'il montre est dans l'état diffusé à tous. Un hôte qui joue sur
  son téléphone peut ouvrir le même écran sur un ordinateur, avec le même compte : c'est une connexion de plus.
- **« Passer à la réponse »** : `POST /api/v1/live-games/{id}/reveal`, pour l'hôte, pendant une question. Qui n'a pas
  répondu ne marque rien. Elle vaut aussi pour une partie de groupe.
- **Son départ** suit l'ADR 0024 : en salle d'attente, le rôle passe au joueur présent arrivé le plus tôt, qui joue
  alors ; une fois la partie démarrée, rien ne change, le serveur seul la fait avancer.

### Les routes

Toutes demandent un JWT. Les erreurs sont des Problem Details.

| Route | Ce qu'elle fait | Refus |
|---|---|---|
| `POST /api/v1/code-games` | ouvre une partie : `settings`, et le pseudo et la couleur de l'hôte (facultatifs) ; 201, l'état de la partie avec son code | 400 hors bornes ; 422 `live.subject-not-available` ; 409 `live.too-many-hosted-games`, `live.too-many-games` |
| `POST /api/v1/code-games/lookups` | ce que le code désigne : `hostName`, `subjects`, `playerCount` | 404 `live.game-code-unknown` ; 429 `live.too-many-code-attempts` |
| `POST /api/v1/code-games/joins` | donne une place : `code`, `displayName` et `color` (facultatifs) ; la refaire met à jour le pseudo et la couleur | les mêmes, et 409 `live.game-full` |
| `PUT /api/v1/live-games/{id}/settings` | l'hôte change les réglages, en salle d'attente | 403 `live.host-only` ; 409 `live.already-started` ; 422 `live.subject-not-available`, `live.not-a-code-game` |
| `POST /api/v1/live-games/{id}/reveal` | l'hôte passe à la réponse | 403 `live.host-only` ; 409 `live.round-closed` |
| `POST /api/v1/live-games/{id}/rematch` | l'hôte d'une partie finie en ouvre une autre ; 201 | 403 `live.host-only` ; 409 `live.game-not-finished` ; 422 `live.not-a-code-game` |

`GET /api/v1/live-games/{id}`, `POST …/start` et `POST …/answers` existaient : ils servent aux deux sortes de partie.
Un pseudo absent est le nom du profil ; une couleur absente, `VIOLET`. Les six couleurs de la planche sont une liste
fermée (`VIOLET`, `GREEN`, `BLUE`, `ORANGE`, `RED`, `NIGHT`) : le serveur ne garde pas une couleur libre.

### Le WebSocket

Le même, `/api/v1/live/{gameId}`, et son seul message : `{"type": "game", "game": {…}}`, l'état complet de la partie,
à chaque changement, à toutes ses connexions. Le client n'envoie rien. Les messages restent un seul type : il n'y a
toujours pas de hiérarchie à sceller. Une fermeture de plus : **4410**, quand une salle d'attente à code expire.

Ce que l'état gagne, pour les deux sortes de partie quand cela a un sens :

| Champ | Pour quel écran |
|---|---|
| `groupId` devient facultatif ; `subjects`, `code`, `settings`, `rematchGameId` | `Partie`, `Classement`, `Partage` |
| `players[].color`, `standings[].color` | les pastilles |
| `round.subject`, `round.topic` | « Java · Collections » |
| `standings[].lastSpeedPoints`, `lastAnswerMs` | « 500 pour la réponse · 420 pour tes 3 secondes » |
| `standings[].previousRank` | le mouvement au classement (+ 1, − 1, =) |
| `standings[].averageAnswerMs` | « 6 s par réponse » |
| `round.reveal.choiceCounts` | la répartition des réponses, sur l'écran de l'hôte |

**Un seul état pour tous**, comme avant : pas de message propre à un joueur. Tout ce que l'écran d'un joueur montre de
lui se lit sur sa ligne du classement : juste ou faux (`lastPoints`), sa place, l'écart avec le joueur devant (la
différence de deux scores). Rien de tout cela ne sort avant la correction : pendant le chrono, le classement s'arrête
à la question précédente (ADR 0023), et la répartition des réponses n'est rendue qu'avec la correction.

Les planches ne montrent pas de série de bonnes réponses : le serveur n'en calcule pas.

### Les questions

`LiveSeriesDraw`, dans le domaine : des cartes à choix des sujets de la partie (ADR 0051, 0063), sans exercice de
code.

- **Les sujets passent à tour de rôle** : chacun donne autant de questions que les autres, à une près, tant qu'il lui
  en reste. Deux questions de suite ne viennent pas du même sujet, sauf quand il n'en reste qu'un.
- **Une carte par notion** tant que le sujet a des notions neuves ; ensuite seulement une deuxième carte d'une notion
  déjà posée.

Le tirage d'une partie de groupe ne change pas.

### La fin

- **Le classement** est celui de l'état de la partie, qui reste en mémoire dix minutes après la fin (ADR 0024) : c'est
  de lui que l'écran tire le podium, le temps moyen et l'image à partager, dessinée par le navigateur (ADR 0045).
- **« Rejouer avec les mêmes joueurs »** : l'hôte ouvre une partie aux mêmes réglages, avec un nouveau code, où chaque
  joueur de la première a déjà sa place. La partie finie désigne la suivante (`rematchGameId`), diffusée à ses
  connexions : chacun y entre par son identifiant, sans code. Un second appel rend la même partie.
- **Le résultat est conservé** dans les tables du live (ADR 0023). Migration `V37` : `live_game.group_id` devient
  facultatif, c'est ce qui distingue une partie à code ; `subject_slugs` porte tous les sujets, `subject_slug` garde le
  premier, que la version précédente du code écrit et lit encore.
- **Rien d'autre n'est écrit** : ni FSRS, ni le journal de révision, ni l'XP, ni la série.

Aucune route ne relit les résultats des parties à code : aucune planche ne les montre. Ils servent à l'export des
données et à la page « Bêta ».

### Robustesse et limites

Sur le patron de l'ADR 0024, avec le minuteur existant :

| Cas | Ce qui se passe |
|---|---|
| une salle que personne n'a rejointe | fermée cinq minutes après son ouverture (inchangé) |
| **une salle occupée qui ne démarre pas** | fermée **30 minutes** après son ouverture ; ses connexions sont fermées (4410) |
| le dernier connecté s'en va | la partie ferme aussitôt (inchangé) |
| une partie finie | oubliée dix minutes après (inchangé) |
| une déconnexion | la place reste ; on revient par l'identifiant de la partie, où elle en est |
| **par compte** | **3 parties à code non finies** à la fois (`recallio.live.code-games.max-hosted-per-account`) |
| par partie | 50 places (comme les 50 joueurs de l'ADR 0021) |
| par instance | 200 parties en mémoire, toutes sortes confondues (inchangé) |

Trois compteurs s'ajoutent sur `/q/metrics` : `recallio.live.code.games.opened`,
`recallio.live.code.attempts.failed` (une hausse brusque est un essai en force) et
`recallio.live.code.lobbies.expired`. Les parties démarrées, finies et les réponses comptent déjà les deux sortes.

### Données personnelles, statistiques

- **Rien de plus en base** que le résultat d'une partie, déjà couvert par `LivePersonalData` : exporté avec le compte,
  et le pseudo remplacé par « Compte supprimé » à sa suppression. Le pseudo choisi pour la partie est celui qui est
  gardé.
- **Le reste vit en mémoire**, le temps de la partie : le code, les places, la couleur, les temps de réponse, les
  essais ratés.
- `UsageFeature.CODE_GAME` : les comptes qui ont fini une partie à code sur la période. `LIVE_GAME` ne compte plus que
  les parties de groupe.
- La politique de confidentialité gagne une ligne, « Les parties à code » (ADR 0074).

## Conséquences

- **Un compte bloqué attend dix minutes au plus**, même avec le bon code. Le message le lui dit.
- **Les essais ratés et les places ne survivent pas à un redémarrage**, comme les parties. Avec plusieurs instances,
  ils devraient passer dans le stockage partagé que l'ADR 0021 prévoit pour les parties.
- **Un compte supprimé garde sa place en mémoire** jusqu'à la fin de la partie en cours, dix minutes au plus après
  elle : son identifiant n'existe plus, personne ne peut s'en servir.
- **La planche `HoteBureau` affiche le code pendant une question** : il ne vaut plus à ce moment-là. L'écran de l'hôte
  ne le montrera qu'en salle d'attente. Laisser entrer en cours de partie serait une autre décision.
- **Le classement diffusé grossit** : cinq champs de plus par joueur, envoyés à chaque changement. À 50 joueurs, un
  message reste de quelques kilo-octets ; le test de charge du live (100 connexions) passe sans changement.
- **`LiveGameService` et `CodeGameService` se partagent une partie** : le second appelle le premier pour diffuser un
  changement et programmer une échéance. Un seul sens, dans la même couche.
- **Un admin ne peut pas essayer un brouillon en partie à code.** Il le relit dans les autres modes.

### Ce qui attend

- **Les écrans** : créer, rejoindre, la question, l'après-réponse, le classement, l'image à partager, l'écran de
  l'hôte. Le client généré porte déjà les routes.
- **Jouer sans compte** (étape 8), avec son ADR, qui révisera la section 4.5 de `CLAUDE.md`. Il lui faudra :
  - une **identité d'invité** : un jeton rendu par `/joins`, valable pour une seule partie, porté comme le JWT dans le
    sous-protocole du WebSocket ; les routes de jeu et le WebSocket, aujourd'hui `@Authenticated`, devront l'accepter ;
  - une **place sans compte** : `LiveGame` désigne déjà ses joueurs par un identifiant opaque, qui pourra être celui
    de l'invité. `live_game_player.user_id` ne désignerait alors plus toujours un compte ;
  - une **limite d'essais par adresse**, dans nginx (ADR 0054), puisque la limite par compte ne vaudra plus rien pour
    un invité ; et sans doute un pseudo obligatoire, faute de profil ;
  - de quoi **garder son score en créant un compte après la partie**, comme la planche `Rejoindre` le promet ;
  - une ligne dans la politique de confidentialité.
