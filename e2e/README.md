# Parcours de bout en bout (Playwright)

Quelques parcours critiques joués dans un vrai navigateur, contre la pile complète « comme en production » : PWA
servie par nginx, backend, PostgreSQL et Keycloak (CLAUDE.md, section 8). Ils complètent les tests unitaires et
d'intégration, sans les remplacer : un parcours par fonctionnalité clé, pas un test par écran.

| Parcours                                                                                                                           | Fichier                             |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Se connecter par Keycloak, revenir sur la page demandée, se déconnecter depuis son profil                                          | `tests/sign-in.spec.ts`             |
| Essayer un sujet sans compte, puis être invité à créer son compte                                                                  | `tests/trial.spec.ts`               |
| Dire son but au premier login, choisir son sujet, puis le réviser pour la durée choisie                                            | `tests/onboarding.spec.ts`          |
| Réviser un sujet choisi par son logo, pour une durée choisie (aussi sur mobile), réviser un thème en choisissant ses réponses      | `tests/review-session.spec.ts`      |
| Atteindre l'objectif du jour et démarrer son streak                                                                                | `tests/streak.spec.ts`              |
| Passer par les quatre onglets (Accueil, Apprendre, S'entraîner, Jouer), ouvrir son profil par l'avatar, aussi sur mobile           | `tests/navigation.spec.ts`          |
| Ouvrir le cours de Java depuis la porte « Apprendre », voir la maîtrise de ses notions, lire une leçon                             | `tests/learning-path.spec.ts`       |
| Lire le Tour sans compte, exécuter une page et y reprendre, valider une notion                                                     | `tests/tour.spec.ts`                |
| Passer un examen blanc, jouer un duel classé à deux et en voir le résultat                                                         | `tests/ranked.spec.ts`              |
| Donner une date d'entretien à Go depuis « Ta progression », voir le compte à rebours et les notions de la semaine, retirer la date | `tests/interview-countdown.spec.ts` |
| Jouer le défi Go du jour jusqu'au bout, voir son score, les chiffres du jour et « Partager », le retrouver en rechargeant          | `tests/daily-challenge.spec.ts`     |
| Passer le test de niveau de Go jusqu'au bout, voir les domaines sautés, puis annuler le test                                       | `tests/level-check.spec.ts`         |
| Créer un lot d'un code d'accès en admin, l'activer depuis un autre compte, voir « Plus » actif, puis révoquer le lot               | `tests/plus.spec.ts`                |
| Créer son lien d'invitation, l'ouvrir sans compte dans un autre navigateur, accepter, se voir dans la ligue, partager une quête    | `tests/friends.spec.ts`             |
| Aucune violation grave d'accessibilité (axe-core, WCAG 2.2 A et AA) sur les pages principales                                      | `tests/accessibility.spec.ts`       |
| Lire les mentions légales et la politique de confidentialité sans compte, avec l'éditeur et le contact donnés au conteneur         | `tests/legal.spec.ts`               |
| Voir la page de connexion de Keycloak au thème de Recallio, en français, et aller de l'inscription aux deux pages légales          | `tests/keycloak-theme.spec.ts`      |

## Lancer en local

Prérequis : Docker, Node.js (voir `frontend/.nvmrc`). Les ports 3000 et 8180 doivent être libres (arrêter
`quarkus:dev` et le compose habituel).

```powershell
# 1. La pile de test : base neuve (projet « recallio-e2e »), objectif quotidien de 3 cartes, parties live de 3 questions
docker compose -p recallio-e2e -f infra/compose.yaml -f infra/compose.e2e.yaml up --build --wait

# 2. Les parcours
cd e2e
npm ci
npx playwright install chromium   # une seule fois
npm test                          # ou npm run test:ui pour les suivre pas à pas

# 3. Nettoyer (supprime aussi la base de test)
docker compose -p recallio-e2e -f infra/compose.yaml -f infra/compose.e2e.yaml down -v
```

En cas d'échec, `test-results/` contient une capture d'écran et une trace (`npx playwright show-trace <fichier>`).

## Règles d'écriture

- Sélecteurs accessibles (`getByRole`, `getByLabel`), comme un utilisateur ou un lecteur d'écran ; pas de classes CSS.
- Pas d'attente fixe (`waitForTimeout`) : les assertions `expect` attendent d'elles-mêmes.
- Un utilisateur par parcours (alice, bob) et des assertions qui tolèrent une base déjà utilisée : relancer les tests
  sans nettoyer reste possible. Exception : `carol` ne sert qu'au premier login (choix des sujets), qui suppose une
  pile neuve (`down -v`, comme en CI).
