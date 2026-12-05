# Recallio

[![CI](https://github.com/potichacha/recallio/actions/workflows/ci.yml/badge.svg)](https://github.com/potichacha/recallio/actions/workflows/ci.yml)

Application web (PWA) de révision des entretiens techniques par répétition espacée.

## Ce que fait l'application

L'application se raconte en trois portes (ADR 0077) : apprendre, s'entraîner, jouer.

- **Essayer sans compte** : une première question posée sur la page publique, puis cinq, corrigées tout de suite, avant
  de s'inscrire.
- **Commencer par son but** : débuter, apprendre un autre langage ou préparer un entretien ; Recallio conduit au Tour,
  au test de niveau ou à la révision.
- **Apprendre** : le chemin d'un sujet, leçon par leçon. Une leçon, ce sont quelques pages, le cours d'un côté et le
  code de l'autre, un programme à exécuter dans un bac à sable, puis des questions pour la valider ; « Programmer de
  zéro » pour qui n'a jamais programmé. Puis les **révisions du jour** : un catalogue de sujets (Java et Go publiés ;
  C++, Python, Spring Boot, Quarkus et « Programmer de zéro » rédigés, en brouillon ; les autres annoncés) en cartes de
  neuf formats, planifiées par FSRS, un sujet par session, pour la durée choisie. Chaque question se corrige : on
  choisit sa réponse parmi des choix mélangés, on complète le code, ou les tests jugent l'exercice.
- **S'entraîner** : la révision intensive, des questions sans fin sur plusieurs sujets, comme en entretien ; l'examen
  blanc chronométré ; le carnet d'erreurs de la semaine ; la maîtrise notion par notion et l'indice de préparation.
- **Jouer** : les parties à code, rejointes par six chiffres, même sans compte ; le défi du jour ; le classé par sujet
  (rangs, points de ligue, duels, saisons, échelle) ; les groupes, leur classement de la semaine, leurs défis et leur
  mode live.
- **Garder l'habitude** : XP par sujet, série et gels de série, quêtes, succès, amis (une série à deux, une quête à
  deux, une ligue de la semaine), rappels par notification et application installable.
- **Partager** : un profil public de compétences, privé par défaut, et des cartes de partage.
- **« Plus »** : un droit ouvert par des codes d'accès, qui lève la limite quotidienne de la révision intensive ; ni
  prix ni achat pour l'instant.

## Structure du dépôt

| Dossier | Contenu |
|---|---|
| [`backend/`](backend/) | API Quarkus (Java 25), monolithe modulaire |
| [`frontend/`](frontend/) | PWA React + TypeScript + Vite |
| [`runner/`](runner/) | Service Quarkus qui exécute le code des exercices dans des conteneurs jetables (ADR 0030) |
| [`sandbox/java/`](sandbox/java/), [`sandbox/go/`](sandbox/go/), [`sandbox/cpp/`](sandbox/cpp/), [`sandbox/python/`](sandbox/python/) | Images du bac à sable, une par langage (JDK 25, JUnit, Spring Boot et Quarkus ; Go 1.27 ; GCC 14 et doctest ; Python 3.14 et pytest), lancées par le runner |
| [`content/`](content/) | Contenu : documents Markdown (`source/`) et dossiers de sujet (`java/` : référentiel, notions, exercices) |
| [`infra/`](infra/) | `compose.yaml`, royaume Keycloak et thème de ses pages de connexion (`keycloak/themes/`, ADR 0075) pour lancer l'ensemble avec Docker ; `production/app/`, la configuration du serveur de production ([docs/deploiement.md](docs/deploiement.md)) |
| [`e2e/`](e2e/) | Parcours de bout en bout (Playwright) contre la pile Docker |
| [`docs/`](docs/) | Architecture, ADR, rétrospectives |

## Prérequis

- JDK 25 (Temurin)
- Node.js 24 LTS et npm (voir `frontend/.nvmrc`)
- Docker (les Dev Services de Quarkus lancent PostgreSQL et Keycloak)

## Lancer en local

Backend (http://localhost:8080) :

```shell
cd backend
./mvnw quarkus:dev
```

Le premier démarrage télécharge les images PostgreSQL et Keycloak (Dev Services) : compter
une à deux minutes. Docker Desktop doit être lancé.

Vérification : `curl http://localhost:8080/api/v1/health`

Frontend (http://localhost:5173), dans un second terminal :

```shell
cd frontend
npm install
npm run dev
```

La page d'accueil affiche « API : UP » quand le backend répond ; une fois connecté, elle devient le tableau de
bord (cartes dues, série, progression par thème) et le menu « Réviser » lance une session.

Exercices de code : ils s'exécutent dans le runner (ADR 0030), à lancer dans un troisième terminal si l'on veut les
essayer en dev (sans lui, les essayer ou les rendre répond 503) :

```shell
docker build -t recallio-sandbox-java sandbox/java   # les images du bac à sable, une fois
docker build -t recallio-sandbox-go sandbox/go
docker build -t recallio-sandbox-cpp sandbox/cpp
docker build -t recallio-sandbox-python sandbox/python
cd runner
./mvnw quarkus:dev
```

Comptes de test (royaume Keycloak `recallio`, en dev comme dans le compose) : `alice` / `alice` (rôle `admin`),
`bob` / `bob` et `carol` / `carol`. En dev, Keycloak tourne sur http://localhost:8180 (console d'administration : `admin` / `admin`).

## Lancer avec Docker (comme en production)

Construit les images et lance PostgreSQL, Keycloak, le runner (et l'image du bac à sable), le backend et le front :

```shell
docker compose -f infra/compose.yaml up --build
```

Front : http://localhost:3000 · Keycloak : http://localhost:8180 (admin / admin, utilisateurs
`alice` / `alice`, `bob` / `bob` et `carol` / `carol`).

## Intégration continue

Chaque pull request lance [`.github/workflows/ci.yml`](.github/workflows/ci.yml) : build et tests
du backend (avec vérification que la spec OpenAPI est à jour), lint, tests et build du front,
tests du runner (isolation du bac à sable, et chaque exercice de code joué : la solution passe, le code de départ
échoue), puis construction et scan (Trivy) des deux images Docker, et enfin les parcours de bout en bout Playwright
contre la pile complète (voir [`e2e/README.md`](e2e/README.md)). Dependabot propose chaque semaine les
mises à jour de dépendances.

Une fois `main` verte, la CI publie les images (backend, front, runner et bacs à sable) sur GHCR,
`ghcr.io/potichacha/recallio-<image>`, au tag `sha-<commit>` que le serveur épingle : voir
l'[ADR 0069](docs/adr/0069-hebergement-et-livraison.md).

## Contribuer

- Une branche courte par étape, créée depuis `main` à jour ; pull request obligatoire.
- Messages en [Conventional Commits](https://www.conventionalcommits.org/fr/) (`feat:`, `fix:`, `docs:`...).
- Merge en *squash* une fois les contrôles de la CI verts (`backend`, `frontend`, `docker`, `e2e`).
- Avant de pousser : `./mvnw spotless:apply` (backend) et `npm run format` (frontend).

## Dépannage

| Symptôme | Cause et solution |
|---|---|
| `Port 8080 seems to be in use` | Une autre application occupe le port : l'arrêter, ou lancer `./mvnw quarkus:dev -Dquarkus.http.port=8090` puis le front avec la variable `BACKEND_URL=http://localhost:8090`. |
| Dev Services ne démarre pas | Docker Desktop n'est pas lancé. |
| `Port 8180` déjà utilisé au démarrage du backend | Le Keycloak du compose tourne encore : `docker compose -f infra/compose.yaml down`. |
| Connexion refusée par l'API (401) avec un jeton valide | Le jeton doit avoir l'audience `recallio-api` : vérifier le mapper du client dans le royaume. |
| `npm test` plante (`undici`, `zlib`) ou avertissements `EBADENGINE` | Version de Node non LTS : installer Node 24 (`frontend/.nvmrc`). |
| `docker compose up --wait` : conteneur `unhealthy` | Voir `docker compose -p recallio-e2e logs <service>` ; les ports 3000 et 8180 doivent être libres. |
| La CI échoue sur `openapi.yaml` | L'API a changé : lancer `./mvnw package` dans `backend/` et committer la spec. |

## Documentation

- Cahier des charges : [CLAUDE.md](CLAUDE.md)
- Architecture : [docs/architecture.md](docs/architecture.md)
- Décisions d'architecture : [docs/adr/](docs/adr/)
- Déployer et exploiter le serveur de production : [docs/deploiement.md](docs/deploiement.md)
- Rétrospectives : [docs/retro/](docs/retro/)
