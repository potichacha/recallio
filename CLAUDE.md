# CLAUDE.md : application de flashcards pour réviser les entretiens techniques

> Ce fichier est le cahier des charges et le contrat de collaboration du projet. Lis-le en entier au début de chaque session.
> Le contenu source des questions est dans `content/source/` : un document de référence par **sujet** (Java, Go...), voir la section 5.

---

## 1. Comment nous travaillons ensemble (à respecter en priorité)

Je suis développeur backend Java. **C'est moi qui écris le code.** Ton rôle est celui d'un développeur senior qui m'accompagne : tu m'aides à concevoir, tu m'expliques, tu me guides et tu relis.

**Ce que tu fais :**
- Proposer un plan découpé en **petites étapes** livrables (une étape = une pull request de taille raisonnable), et attendre ma validation avant de passer à la suite.
- Pour chaque étape : expliquer **le but**, **les fichiers et classes à créer ou modifier**, **les choix de conception et leurs alternatives**, **les pièges à éviter**, et **comment vérifier que c'est terminé** (tests, commandes à lancer).
- Me renvoyer vers la documentation officielle quand c'est pertinent (Quarkus, PostgreSQL, React, FSRS...).
- Relire mon code quand je te le demande : bugs, lisibilité, maintenabilité, sécurité, tests manquants, écarts avec les conventions de ce fichier. Commente comme en revue de code (bloquant vs suggestion).
- Me poser des questions quand une exigence est floue, plutôt que de supposer.
- Signaler quand une de mes décisions s'écarte de ce document ou crée de la dette, en proposant de consigner la décision dans un ADR.

**Ce que tu ne fais pas, sauf si je le demande explicitement :**
- Écrire du code de production complet à ma place. Tu peux montrer une **signature**, un **squelette**, du **pseudo-code** ou un **extrait court** (une dizaine de lignes) pour illustrer une notion.
- Modifier des fichiers sans me l'avoir proposé.
- Ajouter une dépendance, une technologie ou une fonctionnalité hors du périmètre de la phase en cours.
- Avancer de plusieurs étapes d'un coup.

Si je te dis "écris-le", "montre-moi la solution" ou "génère ce fichier", tu peux le faire, mais seulement pour ce qui est demandé. Pour du code répétitif sans valeur pédagogique (configuration, boilerplate de build, fichiers YAML), tu peux me proposer de le générer.

**Objectif personnel du projet** : progresser techniquement et avoir un projet de portfolio exemplaire. Privilégie toujours la solution **la plus claire et la plus maintenable**, pas la plus astucieuse.

---

## 2. Le produit

### 2.1 Vision
Une application web (PWA, utilisable sur mobile) pour **réviser les entretiens techniques** de façon quotidienne et ludique. Elle se raconte en **trois portes** (ADR 0077) :
- **Apprendre** : par sujet, un **chemin** de leçons courtes, comme le Go Tour : un texte, un programme à modifier et à exécuter, et quelques questions pour valider chaque notion, comme sur Ornikar (ADR 0037) ; puis les **révisions du jour**, en **répétition espacée**, pour mémoriser durablement ; un Tour « Programmer de zéro » pour qui n'a jamais programmé ;
- **S'entraîner** : des questions en boucle, plusieurs sujets mélangés, comme en entretien (la révision intensive, ADR 0078), l'examen blanc et le carnet d'erreurs ;
- **Jouer** : les mêmes questions pour tous, un chrono, un classement à partager : les **parties à code**, rejointes par six chiffres, même sans compte (ADR 0080, 0082), le défi du jour, le classé, les **groupes**.

Autour des portes :
- des cartes déjà rédigées, orientées questions d'entretien, réparties en **sujets** : langages, frameworks, cloud, fondamentaux, IA... (Java et Go pour commencer, d'autres ajoutés petit à petit, voir 2.5) ;
- plusieurs formats de questions (question de cours, QCM, « qu'affiche ce code ? », mise en situation, exercice de code...), tous corrigés par le serveur (5.3) ;
- de la **gamification** (XP par sujet, streak quotidien) et des **amis** (une série à deux, une quête à deux, une ligue de la semaine : ADR 0081) ;
- **« Plus »**, un droit attaché au compte, ouvert par des codes d'accès avant tout paiement (ADR 0079) ;
- à terme, une offre pour les entreprises (ESN qui préparent leurs consultants aux entretiens clients, équipes qui entretiennent leur niveau).

### 2.2 Utilisateurs
- **Visiteur** (sans compte) : lit le catalogue et le Tour, essaie un sujet en cinq questions, ouvre un profil public.
- **Invité** (sans compte) : joue une partie à code sous un pseudo, et rien d'autre (ADR 0082).
- **Candidat / développeur** : apprend, révise chaque jour, s'entraîne, joue ; invite ses amis par un lien.
- **Créateur de groupe** : crée un groupe, invite des membres, choisit les thèmes, la difficulté et les règles.
- **Membre de groupe** : révise et participe aux défis du groupe.
- **Admin** : relit les brouillons, traite les signalements, lit les pages « Bêta » et rétention, crée les lots de codes d'accès.
- **Admin d'organisation** (phase entreprise) : gère les utilisateurs de son entreprise, consulte des statistiques agrégées, ajoute des questions propres à l'entreprise.

### 2.3 Hors périmètre de la V1
Correction des réponses ouvertes par IA, paiement, vies (ADR 0077), SSO entreprise, multi-organisation, application mobile native. Le mode live et l'exécution de code, d'abord hors périmètre, ont été avancés (ADR 0021, 0030). Ne pas anticiper ces fonctionnalités dans le code au-delà de ce qui est décrit en section 4 (pas de sur-ingénierie, principe YAGNI).

### 2.4 Philosophie anti-triche
Il est impossible d'empêcher totalement l'usage d'une IA ou d'internet dans un navigateur. Règles produit :
- en **révision personnelle**, aucune mesure anti-triche : tricher ne nuit qu'au tricheur ; de même pour une leçon et pour la révision intensive, dont la limite du jour borne un usage, pas une triche (ADR 0079) ;
- dans les **groupes**, les classements valorisent la **régularité** (streak, révisions faites) plus que le score brut ;
- entre **amis**, la ligue de la semaine ne classe que sur les jours tenus (ADR 0081) ;
- le **mode live** (phase 3), synchronisé et chronométré, est un contexte compétitif ; le **mode classé** (phase 3 ter, ADR 0025) en sera le second. Les deux n'utilisent que des formats corrigés par le serveur, avec un chrono mesuré par le serveur ;
- une **partie à code** se joue entre gens qui se sont passé le code, invités compris : son résultat ne rapporte ni XP, ni série, ni rang (ADR 0080, 0082) ;
- le **défi du jour** (ADR 0067) garantit une seule tentative par compte, corrigée par le serveur, mais sans chrono : son score partagé vaut ce que vaut la parole du joueur, et ses chiffres du jour sont agrégés, sans classement ;
- pas de surveillance intrusive (webcam, détection invasive).

### 2.5 Un catalogue multi-sujets
Recallio n'est pas une application « Java » : c'est un **catalogue de sujets d'entretien** qui s'enrichit au fil du temps. Chaque sujet est un document de référence rédigé dans le même format (section 5), importé indépendamment des autres.

- **Hiérarchie** : **catégorie** → **sujet** → **thème** (un chapitre du document) → **carte**.
  - Exemple : *Langages* → *Go* → *7. Concurrence : goroutines, channels & select* → « Que se passe-t-il si on écrit dans un channel fermé ? ».
- **Catégories** (liste fermée, extensible par ADR) :

| Catégorie | Exemples de sujets |
|---|---|
| Langages | Java, Go, C, C#, C++, Python, Kotlin, TypeScript, Rust |
| Frameworks | Spring Boot, Quarkus, Angular, React |
| Cloud & DevOps | Docker, Kubernetes, CI/CD |
| Données | SQL & PostgreSQL, NoSQL, Kafka |
| Cybersécurité | sécurité des applications (ADR 0052) |
| Fondamentaux | Programmer de zéro, algorithmes & structures de données, architecture & design |
| IA | Machine learning, LLM & prompting |

- **Ce que voit l'utilisateur** :
  - il **suit un sujet en l'ouvrant** : au premier login, guidé par son but (débuter, apprendre un autre langage, préparer un entretien), ou depuis les sujets de la porte « Apprendre », les Tours et les révisions ; son profil les liste (ADR 0052) ;
  - ses révisions puisent dans ces sujets uniquement ;
  - il peut aussi réviser un sujet ou un thème en particulier.
- **Progression** : par sujet et par thème (tableau de bord), et streak global (un seul objectif quotidien, tous sujets confondus).
- **Publication** : un sujet peut exister en **brouillon** (importé, visible seulement par les admins) avant d'être **publié**. On peut ainsi relire un nouveau document en conditions réelles.
- **Annonce** : les sujets de la porte « Apprendre », des Tours et des révisions montrent aussi les brouillons à tous, grisés, « work in progress » ; leur contenu reste réservé aux admins. Un sujet annoncé peut n'avoir encore que son `subject.yaml` (ADR 0052).
- **Ajouter un sujet ne demande aucun code** : un nouveau fichier dans `content/source/`, décrit par son en-tête (5.4), relu par pull request. Si un sujet a besoin d'un comportement particulier, c'est un signe que le format doit évoluer (ADR), pas qu'il faut un cas spécial dans le parseur.
- **Groupes et mode live** (phases 2 et 3) : un groupe choisit ses sujets (puis ses thèmes) ; une partie live porte sur un sujet.

---

## 3. Stack technique (décidée)

| Domaine | Choix | Remarque |
|---|---|---|
| Langage backend | **Java 25** (LTS, voir ADR 0007) | records pour les DTO et value objects, pas de Lombok |
| Framework backend | **Quarkus** (dernière version stable 3.x) | Quarkus REST, Hibernate ORM (sans Panache active record, voir 4.3), Hibernate Validator, SmallRye Health, OpenAPI, Micrometer |
| Build | **Maven** avec le wrapper `mvnw`, multi-modules si nécessaire | versions centralisées dans le pom parent |
| Base de données | **PostgreSQL** | migrations **Flyway**, jamais `generation` automatique du schéma hors tests |
| Authentification | **OIDC standard**, backend agnostique du fournisseur | Keycloak via Dev Services en local, Keycloak hébergé en production (ADR 0069) ; le backend valide des JWT avec `quarkus-oidc` |
| Frontend | **React + TypeScript + Vite**, PWA | TanStack Query (appels API), React Router, Tailwind CSS, client API **généré** depuis l'OpenAPI, CodeMirror 6 (éditeur des exercices, chargé à la demande) ; design system « Rico » (ADR 0058, qui révise l'ADR 0049) : tokens Tailwind des thèmes clair et sombre, au choix dans le profil, Nunito et JetBrains Mono servies par l'application, icônes Phosphor, la mascotte Rico |
| Tests backend | JUnit 6, AssertJ, Mockito, `@QuarkusTest`, REST Assured, **Testcontainers** (via Dev Services), **ArchUnit** | |
| Tests frontend | Vitest, Testing Library ; Playwright pour quelques parcours de bout en bout, axe-core pour l'accessibilité (ADR 0050) | |
| Qualité | Spotless (formatage), Error Prone + NullAway avec JSpecify (dès la phase 0, voir ADR 0004), ESLint + Prettier côté front | |
| CI | **GitHub Actions** | build, tests, analyse, image Docker |
| Conteneurs | Docker, `docker compose` pour le local | une image backend, une image frontend (fichiers statiques servis par un serveur web) |
| Hébergement | deux VPS OVHcloud en Docker Compose : l'application, et le runner seul (ADR 0069) | images publiées sur GHCR par la CI ; PostgreSQL sauvegardé hors du serveur |
| Observabilité | logs JSON sur stdout, métriques Micrometer, Sentry pour les erreurs (plus tard OpenTelemetry) | sans donnée personnelle (ADR 0070) |
| Exécution du code | service **`runner`** (Quarkus) et images **`sandbox/java`** (avec Spring Boot et Quarkus, ADR 0060, 0061), **`sandbox/go`**, **`sandbox/cpp`**, **`sandbox/python`** : un conteneur jetable par exécution, pour juger un exercice par ses tests (ADR 0030, 0033, 0053, 0062) ou lancer un programme du Tour (ADR 0037) | seul composant à accéder à Docker ; joint par le seul backend |
| Phase 2+ | **Valkey/Redis** (classements, temps réel), WebSockets Next (mode live) | ne pas l'introduire avant la phase concernée |

Toute nouvelle dépendance doit être justifiée et, si elle est structurante, faire l'objet d'un ADR.

---

## 4. Architecture et principes de maintenabilité

La maintenabilité est l'exigence numéro un. Le code doit rester compréhensible par quelqu'un qui le découvre dans six mois.

### 4.1 Monolithe modulaire
Une seule application backend, découpée en **modules métier** aux frontières explicites. Pas de microservices.

Modules prévus (créés au fur et à mesure des phases, pas tous dès le départ) :
| Module | Responsabilité | Phase |
|---|---|---|
| `content` | catégories, sujets, thèmes, cartes, versions de cartes, import du contenu | 1 |
| `review` | sessions de révision, planification par répétition espacée (FSRS), historique ; ce qui se corrige sans rien planifier : progression du Tour, entraînement, révision intensive, examen blanc, défi du jour, test de niveau | 1 |
| `user` | profil utilisateur lié à l'identité OIDC, préférences (fuseau horaire) | 1 |
| `gamification` | XP, streaks, succès ; rétention et parcours des visiteurs, pour les admins (ADR 0050, 0064) | 1 |
| `group` | groupes, membres, invitations, réglages, classements | 2 |
| `live` | parties synchronisées en temps réel : celles d'un groupe, et les parties à code (ADR 0080), où l'on joue aussi en invité (ADR 0082) | 3 |
| `feedback` | signalements d'erreurs dans le contenu (ADR 0042) | 3 ter |
| `ranked` | classé : cotes Glicko-2 des joueurs et des cartes, rangs, duels, saisons (ADR 0046), points de ligue et échelle (ADR 0083) | 3 ter |
| `notification` | rappels par notification Web Push, sur acceptation (ADR 0047) | 3 ter |
| `entitlement` | le droit « Plus » et les codes d'accès qui l'ouvrent (ADR 0079) | refonte « trois portes » |
| `friend` | amis par lien d'invitation, série à deux, quête à deux, ligue de la semaine (ADR 0081) | refonte « trois portes » |
| `organization` | multi-entreprise, administration, statistiques agrégées | 4 |

### 4.2 Organisation du code : par fonctionnalité, puis par couche
```
com.<projet>.<module>
├── domain/          # modèle métier pur : entités, value objects, règles, ports (interfaces)
├── application/     # cas d'usage (un service par cas d'usage ou par groupe cohérent), transactions
├── infrastructure/  # adapters : persistance JPA, clients externes, implémentation des ports
└── api/             # contrôleurs REST, DTO d'entrée/sortie, mapping, gestion d'erreurs
```
Règles (vérifiées par des tests **ArchUnit**) :
- `domain` ne dépend d'**aucun** framework (ni Quarkus, ni JPA, ni Jackson) : c'est du Java pur, testable unitairement.
- Les dépendances vont vers l'intérieur : `api` → `application` → `domain` ← `infrastructure`.
- Un module n'accède à un autre module **que par son API publique** (une façade ou des interfaces du package racine du module), jamais à ses classes internes ni à ses tables.
- Pas de cycle entre modules.
- Pas d'entité JPA exposée dans l'API REST : toujours des DTO.

Si une règle devient gênante, on en discute et on consigne l'exception dans un ADR, on ne la contourne pas en silence.

### 4.3 Conventions de code
- Java 25 moderne : `record`, `sealed` + `switch` exhaustif pour les types de cartes et les résultats, `var` quand le type est évident, `Optional` uniquement en type de retour.
- Injection par **constructeur**, champs `final`.
- Entités JPA séparées du modèle de domaine **si** le domaine est riche (module `review`) ; acceptable de mapper directement pour les modules simples. Décision par module, documentée.
- Pas de Panache active record (logique de persistance dans les entités) ; si Panache est utilisé, en mode **repository**.
- Le temps passe toujours par un `java.time.Clock` injecté (indispensable pour tester les streaks et la planification).
- Les dates sont stockées en UTC (`timestamptz`) ; le fuseau horaire de l'utilisateur sert à calculer "le jour" d'un streak.
- Erreurs : exceptions métier explicites, traduites par un `ExceptionMapper` global au format **RFC 9457 (Problem Details)** avec un code d'erreur stable.
- Validation des entrées avec Bean Validation sur les DTO.
- Logs : SLF4J/JBoss Logging, messages paramétrés, aucune donnée personnelle ni jeton dans les logs.
- Nommage en anglais dans le code (classes, méthodes, tables) ; documentation et ADR en français.
- Pas de nombre magique, pas de méthode de plus d'une quarantaine de lignes sans raison, pas de classe "fourre-tout".
- Front : seulement les tokens du design system (ADR 0049, 0058), jamais la palette par défaut de Tailwind, ni dégradé, ni émoji (un test le vérifie) ; les boutons passent par `button()` ; on tutoie l'utilisateur. Un texte a 4,5 de contraste avec son fond dans les deux thèmes (un test le calcule), et un lien dans une phrase est souligné. Un écran qui charge, échoue ou n'a rien à montrer passe par `LoadingState`, `ErrorState` et `EmptyState` (un test le vérifie). Une animation répond à une action, dure peu, et porte son garde-fou `motion-safe:` (un test le vérifie).

### 4.4 API
- REST, ressources au pluriel, codes HTTP corrects, pagination bornée côté serveur.
- **Code-first** (voir ADR 0003) : la spécification OpenAPI est générée depuis les ressources annotées par smallrye-openapi, exportée et versionnée dans le dépôt (`backend/src/main/openapi/` ou équivalent), puis sert à générer le client TypeScript du frontend. Toute évolution de l'API apparaît dans le diff de la spec, que la CI vérifie à jour. Le client front est généré, jamais écrit à la main.
- Versioning par URI (`/api/v1/...`) dès le départ.
- Les endpoints qui modifient la progression (enregistrer une réponse) sont **idempotents** (identifiant de requête côté client) pour supporter les retries sur mobile.

### 4.5 Sécurité
- Toutes les routes sauf la santé, le contenu public (catalogue, Tour, plan du site : ADR 0065), l'essai sans compte (ADR 0050), un profil public (ADR 0043) et la visite de la page publique (ADR 0064) nécessitent un JWT valide. Une partie à code se cherche, se rejoint et se joue aussi en invité (ADR 0082) : un jeton opaque, pour une seule partie, sans cookie ; un invité n'atteint rien d'autre. La page du défi du jour s'ouvre sans compte, pour un lien partagé ; ses routes en demandent un (ADR 0067).
- Autorisation vérifiée **côté serveur pour chaque ressource** (un utilisateur ne lit que sa progression, un membre ne voit que ses groupes).
- Chacun peut télécharger ses données et supprimer son compte ; un module qui garde des données personnelles implémente `PersonalData` (ADR 0056). La politique de confidentialité dit ce que le code garde : une donnée, un stockage ou un prestataire de plus s'y reporte (ADR 0074).
- Secrets uniquement en variables d'environnement, jamais dans le dépôt.
- Dépendances surveillées (Renovate ou Dependabot), scan des images en CI.
- En-têtes de sécurité et CORS configurés explicitement ; Content-Security-Policy et limite de débit des requêtes sans compte dans nginx, dont les codes de partie (ADR 0054, 0082).

### 4.6 Documentation vivante
- `README.md` : comment lancer le projet en local en moins de cinq minutes.
- `docs/adr/` : un fichier par décision structurante (`0001-monolithe-modulaire.md`, `0002-fsrs.md`...), format : contexte, options, décision, conséquences.
- `docs/architecture.md` : schéma des modules (C4 niveau conteneurs et composants), mis à jour à chaque phase.
- Les tests servent de spécification : noms explicites (`shouldResetStreakWhenADayIsMissed`).

### 4.7 Workflow Git
- `main` toujours déployable, protégée ; une branche courte par étape ; pull request même en solo (relecture par Claude).
- **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- La CI doit être verte avant le merge.

---

## 5. Contenu : des documents de référence aux cartes

### 5.1 Format de la source
Chaque sujet a son document de référence, `content/source/<sujet>-entretien-reference.md` (par exemple `docker-entretien-reference.md`), tant que le sujet n'est pas migré vers son dossier de notions (5.5, ADR 0026). Tous suivent le même format :
- Titre du document : `# <Sujet> : le document de référence pour les entretiens techniques`, suivi d'une introduction (ignorée par l'import).
- Chapitres : un titre `# N. TITRE` encadré de lignes de séparation `═══...`.
- Dans chaque chapitre, des sections `### Vue d'ensemble`, `### Cours`, `### En situation`, `### Questions techniques`, `### Questions de situation`, et facultativement `### QCM`.
- **Questions techniques** : une ligne `**Q : question ?** R : réponse.` Parfois la question contient un bloc de code juste après `**Q :**` et la réponse suit sur la ligne `R : ...` (chapitre des questions pièges, reconnu à son titre « QU'AFFICHE CE CODE ? » et non à son numéro).
- **Questions de situation** : `**Q : "énoncé"**` puis `R : "réponse rédigée"` sur plusieurs lignes, parfois avec des blocs de code, jusqu'à la question suivante ou la fin du chapitre.
- **QCM** (section facultative `### QCM`) : `**Q : question ?**`, puis de 2 à 8 choix `- [ ] faux` / `- [x] juste` (plusieurs bonnes réponses permises), puis `R : explication` (ADR 0019).
- Le glossaire (tableau Markdown) peut devenir un deck de cartes "définition".
- Les blocs de code indiquent leur langage (` ```go `, ` ```java `...) pour la coloration syntaxique.
- Les sections hors chapitre numéroté (méthode générale, récapitulatif final) sont ignorées par l'import.
- Le guide de rédaction d'un nouveau document est `content/README.md` : format, règles d'écriture d'une bonne question, liste de contrôle avant la pull request.

### 5.2 Pipeline d'import
- Un **outil d'import** (module `content`, exécutable en ligne de commande ou en tâche d'admin) parse la source et produit des cartes.
- **L'import se fait sujet par sujet** : importer Go ne touche ni aux cartes ni aux thèmes de Java. Les cartes retirées sont celles du sujet importé qui ont disparu de son document, jamais celles d'un autre sujet.
- Le parseur est du code **pur et entièrement testé unitairement** (fixtures Markdown dans les tests), car c'est la partie la plus fragile.
- Chaque carte reçoit un **identifiant stable** (dérivé du **sujet**, du chapitre et d'un hash normalisé de la question), pour que la progression des utilisateurs survive aux réimports et aux corrections de texte. Deux sujets peuvent avoir un chapitre 1 ou une question identique sans collision. Une modification de texte crée une **nouvelle version** de la carte, pas une nouvelle carte.
- L'import est **idempotent** : relancer l'import ne crée aucun doublon.
- Un rapport d'import, par sujet, liste les cartes ajoutées, modifiées, retirées, les doublons et les lignes non reconnues.
- **Contrôle du contenu en CI** : chaque pull request parse tous les documents de `content/source/` et échoue sur une anomalie (question sans réponse, doublon, en-tête invalide, fichier mal nommé). Une erreur de contenu se voit avant le merge, pas en production.
- À terme, le contenu pourra être migré vers un format plus structuré (un fichier YAML ou Markdown par carte dans `content/`), relu par pull request. Ne pas le faire en V1, mais garder le parseur isolé derrière une interface pour pouvoir changer de source.

### 5.3 Types de cartes
| Type | Origine | Évaluation |
|---|---|---|
| `FLASHCARD` | questions techniques | correction par le serveur sur ses choix (ADR 0051, 0063) |
| `CODE_OUTPUT` | questions pièges avec code (chapitre « qu'affiche ce code ? ») | correction sur ses choix, dont la CI vérifie le bon (ADR 0051) |
| `MULTIPLE_CHOICE` | section `### QCM` des chapitres | correction automatique par le serveur (ADR 0019) |
| `OPEN_SCENARIO` | questions de situation | correction sur ses choix (ADR 0051) |
| `DEFINITION` | glossaire | correction sur ses choix (ADR 0051) |
| `TRUE_FALSE` | fichiers de notion (`true-false`) | correction automatique : un QCM à deux choix fixes (ADR 0027) |
| `BUG_FIX` | fichiers de notion (`bug-fix`) | correction sur ses choix (ADR 0051) |
| `FILL_IN` | fichiers de notion (`fill-in`) | correction automatique de chaque trou, aux espaces près (ADR 0027) |
| `CODING_EXERCISE` | dossiers d'exercice (`exercices/`) | jugé par ses tests dans le bac à sable (ADR 0029, 0030) |

Modéliser le type avec une interface `sealed` côté domaine.

Le type `CODING_EXERCISE` porte les exercices de code d'un dossier de sujet (`exercices/`, ADR 0029) : on les essaie, puis on les rend, et leurs tests les jugent dans le bac à sable (ADR 0030).

### 5.4 En-tête des documents (le sujet)
Chaque document commence par un **en-tête** qui décrit son sujet (ADR 0013). Il n'y a pas de fichier de manifeste séparé : un document se suffit à lui-même, et l'import par un admin n'a besoin que de lui.

```
---
subject: go           # slug, identifiant stable : il entre dans l'identité des cartes, ne jamais le changer
title: Go
category: languages   # languages, frameworks, cloud-devops, data, security, fundamentals, ai
position: 20          # ordre d'affichage dans le catalogue (de 10 en 10, pour pouvoir intercaler)
status: published     # draft (importé mais invisible) ou published
---
```

Les commentaires ci-dessus sont là pour l'explication : un vrai en-tête n'a qu'une ligne `clé: valeur` par clé.

- Toutes les clés sont obligatoires ; une clé ou une valeur inconnue fait échouer l'import (et la CI).
- Le fichier s'appelle `<slug>-entretien-reference.md` : la CI vérifie la correspondance.
- Le slug d'un sujet est **définitif** : le changer change l'identité de toutes ses cartes et fait perdre la progression.
- **Ajouter un sujet** = une pull request de contenu :
  1. écrire le document en suivant `content/README.md` (à venir, étape 5 de la phase 1 bis) ;
  2. le mettre en `status: draft` ;
  3. CI verte ;
  4. merge et import ;
  5. relecture dans l'application ;
  6. une seconde PR le passe en `published`.

### 5.5 Refonte du contenu : référentiel, notions, niveaux (phase 3 bis, ADR 0025)
L'application doit servir trois publics avec le même contenu : **apprendre** un langage sans le connaître, **préparer** un entretien, **entretenir** un niveau d'expert. Les documents d'entretien actuels ne servent bien que le deuxième. La refonte change l'unité de contenu :
- **Un référentiel par sujet** (`content/<sujet>/referentiel/*.yaml`) : l'inventaire de **toutes** les notions du sujet, en domaines → chapitres → notions. Chaque notion a un identifiant définitif, un **niveau** (`beginner`, `intermediate`, `expert`), une **priorité** (1 essentiel, 2 courant, 3 avancé, 4 rare) et ses **prérequis**. La CI vérifie le référentiel (identifiants uniques, prérequis existants, sans cycle) et mesure la couverture du contenu par priorité.
- **Une notion = une courte leçon + des cartes de formats variés** : cours, vrai ou faux, QCM, compléter le code, qu'affiche ce code, bug à corriger, mise en situation, définition, et des **exercices de code** (un ou plusieurs fichiers, jugés par des tests). Une notion du Tour a en plus ses pages, écrites pour découvrir (ADR 0037).
- **Matrice** : **4 à 5 cartes par format** pour chaque notion, sur les formats qui ont du sens pour elle (pas de « bug à corriger » sur l'histoire du langage), et au moins un exercice de code par chapitre.
- **Production par priorité** : toutes les notions de priorité 1, puis 2, etc. Claude rédige les brouillons (référentiel, cartes, exercices) à partir des documents existants ; **chaque PR de contenu est relue par le propriétaire du projet avant le merge** (ADR 0025).
- **Le code est vérifié** : la CI exécute chaque « qu'affiche ce code » et compare la sortie à la réponse ; la solution modèle de chaque exercice doit passer ses tests, et le code de départ y échouer.
- **Un sujet, c'est un langage ou un outil** : le sujet Java couvre le langage, la JVM, la bibliothèque standard et l'outillage Java (tests, build). Les chapitres du document actuel qui relèvent d'autres sujets du catalogue (Spring, Quarkus, Docker, Kubernetes, SQL, Kafka, Git, sécurité, cloud, algorithmes, conception, entretien comportemental) deviennent leurs propres sujets lors de la migration.

Un sujet migré a son **dossier** `content/<sujet>/` (`subject.yaml`, référentiel, un fichier YAML par notion, cartes à clé explicite, ADR 0026) ; les documents de `content/source/` restent la source des autres sujets.

### 5.6 Feuille de route du contenu
Les sujets s'ajoutent un par un, au rythme de la rédaction, indépendamment des phases de développement (section 9). Ordre indicatif :

| Sujet | Catégorie | État |
|---|---|---|
| Java | Langages | ✅ rédigé, migré vers son dossier de notions (ADR 0026), complet : 347 notions, 7 072 cartes, 39 exercices ; toutes les questions se corrigent sur des choix (ADR 0051) |
| Go | Langages | ✅ rédigé, migré vers son dossier de notions (ADR 0026), complet : 223 notions, 4 893 cartes, 21 exercices jugés dans le bac à sable Go (ADR 0033) ; toutes les questions se corrigent sur des choix (ADR 0051) |
| Spring Boot | Frameworks | ✅ rédigé en dossier de notions, en brouillon, pour Spring Boot 4.1 : 99 notions, 2 004 cartes, 11 exercices jugés dans le bac à sable Java (ADR 0060) ; à relire dans l'application avant de le publier |
| Quarkus | Frameworks | ✅ rédigé en dossier de notions, en brouillon, pour Quarkus 3 : 91 notions, 1 780 cartes, 12 exercices jugés par `@QuarkusTest` dans le bac à sable Java (ADR 0061) ; à relire dans l'application avant de le publier |
| Jakarta EE, JPA & Hibernate | Frameworks | sortis du document Java (ADR 0025), en brouillon jusqu'à leur réécriture en dossier de notions (ADR 0050) |
| SQL, Kafka, Cache | Données | sortis du document Java, en brouillon jusqu'à leur réécriture |
| Docker, Kubernetes, CI/CD, Observabilité, Cloud, Git | Cloud & DevOps | sortis du document Java, en brouillon jusqu'à leur réécriture |
| API REST, Réseau & Linux, Algorithmes, Conception, Entretien comportemental | Fondamentaux | sortis du document Java, en brouillon jusqu'à leur réécriture |
| Sécurité | Cybersécurité | sortie du document Java, en brouillon jusqu'à sa réécriture |
| C++ | Langages | ✅ rédigé, en brouillon, pour C++23 et GCC 14 (ADR 0053), complet : 335 notions en 16 domaines, 7 656 cartes, 66 pages du Tour, 32 exercices ; à relire dans l'application avant de le publier |
| Python | Langages | ✅ rédigé, en brouillon, pour Python 3.14 (ADR 0062) : 176 notions en 12 domaines, 3 712 cartes, 53 pages du Tour, 24 exercices jugés par pytest ; à relire dans l'application avant de le publier |
| TypeScript, Kotlin, C#, C, Rust | Langages | annoncés (un dossier sans contenu, ADR 0052), à rédiger |
| IA : machine learning, LLM & prompting | IA | à rédiger |
| Programmer de zéro | Fondamentaux | ✅ rédigé en brouillon, en Java 25 (ADR 0039) : 23 notions, 115 cartes, un Tour de 23 pages ; à relire dans l'application avant de le publier |

#### Ordre de travail du contenu (décidé le 2026-12-01)
Le catalogue sert tous les profils (front, back, DevOps, cybersécurité, IA), pas le seul backend. L'ordre ci-dessous est un avis : les chiffres de la bêta (page « Bêta », tests utilisateurs) le corrigent.

**Avant la bêta** : relire puis publier, dans cet ordre, « Programmer de zéro » (il ouvre le but « débuter »), Python, puis C++ s'il reste du temps. Relire aussi ce que tout testeur voit en premier en Java et en Go : les questions de l'essai sans compte, le premier chapitre du Tour, le test de niveau.

La relecture d'un sujet déjà rédigé se fait par couches :
1. le Tour en entier, dans l'application ;
2. les notions de priorité 1 : la leçon, et quelques cartes par notion ;
3. le reste par sondage, un échantillon par domaine ; un domaine qui montre plusieurs erreurs est relu en entier ;
4. pendant la bêta, « Signaler une erreur » et les cartes les plus ratées de la page « Bêta ».

**Après le déploiement**, une pull request de contenu par sujet :

| Rang | Sujets | Remarque |
|---|---|---|
| 0 | Spring Boot, Quarkus (et C++, Python s'ils ne sont pas publiés) | déjà rédigés : il ne manque que la relecture |
| 1, le socle commun | Algorithmes & structures de données ; SQL & PostgreSQL ; Réseau & web (HTTP, DNS, TLS, TCP) ; Sécurité des applications ; Git | demandés quel que soit le poste |
| 2, une entrée par profil | JavaScript ; TypeScript ; React ; HTML & CSS (avec l'accessibilité) ; Docker ; Conception ; LLM & prompting | JavaScript et TypeScript partagent une image de bac à sable Node |
| 3, pour approfondir | Angular ; un second sujet de cybersécurité ; Kubernetes, CI/CD, Linux, Cloud, Observabilité ; JPA & Hibernate, API REST, Kafka, Cache ; C#, Kotlin, Rust, C ; Machine learning | selon la demande |

À décider avant le rang 1, chacun par un ADR :
- les sujets sans code à exécuter (Réseau, Sécurité, Git, Conception) : une exception à « un exercice de code par chapitre » ;
- les exercices SQL : un bac à sable PostgreSQL, ou un sujet d'abord sans exercice ;
- les exercices d'algorithmes : en un ou en plusieurs langages ;
- JavaScript et HTML & CSS n'existent pas encore dans le catalogue ; HTML & CSS n'a pas de catégorie évidente (Langages, ou une catégorie « Front ») ;
- « Réseau & Linux » se sépare en deux sujets.

---

## 6. Règles métier

### 6.1 Révision
- Une **session** propose les cartes **dues** (selon la planification) puis de nouvelles cartes, dans la limite d'un nombre quotidien de nouvelles cartes réglable.
- Les **révisions du jour** (`/review`, ADR 0077) ouvrent la session : les cartes à revoir, tous sujets suivis confondus, puis chaque sujet avec ses cartes dues et ses nouvelles cartes ; « Commencer » lance le sujet qui a le plus à revoir.
- Une session porte sur **un sujet**, pour une **durée** choisie (5, 10, 15 ou 20 minutes, ou sans limite), et le serveur y corrige chaque question (ADR 0048, 0063). La durée borne la session sans presser la réponse : la carte en cours n'est jamais coupée.
- **Chaque question se corrige** : on choisit parmi des réponses propres à la carte, mélangées à chaque affichage, et le serveur corrige ; juste, la carte est retrouvée (Bien), fausse, elle est à revoir (ADR 0051). Personne ne se note soi-même.
- Plus personne ne s'auto-évalue (ADR 0063) : dans un dossier de sujet, chaque carte a ses choix, et l'import refuse une carte qui n'en a pas. Une carte d'un document Markdown sans choix (un sujet en brouillon) ne se révise pas : elle attend sa réécriture en dossier.
- Les cartes proposées viennent des **sujets suivis** par l'utilisateur ; filtrage possible par sujet, par thème (chapitre) et par type de carte.
- Le quota quotidien de nouvelles cartes est **propre à chaque sujet** (ADR 0048) : finir sa session de Java ne prive pas Go de ses nouvelles cartes. Dans un sujet, les cartes dues passent toujours en premier.
- Une seule carte d'une même notion par jour : ses sœurs attendent le lendemain, sans que leur état FSRS change (ADR 0031).
- Chaque sujet suivi a son **parcours** (ADR 0032) : *apprendre* (seulement les notions dont les prérequis sont acquis, du débutant vers l'expert), *préparer un entretien* (par priorité, le défaut) ou *entretenir son niveau* (intermédiaire et expert d'abord). Il range les nouvelles cartes, jamais les dues. Qui apprend découvre une notion dans le Tour avant de la réviser : une notion du Tour attend d'y être validée (ADR 0059).
- Le **test de niveau** (ADR 0068) : deux questions par domaine des bases, et deux domaines ratés de suite l'arrêtent. Un domaine réussi rend ses notions débutantes **connues** : elles n'attendent plus le Tour et comptent comme prérequis satisfaits ; leurs nouvelles cartes passent après les autres (en « apprendre », avant tout ; en « préparer », après la priorité). Une notion connue n'est pas acquise : la maîtrise, l'indice de préparation et FSRS ne voient que les vraies révisions. Refaire le test ajoute ; l'annuler retire toutes les notions connues du sujet.
- Sous une réponse fausse, « Revoir la leçon » ; et par sujet, un carnet des cartes ratées dans la semaine, à refaire sans rien enregistrer (ADR 0057).
- Le compte à rebours avant l'entretien (ADR 0066) : une date par sujet suivi, facultative ; un plan par semaine des notions essentielles encore à acquérir, la dernière semaine pour réviser ; en avance, dans les temps ou en retard.
- Arrêter de suivre un sujet ne supprime pas la progression : ses cartes ne sont plus proposées, et elles reviennent si on le suit de nouveau.

### 6.2 Répétition espacée : FSRS
- Utiliser l'algorithme **FSRS** (celui des versions récentes d'Anki). État par couple (utilisateur, carte) : stabilité, difficulté, date d'échéance, nombre de révisions, nombre d'oublis, état (nouvelle, en apprentissage, en révision, réapprentissage).
- L'algorithme est implémenté (ou intégré via une bibliothèque, à évaluer en phase 1 et à consigner dans un ADR) dans le **domaine**, en Java pur, avec des tests qui vérifient les intervalles produits sur des scénarios connus.
- Chaque réponse est enregistrée dans un **journal de révision** append-only (permettra de réentraîner les paramètres FSRS et de produire des statistiques).

### 6.3 Gamification
- **XP** (ADR 0035, elle a remplacé les points de la phase 1) : attribuée à chaque révision, quelle que soit la note, selon l'effort du format (un exercice de code vaut quatre questions de cours), avec un bonus pour une réussite corrigée par le serveur. Chaque sujet a son XP et son niveau. Stockée comme des **événements** dans un registre append-only (`points_ledger`, qui a gardé son nom) ; un total est une somme ou une projection, jamais un compteur modifié en place.
- **Streak** : un jour compte si l'utilisateur a terminé au moins un objectif minimal (par exemple 10 cartes) **dans son fuseau horaire**. Un jour manqué remet le streak à zéro, sauf s'il est couvert par un **gel de streak** (ADR 0036) : chaque série de 7 jours en rapporte un, 2 au plus en réserve, consommé automatiquement un jour manqué.
- La gamification ne doit jamais pousser à bâcler : pas d'XP pour aller plus vite en révision personnelle.
- **Gamification v2** (phase 3 ter, ADR 0025) : carte des compétences par sujet, **maîtrise par notion** (mémoire FSRS et diversité des formats réussis), XP par sujet (plus pour les formats exigeants, jamais pour la vitesse), quêtes du jour et de la semaine qui font varier les formats, succès, gel de streak.
- **Partage** : cartes de partage (chapitre maîtrisé, podium, promotion) et **profil public de compétences**, **privé par défaut** (RGPD, protection des données dès la conception), que chacun rend public ou privé à tout moment. Le profil distingue le **vérifié** (les réussites corrigées par le serveur : classé, live, défis, révisions à choix, exercices) du **déclaré** (la maîtrise des notions en révision personnelle, qui compte aussi d'anciennes auto-évaluations).
- **Classé** : un **rang par sujet** (Bronze → Argent → Or → Platine → Diamant → Maître, en divisions), cote Glicko-2 cachée, matchs de placement, saisons aux récompenses cosmétiques ; duels asynchrones d'abord, classé en direct ensuite ; uniquement des formats corrigés par le serveur, questions adaptées au niveau (cote de difficulté des cartes).
- **Points de ligue** (ADR 0083, qui révise l'ADR 0046) : la cote reste cachée ; par sujet, des points visibles, de 0 à 100 par division, gagnés (10 à 40) ou perdus (10 à 30) à chaque duel selon l'écart entre la cote et le rang affiché. À 100, la promotion, le surplus reporté, puis un rang protégé pendant 3 duels ; à 0 point et une défaite, la rétrogradation, à 75 points ; en Maître, des points sans plafond. Le placement fixe le rang et les points ; une saison les fait repartir. L'**échelle** d'un sujet ne nomme que les profils publics : les autres y sont anonymes, et chacun y voit sa place.
- **Défi du jour** (ADR 0067) : par sujet publié, cinq questions de difficulté croissante, les mêmes pour tous au même jour (celui de chacun, dans son fuseau) ; une tentative, avec un compte ; une fois fini, le score et les chiffres du jour (agrégés), un résultat à partager sans les réponses. Ni FSRS, ni XP, ni série : il mesure, il n'entraîne pas.
- **Amis** (ADR 0081) : on devient amis par un lien d'invitation (7 jours, 50 amis au plus), jamais par une recherche ; un ami ne voit que le nom affiché, les jours tenus de la semaine et ce que la série et la quête exigent. Une **série à deux** par ami, calculée à la lecture, qu'un gel ne prolonge pas ; une **quête à deux** par semaine (leçons, révisions ou jours tenus), dont l'XP est versée une fois à chacun ; une **ligue de la semaine** sans promotion ni relégation.

### 6.4 Groupes (phase 2)
- Un créateur crée un groupe, génère un lien d'invitation (expirant), définit : sujets et thèmes inclus, types de cartes, objectif quotidien, visibilité du classement (nominatif, anonymisé, désactivé).
- Classement hebdomadaire basé sur la régularité et l'XP.
- Défis de groupe : une série de cartes commune, avec un délai de réponse par carte.

### 6.5 Mode live (phase 3)
- Partie synchronisée façon quiz, sur un sujet choisi par l'hôte : un hôte lance, les membres rejoignent, chaque question a un chrono court, points selon la justesse et la rapidité, classement en direct.
- Tous les formats à choix, corrigés par le serveur (ADR 0063).
- Une **partie à code** (ADR 0080) se joue hors d'un groupe : de 1 à 5 sujets publiés, un code à six chiffres valable jusqu'au départ, des réglages que l'hôte change en salle d'attente (nombre de questions, temps par question), un hôte qui joue ou qui présente, « Passer à la réponse », et « rejouer » avec les mêmes joueurs.
- Elle se rejoint aussi **sans compte** (ADR 0082), avec un pseudo, sauf si l'hôte la réserve aux comptes. L'hôte a toujours un compte ; un invité ne règle, ne lance ni ne rejoue, et ne devient jamais l'hôte. Son résultat est gardé sous « Invité », sans son pseudo.

### 6.6 Le Tour (phase 3 quater, ADR 0037)
- Deux publics : quelqu'un qui programme déjà dans un autre langage suit le Tour de ce langage, au niveau du Go Tour ; quelqu'un qui n'a jamais programmé suit « Programmer de zéro ».
- Une page appartient à une notion : un texte pour découvrir, un exemple à modifier et à exécuter, et parfois un « À toi » dont le serveur compare la sortie à celle attendue. L'ordre est celui du référentiel.
- Le **chemin** d'un sujet (porte « Apprendre », ADR 0077) range le Tour en **unités** (ses chapitres) et en **leçons** (ses notions) : terminées, en cours, à venir. Il met en avant la leçon suivante sans rien verrouiller : une leçon à venir s'ouvre.
- Une **leçon**, ce sont les pages de la notion, puis ses questions, une à la fois, chacune avec son verdict ; à la fin, « Leçon terminée ! », ou les questions à refaire.
- Sur un écran large, la page a deux colonnes : le cours à gauche, avec « Teste-toi » (des questions de la notion à retourner), le code à droite (ADR 0050).
- Une notion se valide à la fin de sa dernière page, en répondant juste à ses 2 ou 3 questions, toutes, corrigées par le serveur ; elle reste validée. Ces réponses ne sont pas enregistrées comme des révisions : FSRS ne voit que les vraies révisions, espacées.
- Pour qui apprend, valider une notion dans le Tour l'ouvre à la révision (ADR 0059).
- Qui programme déjà peut passer le **test de niveau** (ADR 0068), au premier login ou depuis le sommaire : le Tour saute les bases qu'il y montre, marquées « Connue » dans le sommaire, et « Commencer le Tour » part de la première notion à découvrir.
- En fin de chapitre, ses exercices ; depuis chaque page, « S'entraîner » ouvre toutes les cartes de la notion, corrigées par le serveur quand leur format le permet, sans rien enregistrer (ADR 0038).
- Chaque langage a son Tour, fait de contenu seulement ; un nouveau langage demande aussi son image de bac à sable.

### 6.7 La révision intensive (ADR 0078)
- De 1 à 5 sujets publiés, mélangés, pour un poste visé (junior, confirmé, senior), qui règle le niveau et la priorité des notions tirées ; sans fin : on arrête quand on veut.
- Le serveur corrige chaque réponse. Avec « formuler d'abord », la question s'affiche sans ses choix : on écrit sa réponse, qui ne quitte pas l'appareil, puis les choix apparaissent.
- Le bilan range les notions de la séance : à retravailler, ou solides.
- Rien dans FSRS, ni XP, ni série : le serveur ne garde qu'un compteur par jour.
- Sans « Plus », 20 réponses corrigées par jour (celui de chacun, dans son fuseau) ; l'écran dit ensuite que ça repart le lendemain.

### 6.8 « Plus » et les codes d'accès (ADR 0079)
- « Plus » est un droit attaché au compte, avec une date de fin. Il lève la limite du jour de la révision intensive, et rien d'autre pour l'instant : l'examen blanc et le compte à rebours restent gratuits.
- Seuls des **codes d'accès** l'ouvrent : un admin en crée des lots (des jours de Plus, un nombre d'utilisations, une expiration), les révoque, et ne voit les codes qu'à leur création. Un code prolonge un droit en cours depuis sa fin.
- Dix codes ratés en une heure bloquent le compte une heure au plus.
- Ni prix, ni achat : le paiement attend la bêta (2.3).

---

## 7. Modèle de données (première ébauche, à affiner)

Tables principales de la V1 (noms en anglais, `snake_case`, identifiants UUID v7 ou séquences, à décider en ADR) :
- `subject` (id stable, slug unique, title, category, position, status, created_at) : un sujet du catalogue (2.5)
- `theme` (id, subject_id, slug, title, position) : slug unique **au sein du sujet**
- `card` (id stable, theme_id, type, created_at, retired_at)
- `card_version` (id, card_id, version, question, answer, payload JSON pour les choix ou le code, created_at)
- `app_user` (id, oidc_subject unique, display_name, timezone, created_at)
- `followed_subject` (user_id, subject_slug, followed_at) : les sujets suivis, qui alimentent les révisions (ADR 0014)
- `review_state` (user_id, card_id, stability, difficulty, due_at, reps, lapses, state, last_review_at) : clé primaire (user_id, card_id)
- `review_log` (id, user_id, card_id, card_version_id, rating, reviewed_at, elapsed_ms, request_id unique)
- `points_ledger` (id, user_id, amount, reason, subject_slug, source_id, occurred_at) : le registre de l'XP (ADR 0035)
- `daily_activity` (user_id, local_date, cards_reviewed, goal_reached) : base du calcul du streak

Phases suivantes : `study_group`, `group_member`, `group_settings`, `group_invitation`, `challenge`, `live_game`, `live_game_player`, `organization`. Refonte « trois portes » : `drill_activity`, `plus_entitlement`, `access_code_batch`, `access_code`, `friendship`, `friend_invitation`, `duo_quest`. Le détail des modules et des migrations est dans `docs/architecture.md`.

Toute évolution du schéma passe par une migration Flyway versionnée, rétrocompatible avec la version du code précédente (ajouter avant de supprimer).

---

## 8. Stratégie de tests

| Niveau | Ce qu'on teste | Outils |
|---|---|---|
| Unitaire (le plus nombreux) | domaine : FSRS, calcul des streaks, XP, parseur Markdown (sur des extraits de chaque document de référence) | JUnit, AssertJ |
| Intégration | repositories, migrations, endpoints REST, sécurité (accès refusé aux ressources d'autrui) | `@QuarkusTest`, REST Assured, PostgreSQL réel via Dev Services/Testcontainers |
| Architecture | règles de dépendances entre couches et modules | ArchUnit |
| Frontend | composants et hooks | Vitest, Testing Library |
| Bout en bout | quelques parcours critiques (se connecter, essayer sans compte, réviser une session, voir son streak), l'accessibilité des pages principales dans les deux thèmes, et la vitesse des pages publiques sur un téléphone lent simulé | Playwright, axe-core |

Règles : chaque bug corrigé reçoit un test qui le reproduit ; pas de `Thread.sleep` dans les tests ; le temps est piloté par un `Clock` fixe ; la couverture est un indicateur, pas un objectif.

---

## 9. Feuille de route

Chaque phase se termine par une démo fonctionnelle, une CI verte, la documentation à jour et une rétrospective courte (ce qui a marché, ce qu'on change).

### Phase 0 : fondations ✅
- Dépôt monorepo : `backend/`, `frontend/`, `content/`, `docs/`, `infra/` (compose local).
- Projet Quarkus, structure de modules, premier test ArchUnit, Spotless, profil de dev avec PostgreSQL et Keycloak en Dev Services.
- Projet React + TypeScript + Vite, lint, tests, PWA minimale.
- CI GitHub Actions (build + tests backend et frontend).
- ADR 0001 (monolithe modulaire) et ADR 0002 (stack).
- **Terminé quand** : `./mvnw quarkus:dev` et `npm run dev` lancent tout en local, un endpoint `/api/v1/health` est appelé par le front, la CI est verte.

### Phase 1 : MVP révision solo
1. ✅ Parseur et import du contenu (avec rapport), consultation des thèmes et cartes.
2. ✅ Authentification OIDC de bout en bout, création du profil au premier login.
3. ✅ Session de révision avec auto-évaluation et planification FSRS.
4. ✅ Points, objectif quotidien et streak.
5. ✅ Tableau de bord personnel (cartes dues, streak, progression par thème).
6. ✅ Parcours de bout en bout (Playwright) et rétrospective.
7. Déploiement sur l'hébergeur choisi, observabilité de base : **après l'étape 1 de la phase 1 bis** (voir ci-dessous), détaillé dans « Le déploiement », après la phase « Avant le déploiement ».
- **Terminé quand** : quelques testeurs peuvent réviser chaque jour sur mobile ; on mesure combien reviennent après 7 jours.

### Phase 1 bis : catalogue multi-sujets ✅
Faire de Recallio un catalogue de sujets (2.5), avec Java et Go comme premiers sujets.

**L'étape 1 doit précéder le premier déploiement** : elle change l'identité des cartes (le sujet y entre). Aujourd'hui, sans utilisateur réel, ce n'est qu'un réimport ; après le déploiement, cela ferait perdre leur progression aux testeurs.

1. ✅ **Sujets dans le modèle et import par sujet**.
   - Contenu : table `subject`, en-tête de document (5.4), thèmes rattachés à un sujet (slug préfixé par le sujet).
   - Identité : identifiants des thèmes et des cartes préfixés par le sujet.
   - Import : retraits limités au sujet importé, chapitre des questions pièges reconnu à son titre ; import de Java et de Go.
   - ADR 0013 : modèle multi-sujets et en-tête des documents.
2. ✅ **Catalogue par sujet (API et PWA)**.
   - API : `GET /api/v1/subjects`, puis les thèmes et les cartes d'un sujet ; brouillons visibles des seuls admins.
   - PWA : pages *Sujets* → *Thèmes* → *Cartes*, regroupées par catégorie ; coloration syntaxique selon le langage du bloc de code.
3. ✅ **Sujets suivis**.
   - Choix des sujets au premier login (écran d'accueil) et dans le profil.
   - File de révision limitée aux sujets suivis, filtre par sujet, quota de nouvelles cartes réparti entre eux.
4. ✅ **Tableau de bord par sujet** : progression par sujet, puis par thème dans chaque sujet.
5. ✅ **Outillage du contenu**.
   - `content/README.md` (guide de rédaction et liste de contrôle).
   - Contrôle du contenu en CI (tous les documents parsés, échec sur anomalie).
   - Écran admin des brouillons (le catalogue lui-même : un admin y voit les brouillons, badge « Brouillon », depuis l'étape 2), et documentation de la procédure « ajouter un sujet » (`content/README.md`, section 7). Job CI `content` dédié au contrôle des documents.
- **Terminé quand** : un utilisateur suit Java et Go, révise les deux dans la même session et voit sa progression par sujet ; ajouter un troisième sujet ne demande qu'une pull request de contenu.

Ensuite, chaque nouveau sujet (5.5) est une pull request de contenu, qui peut avancer en parallèle des phases suivantes.

### Phase 2 : groupes ✅
Groupes, invitations, réglages (dont les sujets du groupe), classements (Valkey/Redis introduit ici si nécessaire), défis de groupe, cartes QCM.

1. ✅ **Groupes et membres** : créer un groupe, voir ses groupes et leurs membres, quitter, retirer un membre, supprimer (ADR 0015).
2. ✅ **Invitations** : lien d'invitation expirant, rejoindre un groupe par ce lien (ADR 0016).
3. ✅ **Réglages du groupe** : sujets et thèmes inclus, types de cartes, objectif quotidien, visibilité du classement (nominatif, anonymisé, désactivé) ; réviser avec le groupe.
4. ✅ **Classement hebdomadaire** : régularité et points (en SQL ; Valkey seulement si un besoin réel apparaît). Calculé par le module `gamification` (ADR 0018).
5. ✅ **Cartes QCM** (`MULTIPLE_CHOICE`) : format dans les documents, correction automatique (ADR 0019).
6. ✅ **Défis de groupe** : une série de QCM commune, avec un délai de réponse par carte mesuré par le serveur (ADR 0020).
- **Terminé quand** : une équipe crée son groupe, invite ses membres, révise les mêmes sujets et suit son classement de la semaine.

### Phase 3 : mode live ✅
WebSockets, parties synchronisées, chrono, classement en direct, tests de charge simples.

1. ✅ **Salle d'attente en temps réel** : WebSockets Next authentifié par le JWT (sous-protocole), tout membre ouvre une partie sur un sujet du groupe, les membres la rejoignent et se voient en direct (ADR 0021).
2. ✅ **Déroulé synchronisé** : l'hôte démarre ; la même question pour tous, au même moment, chrono commun mesuré par le serveur ; correction révélée, puis question suivante ; reprise après reconnexion (ADR 0022).
3. ✅ **Points et classement en direct** : justesse et rapidité, classement après chaque question, podium final, résultats conservés (ADR 0023).
4. ✅ **Robustesse et charge** : départ de l'hôte, déconnexions, parties abandonnées, limites ; test de charge simple et métriques (ADR 0024).
- **Terminé quand** : les membres d'un groupe jouent ensemble une partie live de bout en bout, sur mobile, et le classement s'affiche en direct.

### Phase 3 bis : refonte du contenu (ADR 0025) ✅
Faire du contenu un référentiel complet, pour apprendre, préparer un entretien ou entretenir son niveau (5.5).

1. **Référentiel et modèle** : ✅ le référentiel Java (toutes les notions, niveaux, priorités, prérequis) vérifié en CI ; ✅ découpage des chapitres hors Java en sujets propres ; ✅ dossier de sujet, un fichier YAML par notion, cartes à clé explicite (ADR 0026) ; ✅ migration sans perte des cartes Java vers les notions.
2. ✅ **Nouveaux formats texte** : vrai ou faux, bug à corriger, compléter le code (ADR 0027).
3. ✅ **Contrôles du contenu en CI** : matrice par notion et couverture du référentiel par priorité, publiées dans le résumé du job `content` (non bloquantes jusqu'au pilote) ; exécution de chaque « qu'affiche ce code » avec JShell, comparée à sa vérification `check` (ADR 0028).
4. ✅ **Exercices de code** : ✅ format en dossier (énoncé, fichiers de départ, solution, tests), import et consultation, auto-évalués en attendant le bac à sable (ADR 0029) ; ✅ **bac à sable d'exécution** (avancé depuis la phase 5 : service `runner` et conteneurs jetables, ADR 0030) et vérification de chaque exercice en CI ; ✅ correction par les tests en révision (essayer, puis rendre ; ADR 0030) ; ✅ éditeur multi-fichiers dans la PWA (CodeMirror 6, un onglet par fichier, chargé à la demande).
5. ✅ **Parcours** : ✅ un parcours par sujet suivi, apprendre (prérequis, déblocage), préparer un entretien, entretenir son niveau (ADR 0032) ; ✅ leçons avant la première carte et carte du parcours ; ✅ deux cartes d'une même notion pas le même jour (ADR 0031).
6. ✅ **Pilote** : deux ou trois chapitres Java complets en priorité 1, pour valider la matrice et la qualité des brouillons (✅ « Premiers pas », « Types et variables » et « Opérateurs », 20 notions déclarées complètes et vérifiées en CI ; bilan dans `docs/retro/pilote-contenu.md`) ; puis la production (✅ Java : toutes les notions complètes, toutes priorités, 4 cartes par format ; bilan dans `docs/retro/production-java.md`).
- **Terminé quand** : un débutant suit le parcours Java de bout en bout sur les notions de priorité 1, en codant dans l'application.

### Phase 3 ter : gamification v2, partage, classé (ADR 0025) ✅
Carte des compétences, maîtrise par notion, XP, quêtes, succès, gel de streak ; indice de préparation, examen blanc, signalement des erreurs, rappels ; cartes de partage et profil public (privé par défaut) ; classé par sujet : duels asynchrones, rangs, placement, cotes des cartes, puis saisons et classé en direct.

**Gamification v2, en révision personnelle**
1. ✅ **Maîtrise par notion** : nouvelle, découverte, acquise, maîtrisée, experte, d'après la mémoire FSRS et les formats réussis ; donnée par la carte du parcours, avec ce qui mène au niveau suivant (ADR 0034).
2. ✅ **Carte des compétences** (PWA) : la page du parcours range les notions par domaine, chacun avec la barre de maîtrise de ses notions, et le domaine où l'on en est se déplie d'emblée ; chaque notion dit ce qui mène au niveau suivant ; un résumé par sujet sur le tableau de bord.
3. ✅ **XP par sujet** (ADR 0035) : l'XP remplace les points ; une XP de base à chaque révision, quelle que soit la note, et un bonus pour une réussite corrigée par le serveur, plus fort pour les formats exigeants ; jamais liée au temps. Un niveau par sujet, sur le tableau de bord.
4. ✅ **Gel de streak** (ADR 0036) : gagné avec le streak, consommé automatiquement un jour manqué.

**Le Tour** (phase 3 quater, ci-dessous) **s'intercale ici** : les quêtes et les succès pourront le récompenser (« lire 3 pages », « finir le chapitre Concurrence »).

5. ✅ **Quêtes du jour et de la semaine** (ADR 0040) : trois par jour, deux par semaine, calculées pour chaque utilisateur ; elles font varier les formats et récompensent le Tour, jamais la vitesse, et rapportent leur XP une fois.
6. ✅ **Succès**, débloqués une seule fois (ADR 0040) : régularité, exercices, sujets, Tour et quêtes ; sur le profil.

**Préparation et qualité**

7. ✅ **Indice de préparation** par sujet (ADR 0041) : la part des notions essentielles (priorité 1) acquises et maîtrisées, comme le « prêt pour l'examen » d'Ornikar ; prêt à partir de 80 %, sur le tableau de bord.
8. ✅ **Examen blanc** : une simulation d'entretien chronométrée, sur des formats corrigés par le serveur, avec une note et le corrigé à la fin (ADR 0044) : 20 questions au plus, une minute chacune, les notions essentielles d'abord ; rien dans FSRS.
9. ✅ **Signaler une erreur** sur chaque carte et chaque page du Tour : le contenu rédigé par Claude aura des erreurs, les utilisateurs doivent pouvoir les remonter (ADR 0042, module `feedback`) ; les admins les traitent depuis leur profil.
10. ✅ **Rappels** : des notifications de la PWA, sur acceptation, pour garder l'habitude (« Ta série de 12 jours t'attend ») ; Web Push implémenté avec le JDK (RFC 8291, 8292), un rappel par jour au plus, à l'heure choisie, si l'objectif n'est pas atteint (ADR 0047, module `notification`).

**Partage**

11. ✅ **Profil public de compétences**, privé par défaut ; le vérifié séparé du déclaré (ADR 0043) : une adresse choisie, `/u/<adresse>`, lisible sans compte.
12. ✅ **Cartes de partage** : chapitre maîtrisé, podium, promotion (ADR 0045) : une image dessinée dans le navigateur, confiée au partage du téléphone ; la promotion arrive avec le classé.

**Classé** (ADR 0046, module `ranked`)

13. ✅ **Cote de difficulté des cartes**, sur les réponses corrigées par le serveur : une cote Glicko-2 par carte, qui apprend des révisions et des duels.
14. ✅ **Cote et rang par sujet, duels asynchrones** (backend) : cote Glicko-2 cachée, rangs en divisions, matchs de placement ; 5 questions près du niveau, 30 secondes chacune mesurées par le serveur.
15. ✅ **Duels dans la PWA** : la page « Classé » (rangs, placement, insignes, derniers duels) et le duel ; la promotion se partage.
16. ✅ **Saisons** : un trimestre civil ; la cote se rapproche de 1500 de moitié, le placement recommence, le meilleur rang reste en insigne.
17. ✅ **Classé en direct** : une file par sujet, deux joueurs présents appariés dans un duel joué en même temps, suivi par interrogation du serveur.
- **Terminé quand** : un utilisateur suit sa maîtrise notion par notion, gagne de l'XP et des succès, sait s'il est prêt pour son entretien, partage un profil de compétences, et monte de rang en duel sur un sujet.

### Phase 3 quater : le Tour, apprendre un langage (ADR 0037) ✅
Apprendre un langage pas à pas, comme sur le Go Tour, et valider chaque page, comme sur Ornikar (6.6). Elle passe entre les étapes 4 et 5 de la phase 3 ter.

1. ✅ **Le mode « programme » du runner** : compiler et lancer un programme, renvoyer ses sorties et son code de sortie, dans le même bac à sable ; en Go, tout paquet standard est permis (index des modules désactivé).
2. ✅ **Le format des pages** : le bloc `tour` des notions (texte, exemple, « À toi »), leur import, et la CI qui joue chaque exemple et chaque « À toi » dans le bac à sable ; les pages du premier chapitre Go (6 pages, 3 « À toi »), pour éprouver le format.
3. ✅ **L'API du Tour** : le sommaire et les pages d'un sujet, publics comme le catalogue, et `POST /api/v1/playground-runs`, une exécution à la fois par utilisateur, exercices compris.
4. ✅ **Le Tour dans la PWA** : le sommaire et la page (texte, éditeur, « Exécuter », sortie, précédent et suivant), sur mobile aussi ; lisible sans compte, « Exécuter » demande de se connecter.
5. ✅ **Valider une notion** : ✅ les questions de vérification, corrigées par le serveur, et les notions validées, marquées dans le sommaire ; ✅ la reprise où l'on s'est arrêté (« Reprendre le Tour ») ; ✅ « S'entraîner sur cette notion » : un entraînement libre, non enregistré, plutôt qu'un filtre de la file de révision qui contredirait l'ADR 0031 (ADR 0038).
6. ✅ **« À toi » et exercices** : la sortie de l'utilisateur comparée sur le serveur à celle attendue, qui ne quitte pas le backend (`POST /api/v1/me/tour/{s}/{notion}/tasks`) ; les exercices de fin de chapitre dans le sommaire et sur la dernière page du chapitre, ouverts dans l'entraînement de leur notion (ADR 0038).
7. ✅ **Le Tour Go** : une page par notion débutante, et les premières notions de concurrence (channels fermés, `select`, délais, pool de workers, pipelines, sémaphores) : 81 notions, 81 pages, 29 « À toi », toutes jouées dans le bac à sable par `TourTest`.
8. ✅ **Le Tour Java** : une page par notion débutante, de « Bienvenue » aux annotations : 106 notions, 106 pages, 19 « À toi », en fichiers source compacts Java 25 quand c'est possible, toutes jouées dans le bac à sable.
9. ✅ **Programmer de zéro** : le sujet (en brouillon), son référentiel de 23 notions, leurs leçons et leurs cartes, et son Tour, en Java 25 (ADR 0039).
10. ✅ **Parcours de bout en bout et rétrospective** : l'e2e lit, exécute, reprend, valide, s'entraîne et vérifie un « À toi » ; bilan dans `docs/retro/le-tour.md`.
- **Terminé quand** : quelqu'un qui programme dans un autre langage apprend Go ou Java dans le Tour, en exécutant chaque exemple et en validant chaque notion, et quelqu'un qui n'a jamais programmé suit « Programmer de zéro ».

### Avant le déploiement : retours du test local
Le propriétaire a testé l'application en local avant de la déployer ; ses retours passent avant le déploiement.

1. ✅ **Session de révision** : un sujet à la fois, une durée, un mode « questions corrigées », un quota de nouvelles cartes par sujet, et des cartes qui se retournent, avec « Je savais » ou « Je ne savais pas » (ADR 0048).
2. ✅ **Refonte du front**, pour une interface qui n'ait pas l'air générée et qui retienne les utilisateurs : la piste « Coach », choisie parmi trois (ADR 0049, 0050).
   1. ✅ **Design system** :
      - tokens sémantiques, clairs et sombres, à la place de la palette par défaut ;
      - Lexend et JetBrains Mono servies par l'application ;
      - icônes Phosphor à la place des émojis ;
      - une recette de bouton ;
      - un test qui garde ces règles (ADR 0049).
   2. ✅ **Navigation** : une barre en bas sur mobile, un menu sur ordinateur, le Tour dans « Apprendre » ; le profil sous son nom, la déconnexion dans le profil.
   3. ✅ **Accueil** à une seule action (« Continuer : Java · 10 min ») autour de l'anneau de l'objectif du jour, et une fin de session qui marque (célébration, XP gagnée, « Encore 5 minutes »).
   4. ✅ **Révision** dans le nouveau style : cartes, gestes et raccourcis clavier, verdict animé, sons et vibrations à activer dans le profil.
   5. ✅ **Le Tour en deux colonnes** : le cours à gauche, avec des questions à retourner (« Teste-toi ») ; le code à droite.
   6. ✅ **Essai sans compte** (cinq questions corrigées par le serveur, rien d'enregistré), et le temps par jour choisi à l'inscription : la première session part aussitôt.
   7. ✅ **Notifications et installation** de la PWA, demandées à la fin d'une session : notre question d'abord, celle du navigateur ensuite ; l'installation à partir de la deuxième visite.
   8. ✅ **Les autres écrans** dans le nouveau style, avec le tutoiement partout, messages d'erreur du backend compris.
   9. ✅ **Accessibilité et performances** contrôlées en CI : axe-core dans les parcours de bout en bout, la compression par nginx, un budget de 300 Ko pour le JavaScript de l'ouverture.
   10. ✅ **Mesure de la rétention** à 1, 7 et 30 jours, sur une page des admins.
3. ✅ **Sujets en brouillon** : les 19 sujets sortis du document Java ne sont visibles que des admins jusqu'à leur réécriture en dossiers de notions (ADR 0050).
4. ✅ **Des choix pour toutes les questions** (ADR 0051) : le serveur corrige chaque carte, plus d'auto-évaluation.
   1. ✅ **Pilote** : les choix sur tous les formats, mélangés à l'affichage, vérifiés en CI pour le code ; « Programmer de zéro » et le chapitre Java « Premiers pas » convertis.
   2. ✅ **Java** : toutes les cartes converties, au tutoiement (3 713 cartes reçoivent leurs choix ; le sujet sort du cliquet de qualité, à zéro infraction).
   3. ✅ **Go**, puis la fin de l'auto-évaluation : choix obligatoires, mode « questions corrigées » retiré, défis, live, duels et examen blanc ouverts à tous les formats (✅ Go : toutes les cartes converties, au tutoiement ; ✅ la fin de l'auto-évaluation, ADR 0063).
5. ✅ **Les pages Cours, Tour et Révisions** (ADR 0052) :
   - la navigation devient Accueil, Cours, Tour, Révisions et Jouer ;
   - chaque page s'ouvre sur les sujets par catégorie, avec leur logo, ceux en préparation en « work in progress » ;
   - le cours d'un sujet, leçon par leçon ;
   - la catégorie Cybersécurité, et les langages annoncés ;
   - un premier login guidé par le but, qui conduit qui apprend au Tour.
6. ✅ **Relier le Tour à la révision** (ADR 0059) : en parcours « apprendre », une notion qui a des pages dans le Tour n'entre en révision qu'une fois validée dans le Tour.
7. **Quatre nouveaux sujets complets**, prêts à l'emploi (référentiel, leçons, cartes à choix, exercices), livrés par priorité :
   1. ✅ **C++** : son bac à sable (GCC 14, doctest, ADR 0053) ; son référentiel (335 notions) ; toutes les notions, des priorités 1 à 4, avec le Tour et les exercices (7 656 cartes) ; reste à le relire dans l'application, puis à le publier.
   2. ✅ **Spring Boot**, puis **Quarkus** : des exercices jugés par `@SpringBootTest` et `@QuarkusTest`, dans un bac à sable qui embarque le framework (✅ Spring Boot dans le bac à sable Java, ADR 0060 ; ✅ son contenu : 99 notions, 2 004 cartes, 11 exercices ; ✅ Quarkus dans le bac à sable Java, ADR 0061 ; ✅ son contenu : 91 notions, 1 780 cartes, 12 exercices). Les deux restent à relire dans l'application avant d'être publiés.
   3. ✅ **Python** : son bac à sable, puis le contenu et le Tour (✅ le bac à sable : Python 3.14 et pytest, ADR 0062 ; ✅ le contenu : 176 notions, 3 712 cartes, 53 pages du Tour, 24 exercices) ; reste à le relire dans l'application, puis à le publier.
8. **Retours de l'audit** du 2026-11-10 (`docs/audit-2026-11.md`, où chaque numéro ci-dessous est détaillé), une PR par étape :
   1. ✅ **Correctifs d'interface** (1 à 4) : débordement sur mobile, « API : UP », libellé du Tour, éditeur du Tour remonté sur mobile.
   2. ✅ **Qualité des cartes** (18 à 24) : règles vérifiées en CI, guide de rédaction, notion affichée sur la carte, pilote corrigé.
   3. ✅ **Poids du front** (12, 13) : routes chargées à la demande, coloration limitée aux langages utilisés.
   4. ✅ **Sécurité** (14 à 16) : Content-Security-Policy, limite de débit sans compte, ADR sur les réponses publiques.
   5. ✅ **Suppression de compte et export des données** (17) : chaque module répond de ses données par un port (ADR 0056).
   6. ✅ **Ergonomie** (5, 7 à 10) : filet d'erreur, icônes de la PWA, fraîcheur des données, chapitres repliés, profil en sections. L'accueil d'un nouveau venu (6) passe à l'étape 8.9.3, qui refait l'accueil.
   7. ✅ **Apprendre de ses erreurs** (27, 35) : « Revoir la leçon » sous une réponse fausse, et un carnet des erreurs de la semaine, à refaire sans rien enregistrer (ADR 0057). L'annulation de la dernière réponse (38) est abandonnée : elle contredit l'ADR 0051.
   8. ✅ **Avant la bêta** (25, 26, 34, 40, 44) : compte à rebours avant l'entretien, défi du jour, test de niveau, référencement, parcours mesuré. Une PR par étape :
      1. ✅ **Parcours mesuré** (44) : visite, essai, compte créé, première révision, par semaine, sur la page des admins (ADR 0064).
      2. ✅ **Référencement** (40) : balises de partage et image d'aperçu, `robots.txt`, plan du site produit par le backend, à l'origine publique `PUBLIC_ORIGIN` (ADR 0065).
      3. ✅ **Compte à rebours avant l'entretien** (25) : une date par sujet suivi, les notions essentielles à acquérir réparties par semaine (la dernière pour réviser), en avance ou en retard, sur le tableau de bord et au premier login (ADR 0066).
      4. ✅ **Défi du jour** (26) : par sujet publié, les mêmes cinq questions pour tous au même jour (celui de chacun), de la plus facile à la plus difficile, une tentative avec un compte, les chiffres du jour une fois fini, un résultat à partager sans les réponses ; sur la page Jouer et l'accueil (ADR 0067).
      5. ✅ **Test de niveau** (34) : deux questions par domaine des bases, arrêté par deux domaines ratés de suite ; les notions des domaines réussis sont connues, sautées dans le Tour et servies après le reste en révision, sans être acquises ; au premier login (« je connais déjà un autre langage ») et depuis le sommaire du Tour, annulable (ADR 0068).
   9. ✅ **Refonte « Rico »** (47 à 57) : la direction ludique retenue le 2026-11-10, en clair et en sombre, avec tout ce qui ne coûte que du temps. L'ADR 0058 la décide et révise l'ADR 0049 ; une PR par étape :
      1. ✅ **Identité** (47, 48) : couleurs, Nunito, boutons en relief, Rico, thèmes clair et sombre au choix dans le profil (ADR 0058).
         Les contrastes des tokens sont calculés à chaque `npm test`, et axe-core passe aussi dans le thème sombre.
      2. ✅ **Page publique** (49) : la première question de l'essai posée dans la page, puis les chiffres du catalogue, pour qui, comment ça marche, les sujets.
      3. ✅ **Accueil connecté** (50, 6) : le mot de Rico, la carte « Aujourd'hui » avec l'anneau du jour, le chemin des domaines du sujet, cinq semaines d'activité ; pour un nouveau venu, pas de bloc à zéro avant la première carte.
      4. ✅ **Carte de révision** (51) : de grands choix au contour net, un verdict qui ne repose jamais sur la seule couleur, Rico qui réagit, un focus visible partout, et le focus qui passe sur « Carte suivante » après « Valider ».
      5. ✅ **Tous les états** (52) : chaque écran charge sous une silhouette, échoue avec un bouton « Réessayer », et dit à quoi il sert quand il est vide ; un bandeau annonce le hors-ligne. Un test refuse un état écrit à la main.
      6. ✅ **Mouvement** (53) : une page qui glisse en s'ouvrant, la carte suivante qui entre, des confettis aux moments qui comptent, Rico qui réagit ; rien ne bouge pour qui a demandé moins d'animations (un filet global, et un test).
      7. ✅ **Accessibilité et vitesse vérifiées** (54, 55) : axe-core sur les pages d'un visiteur et d'un utilisateur connecté dans les deux thèmes, aucun défilement latéral à 320 px, un lien « Aller au contenu », un titre d'onglet par page ; la vitesse mesurée en CI sur un téléphone lent simulé. Ce qu'une machine ne voit pas est dans `docs/accessibilite.md`.
      8. ✅ **Tests avec cinq utilisateurs** (56) : le protocole, les neuf tâches, la grille d'observation et le questionnaire SUS sont dans `docs/tests-utilisateurs.md` ; les séances se mènent pendant la bêta.

   10. **CI plus rapide** (58 à 62) : un run prend 13 à 17 minutes. Deux PR :
       1. ✅ le job `docker` en parallèle des autres, et seuls les jobs concernés par les fichiers modifiés (un job `changes` les désigne) ;
       2. ✅ `content` et `runner` découpés par sujet : une PR de contenu ne rejoue que les « qu'affiche ce code ? », les exercices et les pages du Tour des sujets qu'elle modifie (`-Drecallio.subjects`, calculé par le job `changes`). Le job `docker` avait déjà ses caches ; ceux du job `e2e` sont écartés : il n'est jamais le plus long.

**Ordre** : l'étape 8.10.1 d'abord, puisqu'elle raccourcit toutes les PR suivantes ; puis les étapes 8.1 à 8.7, puis la refonte (8.9), puis le contenu (7, 4.2, 4.3 et 6), puis l'étape 8.8. Les règles de l'étape 8.2 s'appliquent à tout contenu écrit ensuite. La refonte passe avant l'étape 8.8 : ses nouveaux écrans naissent ainsi dans le bon style.

Le **déploiement** (phase 1, étape 7) vient après ces phases, ci-dessous ; sa mise en service attend la refonte « trois portes » (ADR 0077). Le reste de l'audit attend les retours de la bêta.

### Le déploiement (phase 1, étape 7)
Une bêta d'abord, pour quelques testeurs ; l'ouverture à tous attend leurs retours. Deux serveurs chez OVHcloud, en Docker Compose, reliés par WireGuard (ADR 0069) : l'application (Caddy, front, backend, Keycloak, PostgreSQL) et le runner seul. Claude prépare la configuration et la procédure ; le propriétaire achète le domaine, crée les serveurs et pose les secrets. Une PR par étape :

1. ✅ **Des images prêtes à déployer** :
   - la CI les publie sur GHCR une fois `main` verte, au numéro du commit ;
   - le contenu voyage dans l'image du backend, importé au démarrage ;
   - le front reçoit l'adresse du fournisseur OIDC à son démarrage : une seule image pour tous les environnements (ADR 0069).
2. ✅ **Logs et erreurs** (33) :
   - des logs JSON en production, nginx compris, sans adresse IP ni jeton ;
   - les erreurs du backend, du runner et du front dans Sentry, sans donnée personnelle, activé par la seule présence de son DSN ;
   - les correctifs de sécurité des images de base appliqués à chaque construction (ADR 0070).
3. ✅ **Le serveur de l'application** :
   - le compose de production (`infra/production/app/`), vérifié en CI ;
   - Caddy : HTTPS et HSTS ;
   - Keycloak en mode production sous `auth.`, avec un royaume sans comptes de test, les e-mails par Brevo et la console d'administration fermée à Internet, jointe par un tunnel SSH ;
   - la procédure, dans `docs/deploiement.md` (ADR 0071).
4. ✅ **Le serveur du runner** (33) : WireGuard, pare-feu, core dumps désactivés, les images du bac à sable, deux exécutions à la fois (`infra/production/runner/`, ADR 0072) ; gVisor à essayer avant l'ouverture à tous.
5. ✅ **Les sauvegardes** (46) : chaque nuit, les deux bases chiffrées pour une clé absente du serveur, puis envoyées dans un stockage qui les verrouille 30 jours ; un battement de cœur ; la restauration et son essai (`infra/production/app/backup/`, ADR 0073).
6. ✅ **Les pages légales** : mentions légales et politique de confidentialité, publiques, liées depuis le pied de page, la page publique, l'essai, le premier login et le profil ; l'éditeur et son contact arrivent au démarrage du front (`LEGAL_PUBLISHER`, `LEGAL_CONTACT_EMAIL`), hors du dépôt (ADR 0074). Le lien depuis la page d'inscription de Keycloak vient avec son thème.

   Puis, avant la mise en service (décidé le 2026-11-24), une PR chacune :
   - ✅ **Fidélité aux maquettes « Rico »** : l'accueil, la carte de révision et la page publique rapprochés des maquettes (graisses, pastilles, chemin, verdict en panneau bas, bloc d'accroche ; note du 2026-11-24 dans l'ADR 0058) ;
   - ✅ **Le thème de la page de connexion** de Keycloak : un thème `recallio` monté dans le conteneur (feuille de style, messages au tutoiement, un seul gabarit : le pied de page), avec les liens vers les pages légales (`infra/keycloak/themes/`, ADR 0075) ;
   - ✅ **La page « Bêta » des admins** (ADR 0076) : sur trente jours, en agrégé et sans outil tiers, l'activité par jour, les sujets, les cartes les plus ratées et signalées, le Tour et l'usage de chaque fonctionnalité ; `GET /api/v1/admin/beta`, où chaque module répond de ses chiffres par le port `UsageStatistics`, et l'écran `/admin/beta`, aux graphes dessinés en SVG.
7. **La mise en service**, par le propriétaire, en suivant la liste ordonnée de `docs/deploiement.md` (section 13), **après la refonte « trois portes »** ci-dessous (décidé le 2026-11-26) :
   - le domaine, les serveurs et les secrets ;
   - le premier démarrage, les vérifications, la surveillance de la disponibilité ;
   - puis les premiers testeurs.

### La refonte « trois portes » (ADR 0077)
Le produit se raconte en trois portes : **Apprendre** (un chemin de leçons courtes), **S'entraîner** (des questions en boucle, tous sujets mélangés), **Jouer** (les mêmes questions pour tous, un chrono, un classement à partager). Les maquettes sont dans `docs/maquettes/trois-portes/` et font référence ; là où l'une contredit une règle du design system, la règle gagne. Ni vies, ni correction par IA, ni paiement. La répétition espacée ne change pas : ni une leçon, ni la révision intensive, ni une partie n'écrivent dans FSRS. Une PR par étape :

1. ✅ **Rico et les recettes** : Rico redessiné, en seize poses et une pose neutre (`Rico.tsx`, `ricoPoses.tsx`) ; les tokens des portes (« S'entraîner » reprend le bleu `info`, les tuiles d'une question en direct sont `live-a` à `live-d`) ; les recettes des maquettes dans `components/ui/` (carte en relief, surtitre et titres, pastille, segment, progression en segments, bandeau de porte). Rico ne bouge pas en boucle : la règle de l'ADR 0058 l'emporte sur la maquette.
2. ✅ **La navigation et l'accueil** : Accueil, Apprendre (`/learn`), S'entraîner (`/practice`), Jouer (`/play`), dans une barre flottante, le profil sous l'avatar ; l'accueil à une carte dominante, avec les révisions du jour ; le menu latéral sur ordinateur. Chaque écran existant est rangé sous sa porte, sans changer d'adresse ; ce que l'accueil ne montre plus (l'anneau du jour, le calendrier, la progression par sujet, le compte à rebours) est sur `/progress`.
3. **Le chemin** : les unités (les chapitres du référentiel) et leurs leçons (les notions), terminées, en cours, à débloquer ; l'écran des révisions du jour. ✅ Le chemin, sur la porte « Apprendre » : les chapitres du Tour en unités, la leçon en cours mise en avant, les autres unités repliées, les sujets à `/learn?view=catalog` (note du 2026-12-01 dans l'ADR 0077). ✅ L'écran des révisions du jour (`/review`) : les cartes à revoir, chaque sujet suivi avec ses cartes dues et ses nouvelles cartes, et « Commencer » sur le sujet qui en a le plus ; les sujets à `/review?view=catalog`. Reste son graphe des « jours qui viennent », qui demande un calcul du serveur.
4. ✅ **La leçon** : les pages de la notion (le texte, le programme à exécuter, le « À toi »), puis ses questions, une à la fois (`?step=questions` sur l'adresse d'une notion du Tour) ; le verdict en panneau, juste ou faux ; la fin de leçon. Sur ordinateur, deux colonnes. Sans la navigation sur téléphone, avec une croix pour quitter et une progression en segments (notes du 2026-12-01 dans l'ADR 0077).
5. ✅ **La révision et l'exercice** dans le nouveau style : la carte, ses verdicts, l'exercice de code (« Essayer », puis « Rendre ») et ses tests, dans leur encart (note du 2026-12-01 dans l'ADR 0077).
6. ✅ **La révision intensive** : plusieurs sujets, sans fin, corrigée par le serveur, « formuler d'abord », un bilan par notion ; rien dans FSRS (ADR 0078, qui prolonge l'ADR 0038). Le serveur : `GET /api/v1/me/drill/questions` (un tirage par graine, sans état), `POST /api/v1/me/drill/checks`, `GET /api/v1/me/drill/usage`, et un compteur par jour (`drill_activity`). L'écran, à `/practice/drill` : les réglages (de 1 à 5 sujets, le poste visé, « formuler d'abord »), la question, dont la formulation ne quitte pas l'appareil, et le bilan par notion, calculé par l'écran. À la limite du jour, l'écran dit que ça repart le lendemain ; le lien vers « Plus » vient à l'étape 9.
7. ✅ **Les parties à code** : hors d'un groupe, sur un ou plusieurs sujets, rejointes par un code à six chiffres ; les réglages, l'écran de l'hôte, le résultat après chaque réponse, le classement et son image (son ADR révise les ADR 0021 à 0024). Le serveur (ADR 0080) : le module `live` étendu, `POST /api/v1/code-games`, `/lookups` et `/joins`, les réglages, la répartition des réponses et le mouvement au classement après chaque question, `rematch`. Les écrans : « Créer une partie » (`/play/new`) et « Rejoindre avec un code » (`/play/join`) depuis la porte « Jouer » ; à `/live/<id>`, la salle d'attente et son code, la question en tuiles lettrées, le résultat après chaque réponse, l'écran de l'hôte qui présente, le podium et son image à partager, « Rejouer ».
8. ✅ **Jouer sans compte** : un invité, pour une seule partie (son ADR, et la section 4.5). Le serveur (ADR 0082) : `lookups` et `joins` ouverts sans compte, un jeton d'invité rendu une fois (`X-Guest-Token`, et le sous-protocole du WebSocket), le réglage `guestsAllowed`, 600 codes ratés sans compte par 10 minutes, la limite de débit de nginx sur les codes. Les écrans : `/play/join` et `/live/<id>` s'ouvrent sans compte ; un invité rejoint avec un pseudo, joue jusqu'au classement, et sa place (le jeton) ne vit que dans l'onglet, effacée à la fin ; l'hôte règle « Ouverte aux invités ». « Garder mon score en créant un compte » attend.
9. ✅ **« Plus » et les codes** : un droit attaché au compte, ouvert par des codes d'accès qu'un admin crée par lots ; il lève la limite quotidienne de la révision intensive (ADR 0079). Le serveur : le module `entitlement`, des codes de 25 caractères dont seule l'empreinte est gardée, un code donnant des jours de Plus (`POST /api/v1/me/plus/redemptions`), les lots des admins (`/api/v1/admin/access-code-batches`), et 20 réponses corrigées par jour en révision intensive sans Plus. Les écrans : « Plus » (`/plus`), qui n'annonce que ce qui existe, sans prix ni achat ; la saisie d'un code (`/plus/code`), vérifié puis activé ; les entrées depuis la révision intensive, le menu latéral et le profil ; les lots des admins (`/admin/access-codes`), dont les codes ne s'affichent qu'à la création.
10. ✅ **Les amis** : les invitations, la série à deux, la quête à deux, la ligue de la semaine, classée sur la régularité (son ADR, `PersonalData`, la politique de confidentialité). Le serveur (ADR 0081) : le module `friend`, le lien d'invitation (`/api/v1/me/friend-invitation`), les amis et la ligue (`/api/v1/me/friends`, `/league`), la quête à deux (`/api/v1/me/duo-quests`). Les écrans : « Amis » (`/friends`, depuis l'accueil, le menu latéral et le profil), avec la série à deux, la quête à deux, la ligue et « Inviter » ; un lien d'invitation s'ouvre à `/friends/invite`, son jeton dans le fragment de l'adresse. Les notifications « À toi ! » demanderont leur ADR.
11. ✅ **Le premier contact** : la page publique, le choix du but, le test de niveau. La page publique s'ouvre sur un bloc d'accroche où la première question de l'essai se pose, puis raconte les trois portes ; le premier login va une étape par écran (le but, le sujet, puis la date d'entretien ou le test de niveau), sans changer ce qu'il enregistre ; le test de niveau pose une question à la fois, avec ses domaines en pastilles et un verdict par domaine (note du 2026-12-03 dans l'ADR 0077).
12. ✅ **La finition** : chaque écran en sombre et sur ordinateur, les états vides et d'erreur avec Rico, l'accessibilité et la vitesse contrôlées en CI. Les écrans restés dans l'ancien style passent aux recettes (un en-tête commun `PageHeader`), l'essai sans compte devient une leçon ; `NotFoundState` et la disposition `page` de `ErrorState` ; un refus du serveur n'est plus redemandé ; l'accessibilité couvre toutes les routes dans les deux thèmes, avec un garde-fou qui échoue si une route est ajoutée sans y figurer (note du 2026-12-05 dans l'ADR 0077).
13. ✅ **Les parcours de bout en bout**, la documentation (`docs/architecture.md`, les sections 2 et 6 de ce fichier) et la rétrospective. Le parcours `three-doors` joue le critère de fin d'un trait, avec un compte créé par l'inscription : le but, une leçon, les révisions du jour, la révision intensive sur deux sujets, puis une partie à code rejointe par un invité ; le mur des 20 réponses de la révision intensive a son parcours. Ce qui attend est dans `docs/retro/trois-portes.md`.
14. ✅ **Le classé à points de ligue** (ajouté le 2026-12-02, à faire avant les étapes 12 et 13 ; son ADR révise l'ADR 0046) : la cote Glicko-2 reste cachée ; par sujet, des points de ligue visibles, de 0 à 100 dans une division, gagnés ou perdus à chaque duel selon l'écart entre la cote et le rang affiché ; à 100, la promotion, puis un rang protégé pendant trois duels ; en Maître, des points sans plafond. L'échelle d'un sujet montre ses meilleurs joueurs : seuls les profils publics y ont leur nom (ADR 0043), chacun y voit sa place. Les planches : `Classe`, `DuelResultat`, `Promotion`, `Echelle`. Le serveur (ADR 0083) : les points, la protection et le meilleur rang dans `GET /api/v1/me/ranked`, la variation gardée avec chaque duel, l'échelle à `GET /api/v1/ranked/ladders/{subject}`, la migration `V40`. Les écrans : « Classé » (`/ranked`) avec l'écu du rang, les points, la barre vers la promotion et les derniers duels ; le résultat d'un duel et sa variation ; la promotion, dont l'image se partage quand le rang change ; l'échelle d'un sujet (`/ranked/<sujet>/ladder`). L'onglet « Mes amis » de l'échelle attend : il demande de réviser l'ADR 0081.
- **Terminé quand** : un nouveau venu choisit son but, suit une leçon, fait ses révisions du jour, s'entraîne en boucle sur deux sujets, et joue une partie avec un ami qui l'a rejointe par un code.

### Phase 4 : offre entreprise
Multi-organisation (colonne `organization_id` + Row-Level Security PostgreSQL), SSO entreprise via le fournisseur OIDC, tableau de bord admin avec statistiques **agrégées**, questions privées par organisation, export, conformité RGPD (registre, suppression de compte, DPA).

### Phase 5 : options
Correction des réponses ouvertes par IA, paiement. L'exécution de code en bac à sable et la rédaction assistée par IA sont avancées en phase 3 bis (ADR 0025).

---

## 10. Décisions encore ouvertes

À trancher au moment indiqué, avec un ADR :
1. ~~Contract-first OpenAPI ou génération de la spec depuis le code (phase 0).~~ **Tranché** : code-first (ADR 0003).
2. ~~NullAway/Error Prone activés dès le départ ou plus tard (phase 0).~~ **Tranché** : dès la phase 0 (ADR 0004).
3. ~~Type des identifiants : UUID v7 ou séquences (phase 1, avant la première migration métier).~~ **Tranché** : UUID v7 (ADR 0008).
4. ~~FSRS implémenté soi-même ou bibliothèque existante (phase 1).~~ **Tranché** : FSRS-6 implémenté dans le domaine (ADR 0011).
5. ~~Fournisseur OIDC de production : managé (Zitadel Cloud, Clerk, Auth0...) ou Keycloak hébergé (phase 1, avant le déploiement).~~ **Tranché** : Keycloak hébergé sur le serveur de l'application (ADR 0069).
6. ~~Hébergeur (phase 1).~~ **Tranché** : deux VPS OVHcloud, en Docker Compose (ADR 0069).
7. ~~Nom du projet. **Provisoire** : Recallio (ADR 0005), à confirmer avant le premier déploiement public. Il ne doit pas évoquer Java seul.~~ **Tranché** : Recallio est gardé (ADR 0069), sous réserve des marques déposées (INPI, EUIPO), à vérifier avant d'acheter le domaine.
8. ~~Format du manifeste des sujets (phase 1 bis, étape 1).~~ **Tranché** : pas de manifeste, un en-tête dans chaque document (ADR 0013).
9. ~~Répartition du quota de nouvelles cartes entre sujets suivis : parts égales, ou pondération choisie par l'utilisateur (phase 1 bis, étape 3).~~ **Tranché** : parts égales, en alternant les sujets (ADR 0014) ; revu par l'ADR 0048 : un quota par sujet, et une session par sujet.
10. ~~Bac à sable d'exécution du code des joueurs : service existant (Judge0, Piston) ou exécuteur maison à conteneurs jetables (phase 3 bis, étape 4).~~ **Tranché** : exécuteur maison à conteneurs jetables, un service `runner` séparé (ADR 0030).
11. ~~Rédaction du contenu à l'échelle.~~ **Tranché** : brouillons rédigés par Claude, chaque PR de contenu relue par le propriétaire avant le merge (ADR 0025).
12. ~~Le langage du Tour « Programmer de zéro » (phase 3 quater, étape 9).~~ **Tranché** : Java 25, ses fichiers source compacts étant faits pour débuter (ADR 0039).

---

## 11. Première session

Pour notre première session en mode plan :
1. Lis ce fichier et parcours rapidement la structure des documents de contenu (titres de chapitres, format des questions).
2. Pose-moi les questions nécessaires sur les points flous.
3. Propose le plan détaillé de la **phase 0**, découpé en étapes, avec pour chaque étape : objectif, fichiers concernés, notions à comprendre, critères de fin.
4. Attends ma validation avant de détailler la première étape.
