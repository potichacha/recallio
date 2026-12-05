# Accessibilité : ce qui est vérifié, et ce qui reste à vérifier à la main

Recallio vise le niveau AA de WCAG 2.2, dans ses deux thèmes (ADR 0058). Une machine en vérifie une partie à chaque
pull request ; le reste demande quelqu'un, un clavier et un lecteur d'écran. Ce document dit lequel est lequel.

## Ce que la CI vérifie

| Contrôle | Où | Critères WCAG |
|---|---|---|
| Contrastes des tokens, dans les deux thèmes : 4,5 pour un texte, 3 pour un contour ou un pictogramme | `frontend/src/design/contrast.test.ts` | 1.4.3, 1.4.11 |
| axe-core sur **toutes** les pages d'un visiteur, d'un utilisateur connecté et d'un admin, dans les deux thèmes, et sur une carte corrigée | `e2e/tests/accessibility.spec.ts` | ce qu'axe sait mesurer des niveaux A et AA |
| Chaque route de `frontend/src/routes.tsx` est ouverte par ces parcours, ou exclue avec sa raison : une route ajoutée sans l'un ni l'autre fait échouer le parcours | `e2e/tests/accessibility.spec.ts`, `e2e/tests/support/pages.ts` | garde-fou |
| Un seul titre de niveau 1 par page, et un onglet qui porte ce titre | `e2e/tests/accessibility.spec.ts` | 1.3.1, 2.4.2, 2.4.6 |
| Aucun défilement latéral à 320 px de large (un écran de 1280 px zoomé à 400 %), sur les pages d'un visiteur, d'un utilisateur connecté et d'un admin, et sur une carte corrigée | `e2e/tests/accessibility.spec.ts` | 1.4.10 |
| Le premier arrêt du clavier saute la navigation | `e2e/tests/accessibility.spec.ts` | 2.4.1 |
| Une question se joue au clavier seul : la réponse, « Vérifier », le verdict, dont le bouton reçoit le focus, puis la question suivante ; à chaque arrêt, le focus a un contour | `e2e/tests/accessibility.spec.ts` (sur l'essai sans compte) | 2.1.1, 2.4.3, 2.4.7 |
| Une session se joue au clavier seul, et le focus passe sur « Carte suivante » | `e2e/tests/review-session.spec.ts` | 2.1.1, 2.4.3 |
| Une zone qui défile de côté (un bloc de code, l'éditeur, un tableau) prend le focus | axe, dans `e2e/tests/accessibility.spec.ts` | 2.1.1 |
| Aucune animation ne tourne pour qui a demandé moins d'animations | `e2e/tests/motion.spec.ts` | 2.3.3 |
| Un verdict a une icône et un texte, jamais la couleur seule | `frontend/src/components/ChoiceOption.test.tsx` | 1.4.1 |
| Aucun état de chargement ou d'erreur écrit à la main, aucune animation sans garde-fou | `frontend/src/design/designRules.test.ts` | règles du design system |
| La vitesse et la stabilité des pages par lesquelles un visiteur arrive (`/`, `/learn`, `/try/go`, `/play/join`, `/friends/invite`), sur un téléphone lent simulé : plus grand affichage sous 4 s, CLS sous 0,1 | `e2e/tests/speed.spec.ts` | hors WCAG : ce qu'attend l'utilisateur |

Seules les violations **graves ou critiques** d'axe font échouer la CI. Les mineures apparaissent dans le rapport
Playwright.

### Ce que ces parcours n'ouvrent pas

Les exclusions sont écrites dans `e2e/tests/support/pages.ts`, chacune avec sa raison :

- `subjects/:slug/path` : une redirection vers le cours du sujet, qui n'affiche rien ;
- `auth/callback` : le retour du fournisseur d'identité, traversé par chaque parcours connecté ;
- `ranked/duels/:id` : un duel n'existe qu'une fois lancé, ce qui écrit dans le classé ; `ranked.spec.ts` le joue.

Plusieurs écrans ne s'ouvrent, eux, que dans un état que ces parcours ne créent pas : ils y sont contrôlés dans l'état
« introuvable » ou « vide » seulement, et leur état rempli reste à vérifier à la main (liste ci-dessous) :

- un groupe et un défi de groupe (les parcours ouvrent un groupe et un défi qui n'existent pas) ;
- le lot de codes d'un admin, et un profil public rendu public ;
- une partie à code ou une partie live en cours (salle d'attente, question, verdict, classement) ;
- l'examen blanc en cours, la révision intensive en cours, le test de niveau en cours, le défi du jour en cours ;
- la fin d'une leçon, le bilan d'une session, l'écran « Plus est activé » ;
- les états d'erreur (une panne du serveur) et le bandeau hors ligne, que des tests unitaires affichent.

## Ce qu'aucune machine ne vérifie

axe trouve à peu près un tiers des défauts d'accessibilité. Le reste se vérifie à la main, avant la bêta puis à chaque
refonte d'un écran.

### Au lecteur d'écran

Avec NVDA (Windows, gratuit) ou VoiceOver (macOS, iOS), sur le parcours principal : ouvrir l'accueil, essayer sans
compte, se connecter, lancer une session, répondre à trois cartes, lire le bilan.

- [ ] Le titre de la page est annoncé à chaque changement de page.
- [ ] Les titres (`h1`, `h2`, `h3`) dessinent le plan de la page, sans niveau sauté.
- [ ] Chaque bouton et chaque lien dit ce qu'il fait hors de son contexte (« Essayer Java », pas « Essayer »).
- [ ] La question, ses choix et leur nombre sont lus dans l'ordre ; « Une seule réponse » ou « Plusieurs réponses
      possibles » est annoncé.
- [ ] Après « Valider », le verdict est annoncé sans qu'on ait à le chercher, puis l'explication se lit.
- [ ] Un bloc de code est lu comme du code, sans que la coloration ajoute du bruit.
- [ ] Rico n'est jamais annoncé quand le texte voisin dit déjà tout.
- [ ] Le bandeau « hors ligne » et l'objectif atteint sont annoncés quand ils apparaissent.

### Au clavier seul

- [ ] Tout s'atteint avec Tab, dans l'ordre de la lecture ; rien ne retient le focus.
- [ ] Le focus se voit toujours, dans les deux thèmes, y compris sur la carte dominante de l'accueil, sur un bandeau
      de porte et sur l'écran sombre d'une partie.
- [ ] L'éditeur de code se quitte au clavier (Échap, puis Tab).
- [ ] Une partie à code (hôte, joueur, invité), une partie live et un duel se jouent sans souris : la question, les
      quatre tuiles, le verdict, « Suivante ».
- [ ] Un bloc de code et un tableau qui défilent de côté se parcourent aux flèches, une fois le focus dessus.

### Sur un vrai téléphone

Les parcours tournent dans Chromium, sur un téléphone simulé. Sur un iPhone (Safari) et un Android (Chrome) :

- [ ] VoiceOver et TalkBack lisent l'accueil, une leçon, une carte et son verdict dans l'ordre.
- [ ] Le panneau du verdict, collé en bas de l'écran, ne passe pas sous la barre du navigateur ni sous l'encoche.
- [ ] La barre de navigation flottante ne recouvre pas le dernier élément d'une page défilée jusqu'en bas.
- [ ] Le clavier virtuel ne cache pas le champ qu'on remplit (un code, un pseudo, un trou d'un code à compléter).
- [ ] L'application installée (PWA) s'ouvre, hors ligne, sur le bandeau « hors ligne » et ce qui était déjà ouvert.

### Les écrans que la CI ne voit que vides

Chacun dans les deux thèmes, à 390 px et sur un ordinateur : un groupe avec ses membres et son classement, un défi de
groupe en cours, une partie à code de la salle d'attente au classement, l'examen blanc et son corrigé, la révision
intensive et son bilan, le défi du jour et son résultat, la fin d'une leçon, un profil public, un lot de codes.

### À l'œil

- [ ] Zoom du navigateur à 200 % sur un ordinateur : rien n'est coupé, rien ne se chevauche.
- [ ] Taille du texte du téléphone au maximum : les boutons restent lisibles.
- [ ] Les deux thèmes, écran par écran : aucun texte gris sur gris, aucune icône qui disparaît.
- [ ] Une cible tactile fait au moins 44 px (les liens d'une phrase sont l'exception admise).

## Quand on trouve un défaut

Un défaut d'accessibilité est un bug : il reçoit un test qui le reproduit quand une machine peut le voir (CLAUDE.md,
section 8), et une ligne dans ce document quand elle ne le peut pas.
