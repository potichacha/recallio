# 0081. Les amis : un lien d'invitation, la série à deux, la quête à deux et la ligue de la semaine

- Statut : accepté
- Date : 2026-12-02
- Prolonge : ADR 0077 (la refonte « trois portes », étape 10 : « Les amis » et « La ligue de la semaine »), ADR 0016
  (un secret à usage borné), ADR 0079 (seule l'empreinte d'un secret est gardée ; la limite d'essais ratés), ADR 0018
  (la semaine du classement, la régularité d'abord), ADR 0036 (le gel de streak), ADR 0040 (les quêtes, jamais la
  vitesse), ADR 0035 (le registre de l'XP), ADR 0043 (le profil public, privé par défaut), ADR 0056 (`PersonalData`),
  ADR 0070 (rien de secret ni de personnel dans les logs), ADR 0074 (la politique de confidentialité dit ce que le code
  garde), ADR 0076 (`UsageStatistics`), ADR 0001 (monolithe modulaire), ADR 0008 (UUID v7)
- Origine : la refonte « trois portes », étape 10 ; cet ADR couvre le serveur, les écrans viennent dans la PR suivante

## Contexte

L'ADR 0077 annonce les amis en deux règles : ce sont des données personnelles, dont le module répond par
`PersonalData`, le profil restant privé par défaut ; et la ligue de la semaine classe sur la régularité, jamais sur le
volume.

La planche `Amis.dc.html` dit ce que l'écran demandera au serveur :

- « Inviter » ;
- la **série à deux** : « 6 jours avec Lina », et « Lina a fini sa leçon. À toi ! » ;
- la **quête à deux** : « Avec Hugo : finir 30 leçons cette semaine », 18 / 30, « Encore 3 jours » ;
- la **ligue de la semaine** : « Jours tenus », les amis et soi, classés, chacun avec ses sept jours ;
- « Seuls tes amis te voient ici. Ton profil reste privé tant que tu ne l'ouvres pas. »

Les groupes existent (ADR 0015) : on y entre par un lien, on y révise les mêmes sujets, on y a un classement. Un ami
n'est pas un membre de groupe : c'est une relation entre deux comptes, sans sujets ni réglages.

Cinq contraintes :

- **personne n'est trouvable** : pas de recherche par nom ou par e-mail, pas d'annuaire. Le public a souvent un
  employeur, qu'il ne tient pas à informer de sa préparation d'entretien ;
- **un ami voit le moins possible** : son nom affiché et de quoi tenir la série, la quête et la ligue ;
- **la régularité avant le score** (`CLAUDE.md`, section 2.4) : ni la ligue ni la série ne doivent récompenser le
  volume ;
- **pas de cycle entre modules** (ADR 0001) : les jours tenus sont à `gamification`, les leçons à `review`, les noms à
  `user` ; aucun ne doit dépendre des amis, et les amis ne lisent aucune de leurs tables ;
- **rien ne tourne la nuit** : l'application n'a pas de tâche planifiée pour ses règles métier (le streak, le droit
  « Plus », les quêtes se lisent à la demande).

## Options envisagées

**Comment on devient amis** :

- **Une recherche par nom ou par adresse**, puis une demande : c'est un annuaire, que le contexte interdit.
- **Un code court**, comme une partie (ADR 0080) : il se dicte, mais il se devine, et il faudrait le faire expirer en
  minutes.
- **Un lien d'invitation** (retenu) : un jeton tiré au hasard, impossible à deviner, qu'on envoie par le canal qu'on
  veut. C'est le geste des groupes (ADR 0016).

**Ce que la base garde du jeton** :

- **Le jeton en clair**, comme l'ADR 0016 : l'écran pourrait réafficher le lien. Mais l'ADR 0016 annonçait de revoir ce
  choix pour un secret qui ouvre davantage : celui-ci ouvre une relation avec une personne, et montre son nom.
- **Son empreinte SHA-256** (retenu), comme un code d'accès (ADR 0079) : 192 bits tirés au hasard, rien à deviner, une
  empreinte rapide et sans sel suffit et sert d'index. Une fuite de la base, ou d'une sauvegarde, ne donne aucun lien.

**Combien de liens par compte** :

- **Un lien par personne invitée**, à usage unique : il faudrait les lister, les nommer et les révoquer un par un.
- **Plusieurs liens en même temps**, chacun avec son expiration : « révoquer mon lien » ne voudrait plus rien dire.
- **Un seul lien à la fois, que plusieurs personnes peuvent ouvrir** (retenu) : une ligne par compte, que le suivant
  remplace. Son usage est borné par son expiration et par le nombre maximal d'amis.

**Ce qui désigne un ami dans l'API** :

- **L'identifiant de son compte** : il sortirait dans chaque réponse, et servirait de clé ailleurs.
- **L'identifiant de l'amitié** (retenu) : le même pour les deux amis. L'identifiant d'un compte ne sort pas.

**La série à deux : gardée ou calculée** :

- **Un compteur par paire**, mis à jour à chaque journée tenue : il faudrait le remettre à zéro quand un jour est
  manqué, donc une tâche de nuit, par fuseau.
- **Calculée à la lecture** (retenu), comme le streak (ADR 0036) : à partir des jours tenus de chacun. Rien à garder,
  rien à remettre à zéro, et la règle se teste en Java pur.

**Une série, ou une par ami** :

- **Une seule série, avec un ami choisi** : la planche n'en montre qu'une. Mais il faudrait choisir, changer, et dire
  ce que devient la série quand on change.
- **Une par ami** (retenu) : calculée, elle ne coûte rien. La liste des amis les rend toutes, la plus longue d'abord ;
  l'écran met la première en avant.

**Le gel de streak dans la série à deux** :

- **Il compte comme un jour tenu** : la série à deux dirait « 6 jours » quand l'un des deux n'a rien fait un jour.
- **Il ne casse pas la série, sans compter** : il faudrait lire les gels des deux, et une règle de plus à expliquer.
- **Il ne compte pas** (retenu) : la série à deux ne connaît que les jours vraiment tenus par les deux. Le gel protège
  la série de celui qui l'a gagné ; il ne dit rien de ce que deux amis ont fait ensemble.

**Ce que mesure une quête à deux** :

- **Un objectif libre**, écrit par celui qui propose : rien ne saurait le mesurer.
- **Un petit catalogue** (retenu), sur ce que l'application mesure déjà (ADR 0040) : des leçons, des cartes, des jours
  tenus. Aucun ne dépend du temps passé sur une carte.

**Où garder la progression d'une quête** :

- **Un compteur par joueur**, avancé par des événements, comme `quest_progress` (ADR 0040) : ce qui a été fait avant
  l'acceptation ne compterait pas, et une table de plus porterait de l'activité.
- **Relue dans l'activité de la semaine** (retenu) : la part de chacun est une somme sur sa semaine, lue auprès du
  module qui la détient. Seule la quête est gardée.

**Combien de quêtes à la fois** :

- **Une par ami** : avec cinquante amis, la même leçon avancerait cinquante quêtes, et rapporterait cinquante fois.
- **Une seule par compte et par semaine** (retenu).

**Le classement de la ligue** :

- **Comme le classement d'un groupe** (ADR 0018) : les jours, puis l'XP, puis les cartes. L'ADR 0077 l'écarte : jamais
  sur le volume.
- **Les jours tenus seulement** (retenu), les ex æquo partageant leur rang.

## Décision

### Le module `friend`

Un module simple : des records dans le domaine, des requêtes natives dans l'infrastructure, pas d'entité JPA
(`CLAUDE.md`, section 4.3). Il n'a pas d'API publique : aucun module ne dépend de lui. Il dépend de `user` (les noms, les
fuseaux), de `gamification` (les jours tenus, l'XP), de `review` (les leçons, et ses événements) et de `platform`.

Trois modules lui ouvrent une interface dans leur package racine :

| Interface | Ce qu'elle rend |
|---|---|
| `gamification.DailyActivities` | les jours actifs de plusieurs comptes sur une période : le jour, les cartes révisées, l'objectif atteint |
| `gamification.DuoQuestRewards` | écrit l'XP d'une quête à deux dans le registre (ADR 0035), une fois par compte et par semaine |
| `review.TourLessons` | les notions du Tour qu'un compte a validées entre deux instants |

Les noms et les fuseaux viennent de `user.UserDirectory`, qui existait.

### Le lien d'invitation

- **Un jeton de 24 octets tirés par `SecureRandom`** (192 bits), en base64url : 32 caractères.
- **Seule son empreinte SHA-256 est gardée** (`friend_invitation.token_hash`, unique). Le jeton n'est rendu qu'une fois,
  par la route qui crée le lien : aucune autre ne le connaît.
- **Un lien par compte** (`friend_invitation.user_id` est la clé primaire), valable **7 jours**. En créer un autre le
  remplace : l'ancien ne marche plus. Le révoquer efface la ligne.
- **Plusieurs personnes peuvent l'ouvrir** jusqu'à son expiration : on l'envoie à un groupe d'amis en une fois.
- **Jamais dans une adresse du serveur ni dans un log** : le jeton voyage dans le corps des requêtes ; `FriendInvitationToken`
  et les DTO qui le portent masquent leur `toString()` ; les logs nomment l'amitié, jamais un compte ni un nom.

| Route | Ce qu'elle fait |
|---|---|
| `GET /api/v1/me/friend-invitation` | `active`, et `expiresAt` si un lien marche ; jamais le jeton |
| `POST /api/v1/me/friend-invitation` | crée le lien, ou remplace le précédent : **201**, `token` et `expiresAt` |
| `DELETE /api/v1/me/friend-invitation` | le révoque : **204**, même sans lien |
| `POST /api/v1/me/friend-invitation/checks` | avec `token` : `inviterName` et `alreadyFriends`, sans rien accepter |
| `POST /api/v1/me/friends` | avec `token` : accepte. **201** et l'ami ; **200** s'ils l'étaient déjà |

Qui ouvre un lien voit **le nom affiché** de celui qui invite, rien d'autre. L'amitié est réciproque dès
l'acceptation : celui qui invite a déjà consenti en envoyant son lien.

| Cas | Réponse |
|---|---|
| le lien marche | 200 (vérification), 201 (acceptation) |
| déjà amis | 200 : sans effet |
| inconnu, mal formé, expiré, révoqué, remplacé | **422** `friend.invitation-invalid`, le même corps dans tous les cas |
| son propre lien | **409** `friend.own-invitation` |
| l'utilisateur a déjà 50 amis | **409** `friend.too-many-friends` |
| celui qui invite a déjà 50 amis | **409** `friend.inviter-has-too-many-friends` |
| trop de liens ratés | **429** `friend.too-many-invitation-attempts` |

Le 409 du propre lien ne révèle rien : seul celui qui l'a créé le reçoit.

**Contre l'essai à la chaîne** : `friend_invitation_attempt (user_id, window_started_at, failures)`, sur le patron de
l'ADR 0079. **10 liens ratés par heure** et par compte ; au-delà, toute tentative est refusée jusqu'à la fin de la
fenêtre, même avec un lien valide. 192 bits ne se devinent pas : la limite est là pour qu'un compte ne martèle pas la
route, et parce que la vérification, comme l'acceptation, dit un nom.

**La concurrence** : la ligne du lien est verrouillée (`for update`) le temps d'une acceptation. Deux personnes qui
ouvrent le même lien passent l'une après l'autre, et la limite d'amis de celui qui invite n'est pas dépassée. Deux
comptes qui s'acceptent l'un l'autre au même instant : la clé primaire n'en laisse passer qu'une, l'autre requête rend
l'amitié de la première.

### L'amitié

`friendship (id, created_at)` et `friendship_member (friendship_id, user_id, friend_id)`, une ligne par côté : lire les
amis d'un compte ne cherche que dans une colonne, et `user_id` met la table sous le garde-fou de l'ADR 0056.

- **50 amis au plus** (`Friendship.MAX_FRIENDS`). La liste n'est donc pas paginée : elle est bornée par construction.
- `GET /api/v1/me/friends` rend les amis, `weekStart`, `weekEnd` et `maxFriends`.
- `DELETE /api/v1/me/friends/{friendshipId}` retire l'ami : **204**. L'amitié cesse pour les deux, sans prévenir
  l'autre, et leurs quêtes à deux partent avec elle. Une amitié inconnue, ou qui n'est pas la sienne : **404**
  `friend.not-found`.

### Ce qu'un ami voit

Son **nom affiché**, ses **jours tenus de la semaine**, la **série à deux**, s'il a tenu son jour, et, dans une quête à
deux acceptée, **sa part**. Rien d'autre : ni ses sujets, ni son XP, ni ses cartes, ni son fuseau, ni l'identifiant de
son compte, ni son profil public, qui reste privé tant qu'il ne l'ouvre pas (ADR 0043). Le nombre de cartes révisées
n'est rendu que comme part d'une quête « cartes », que les deux ont acceptée.

Qui n'est pas un ami ne lit rien : il n'existe aucune route qui prenne l'identifiant d'un compte.

### La série à deux

**Une par ami, calculée à la lecture** (`DuoStreak`, en Java pur) : les jours consécutifs du calendrier que les deux ont
tenus, chacun dans son fuseau, d'après `daily_activity.goal_reached`.

- Un jour **compte** quand il est tenu par les deux.
- Un jour que l'un n'a pas tenu **casse** la série dès qu'il est fini pour lui.
- Un jour **pas encore fini** pour celui qui ne l'a pas tenu (son aujourd'hui, ou son demain quand son ami vit plus à
  l'est) ne compte pas et ne casse rien : la série d'hier tient jusqu'à minuit, comme le streak.
- **Un gel de streak n'y compte pas** : un jour couvert par un gel n'est pas un jour tenu, et la série à deux repart de
  zéro. Chacun garde sa série personnelle et ses gels (ADR 0036), inchangés.

La liste rend, pour chaque ami, `duoStreak.days`, `meDoneToday` et `friendDoneToday` : de quoi écrire « Lina a fini sa
leçon. À toi ! ». Les amis sont rendus la plus longue série d'abord, puis par nom.

La lecture remonte sur **730 jours** : une série plus longue s'afficherait à cette longueur.

### La quête à deux

`duo_quest (id, friendship_id, proposer_id, partner_id, kind, week_start, proposed_at, accepted_at, completed_at)` et
`duo_quest_member (quest_id, user_id, week_start)`, dont la clé primaire `(user_id, week_start)` fait la règle : **un
compte n'a qu'une quête à deux par semaine**.

| Quête | Ce que les deux additionnent dans la semaine | Objectif | XP, à chacun |
|---|---|---|---|
| `LESSONS` | les leçons terminées : des notions validées dans le Tour pour la première fois | 12 | 80 |
| `REVIEWS` | les cartes révisées, quelle que soit la réponse | 150 | 80 |
| `HELD_DAYS` | les jours tenus, sur les quatorze qu'ils ont à eux deux | 10 | 100 |

- **L'un des deux la propose**, pour sa semaine en cours (du lundi au dimanche, la semaine de l'ADR 0018), en
  choisissant un ami et une quête du catalogue. Il est engagé dès sa proposition : il n'en propose pas une seconde.
- **L'autre l'accepte** (`PUT …/acceptance`), ce qui l'engage à son tour, ou la refuse (`DELETE`). Il peut recevoir
  plusieurs propositions ; il n'en accepte qu'une. Une proposition dont la semaine est finie ne s'accepte plus.
- **La progression est relue, pas gardée** : la part de chacun est ce qu'il a fait dans la semaine de la quête, dans
  son fuseau, **depuis le lundi**, même avant la proposition. Rien n'est lu de l'ami tant qu'il n'a pas accepté : une
  quête proposée n'a pas de progression.
- **Elle se termine** dès que les deux parts atteignent l'objectif : à l'acceptation si c'est déjà le cas, sinon à la
  révision ou à la leçon qui le fait atteindre. Le module observe `review.CardReviewed` (après `gamification`, dont il
  lit le compte du jour) et `review.TourNotionValidated`, dans leur transaction.
- **Elle rapporte son XP une fois, à chacun**, par le registre existant (`gamification.DuoQuestRewards`, raison
  `QUEST`, sans sujet). La source de l'entrée ne porte que le compte et la semaine : même en abandonnant une quête pour
  en finir une autre, un compte ne reçoit l'XP d'une quête à deux qu'une fois par semaine.
- **L'un ou l'autre peut l'abandonner** en cours de semaine (`DELETE`) : elle est effacée pour les deux, qui sont libres
  d'en commencer une autre. Terminée, elle reste jusqu'à la fin de la semaine (**409** `friend.duo-quest-completed`).
- **Si l'amitié cesse**, la quête part avec elle, terminée ou non (`ON DELETE CASCADE`). L'XP déjà gagnée reste : le
  registre ne se modifie pas.

| Route | Ce qu'elle fait |
|---|---|
| `GET /api/v1/me/duo-quests` | `quest` (la sienne, absente s'il n'en a pas), `proposals` (celles qu'il a reçues), `kinds` (le catalogue), `weekStart`, `weekEnd` |
| `POST /api/v1/me/duo-quests` | avec `friendshipId` et `kind` : **201**, la quête proposée |
| `PUT /api/v1/me/duo-quests/{id}/acceptance` | accepte : **200** ; sans effet si elle l'est déjà |
| `DELETE /api/v1/me/duo-quests/{id}` | annule, refuse ou abandonne : **204** |

Une quête rend `status` (`PROPOSED`, `ACTIVE`, `COMPLETED`), `proposedByMe`, `friendName`, `target`, `xp`, `daysLeft`
(aujourd'hui compris), et, une fois acceptée, `progress` (plafonnée à l'objectif), `myPart` et `friendPart`.

| Cas | Réponse |
|---|---|
| amitié inconnue, ou qui n'est pas la sienne | **404** `friend.not-found` |
| quête inconnue, qui n'est pas la sienne, ou qu'on n'a pas à accepter | **404** `friend.duo-quest-not-found` |
| déjà engagé dans une quête cette semaine-là | **409** `friend.duo-quest-already-running` |
| sa semaine est finie | **409** `friend.duo-quest-over` |
| abandonner une quête terminée | **409** `friend.duo-quest-completed` |

### La ligue de la semaine

`GET /api/v1/me/friends/league` : l'utilisateur et ses amis, sur la semaine en cours de celui qui consulte, classés sur
leurs **jours tenus** (de 0 à 7), et sur rien d'autre. Chaque ligne rend `rank`, `displayName`, `me`, `friendshipId`
(absent pour soi), `heldDays` et `week`, sept booléens du lundi au dimanche.

- **Égalités** : deux joueurs au même nombre de jours **partagent leur rang** (1, 2, 3, 3, 5), comme dans l'ADR 0018.
  Ni l'XP ni le nombre de cartes ne départagent. Entre ex æquo, les lignes sont dans l'ordre des noms, qui ne dit rien
  de qui a fait le plus.
- **Les jours de chacun sont ses jours locaux**, comme dans l'ADR 0018 : le lundi de la ligue est un jour du calendrier,
  que chacun vit dans son fuseau.
- **Ni promotion, ni relégation, ni historique** : la ligue se relit chaque semaine. Ce n'est pas le classé (étape 14).
- **Sans ami, aucune ligne** : une ligue d'un seul joueur n'en est pas une, et l'écran dit d'inviter quelqu'un.

### Données personnelles, statistiques

- `FriendPersonalData` exporte les amitiés (leur identifiant et leur date, **pas l'identifiant de l'ami**), le lien
  d'invitation (ses dates, jamais l'empreinte du jeton), les essais ratés, les quêtes à deux et les engagements. À la
  suppression du compte, **tout part, et l'amitié disparaît aussi chez l'autre**, avec leurs quêtes : il n'y reste ni
  nom, ni identifiant. L'XP qu'une quête a rapportée à l'ami reste dans son registre.
- `UsageFeature.FRIENDS` (les comptes qui ont au moins un ami à ce jour) et `UsageFeature.DUO_QUEST` (ceux d'une quête
  acceptée sur la période) sur la page « Bêta » (ADR 0076).
- La politique de confidentialité gagne une ligne, « Tes amis » : ce qui est gardé, et ce qu'un ami voit (ADR 0074).

## Conséquences

- **Un lien ne se réaffiche pas.** L'écran le reçoit à la création ; s'il veut le montrer de nouveau, il le garde sur
  l'appareil, ou il en crée un autre, ce qui tue le précédent. « Inviter » doit le dire avant de remplacer un lien qui
  marche encore (`GET …/friend-invitation` le sait).
- **Le lien de l'écran ne doit pas porter le jeton dans son chemin** : le serveur web écrirait le jeton dans son journal
  (ADR 0070). Le mettre dans le fragment de l'adresse (`/friends/invite#<jeton>`), que le navigateur n'envoie pas, puis
  l'envoyer dans le corps de la requête.
- **Un lien ouvert par plusieurs personnes circule** : c'est voulu, et borné par 7 jours, 50 amis et la révocation.
  Chaque acceptation crée une amitié que celui qui invite n'a pas confirmée ; il peut la retirer.
- **Retirer un ami ne laisse aucune trace**, et ne prévient personne. Rien n'empêche de redevenir amis par un nouveau
  lien ; il n'y a pas de blocage. Il viendra s'il manque.
- **La série à deux est plus dure que la série personnelle** : un gel ne la sauve pas, et il faut être deux. C'est ce
  qu'elle mesure.
- **Une quête proposée un dimanche soir peut être terminée à l'acceptation**, la semaine entière comptant. Elle ne
  rapporte qu'une fois par semaine, et il faut un ami qui accepte : le gain est borné.
- **Les fuseaux aux bords de la semaine** : la semaine d'une quête est celle de celui qui propose. Son ami y contribue
  par ses propres jours de ce lundi à ce dimanche ; s'il vit plus à l'est et que sa semaine est déjà finie, il ne peut
  plus l'accepter.
- **Une lecture de plus par révision** : l'observateur cherche la quête en cours du compte, par clé primaire. Le calcul
  de la progression n'a lieu que pour qui en a une.
- **`friend` dépend de trois modules**, et aucun ne dépend de lui. Les trois interfaces ajoutées sont étroites ; elles
  n'exposent aucune table.
- **Jusqu'à cinquante lectures de profil** pour afficher les amis d'un compte qui en a cinquante : `UserDirectory` rend
  un fuseau à la fois. Un compte en a rarement plus d'une poignée ; une lecture groupée viendra si la page « Bêta »
  montre le contraire.
- **Sous une forte concurrence, un compte peut dépasser 50 amis d'une unité** en acceptant deux liens différents au même
  instant : sa propre limite est lue sans verrou. Celle de celui qui invite, elle, est exacte.
- **La politique de confidentialité change** dans la même PR (ADR 0077).

### Ce qui attend

- **Les écrans** : « Amis », « Inviter », l'ouverture d'un lien, la proposition d'une quête. Sans eux, les routes ne
  servent à personne.
- **Les notifications** (« Lina a fini sa leçon. À toi ! ») : la phrase se lit aujourd'hui à l'ouverture de l'écran.
  L'envoyer en rappel (ADR 0047) demande d'en décider la fréquence et le consentement : un ADR à part.
- **Un blocage**, et le signalement d'un nom affiché déplacé.
- **Le partage de la série à deux** en image (ADR 0045).
- **La table des modules de `CLAUDE.md`**, sa section 6 et l'étape 10 de la refonte.
