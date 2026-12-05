/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Lue telle quelle sur le disque : importée, la feuille de style passerait par Tailwind.
const stylesheet = readFileSync('src/index.css', 'utf8')

/**
 * Les contrastes des tokens (ADR 0058), calculés selon WCAG 2.2 dans les deux thèmes : un texte a 4,5 de contraste avec
 * son fond, le contour d'un contrôle ou un pictogramme 3. Changer une couleur de index.css sans revérifier ses paires
 * fait échouer ce test.
 */
const TEXT = 4.5
const GRAPHIC = 3

const BACKGROUNDS = ['canvas', 'surface', 'surface-muted']
const STATES = ['success', 'danger', 'warning', 'info']
const TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master'].map(
  (tier) => `tier-${tier}`,
)

/** [couleur, fond, seuil] */
const PAIRS: [string, string, number][] = [
  ...['ink', 'ink-soft', 'ink-muted', 'ink-faint'].flatMap((ink) =>
    [...BACKGROUNDS, 'surface-sunken'].map((background): [string, string, number] => [
      ink,
      background,
      TEXT,
    ]),
  ),
  ...['brand', 'brand-strong'].flatMap((brand) =>
    [...BACKGROUNDS, 'brand-soft'].map((background): [string, string, number] => [
      brand,
      background,
      TEXT,
    ]),
  ),
  ['on-brand', 'brand', TEXT],
  ['on-brand', 'brand-strong', TEXT],
  ['on-sun', 'sun', TEXT],
  // La carte « Aujourd'hui » de l'accueil : son texte, son texte discret, et le focus posé dessus.
  ['on-hero', 'hero', TEXT],
  ['on-hero-muted', 'hero', TEXT],
  ['on-hero', 'hero', GRAPHIC],
  // Rico : ses yeux blancs sur son corps, ses pupilles dans ses yeux.
  ['white', 'rico', GRAPHIC],
  ['rico-ink', 'white', GRAPHIC],
  // Sa bouche passe sur son ventre, plus sombre (ADR 0077).
  ['white', 'rico-shade', GRAPHIC],
  // Le bandeau de chaque porte (ADR 0077) : son titre et son surtitre. Celui de « Jouer » est la paire on-sun et sun.
  ['brand-soft', 'brand', TEXT],
  ['on-info', 'info', TEXT],
  ['info-soft', 'info', TEXT],
  // L'accueil (ADR 0077) : les segments remplis de la carte dominante, le texte des deux tuiles, et leurs écussons.
  ['sun', 'hero', GRAPHIC],
  // Sur un téléphone, le compte des leçons et les segments remplis passent devant le disque de son dessin.
  ['on-hero', 'hero-shade', TEXT],
  ['sun', 'hero-shade', GRAPHIC],
  ['ink-soft', 'info-soft', TEXT],
  // « Plus » (ADR 0079) : le lien « Illimité avec Plus » sur le mur de la révision intensive, et l'éclair de ce que
  // Plus apporte, sur sa pastille.
  ['brand-strong', 'info-soft', TEXT],
  ['info', 'info-soft', GRAPHIC],
  ['ink-soft', 'sun-soft', TEXT],
  ['on-badge-practice', 'info', GRAPHIC],
  ['on-badge-play', 'badge-play', GRAPHIC],
  // L'onglet courant de la navigation, et l'initiale de l'avatar : la paire brand-strong et brand-soft, plus haut.
  // Une pastille cochée de la porte « Jouer » : le fond de l'encre, le texte d'une carte.
  ['surface', 'ink', TEXT],
  // Les tuiles d'une question en direct : leur encre, et la lettre à leur couleur sur une pastille de cette encre.
  ...['a', 'b', 'c', 'd'].map((tile): [string, string, number] => [
    'on-live',
    `live-${tile}`,
    TEXT,
  ]),
  // Une partie à code (ADR 0080) : la pastille de chaque couleur de joueur et son initiale, le classement final sur
  // son fond, ses lignes sous le podium et les marches de celui-ci.
  ['surface', 'player-orange', TEXT],
  ['surface', 'danger', TEXT],
  ['on-hero', 'hero-press', TEXT],
  ['on-sun', 'on-hero-muted', TEXT],
  ['on-sun', 'white', TEXT],
  ['on-success', 'success', TEXT],
  ['on-success', 'success-strong', TEXT],
  ...STATES.flatMap((state) =>
    [...BACKGROUNDS, `${state}-soft`].map((background): [string, string, number] => [
      state,
      background,
      TEXT,
    ]),
  ),
  ['success-strong', 'success-soft', TEXT],
  ['danger-strong', 'danger-soft', TEXT],
  // Le panneau du verdict : ses liens, et le texte de son explication.
  ...['success-soft', 'danger-soft'].flatMap((background): [string, string, number][] => [
    ['brand-strong', background, TEXT],
    ['ink-soft', background, TEXT],
    ['ink-muted', background, TEXT],
  ]),
  // Le verdict d'une question corrigée dans une page, sur le fond de la page ou d'une carte.
  ...BACKGROUNDS.flatMap((background): [string, string, number][] => [
    ['success-strong', background, TEXT],
    ['danger-strong', background, TEXT],
  ]),
  // L'étoile de la quête du jour, et le cadenas d'un domaine à venir.
  ['warning', 'sun-soft', GRAPHIC],
  ['ink-muted', 'surface-sunken', GRAPHIC],
  ['danger-strong', 'surface', TEXT],
  ...['danger-soft', 'success-soft', 'sun-soft', 'brand-soft', 'warning-soft', 'info-soft'].map(
    (background): [string, string, number] => ['ink', background, TEXT],
  ),
  ['ink-muted', 'brand-soft', TEXT],
  // La leçon avant une carte (ADR 0077), sur son panneau violet pâle.
  ['ink-soft', 'brand-soft', TEXT],
  ...BACKGROUNDS.map((background): [string, string, number] => [
    'line-strong',
    background,
    GRAPHIC,
  ]),
  // Les contours d'un choix : sélectionné, juste, faux (ADR 0058).
  ...['brand', 'success', 'danger'].map((border): [string, string, number] => [
    border,
    'surface',
    GRAPHIC,
  ]),
  // Une barre d'un graphe de la page Bêta, sur sa piste (ADR 0076) ; sur une carte, c'est la paire au-dessus.
  ['brand', 'surface-sunken', GRAPHIC],
  // Le focus posé sur un fond à la couleur de la marque.
  ['on-brand', 'brand', GRAPHIC],
  ['flame', 'surface', GRAPHIC],
  ['flame', 'canvas', GRAPHIC],
  ['flame', 'surface-muted', GRAPHIC],
  ...TIERS.flatMap((tier) =>
    ['surface', 'canvas'].map((background): [string, string, number] => [
      tier,
      background,
      GRAPHIC,
    ]),
  ),
  // Les emblèmes des rangs (ADR 0083) : la division, écrite à l'encre sur l'écu, et l'étoile, qui passe sur son bas.
  ...TIERS.flatMap((tier): [string, string, number][] => [
    ['emblem-ink', tier.replace('tier', 'emblem'), TEXT],
    ['emblem-ink', `${tier.replace('tier', 'emblem')}-shade`, GRAPHIC],
  ]),
  // L'emblème d'un rang encore caché, pendant le placement : son point d'interrogation est la paire ink-muted et
  // surface-sunken, plus haut. La barre des points de ligue : ce qu'un duel vient de rapporter, sur sa piste.
  ['success', 'surface-sunken', GRAPHIC],
  // La promotion : le bouclier du rang protégé, sur son panneau.
  ['sun', 'hero-press', GRAPHIC],
  ...['ink', 'muted', 'keyword', 'string', 'number', 'title', 'comment', 'error'].map(
    (role): [string, string, number] => [`code-${role}`, 'code', TEXT],
  ),
  // La barre d'un programme (ADR 0077) : ses onglets, le trait de l'onglet ouvert, et le focus qu'on y pose.
  ['code-ink', 'code-bar', TEXT],
  ['code-muted', 'code-bar', TEXT],
  ['sun', 'code-bar', GRAPHIC],
  // L'« À toi » d'une page du Tour, sur son panneau jaune pâle : son verdict et ses messages.
  ['success', 'sun-soft', TEXT],
  ['danger', 'sun-soft', TEXT],
  ['ink-muted', 'sun-soft', TEXT],
  ['brand', 'sun-soft', GRAPHIC],
]

/** Les tokens `--color-nom: #rrggbb;` d'un bloc de la feuille de style. */
function tokens(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, value]) => [
      name,
      value,
    ]),
  )
}

const darkStart = stylesheet.indexOf(":root[data-theme='dark'] {")
const light = tokens(stylesheet.slice(0, darkStart))
const dark = {
  ...light,
  ...tokens(stylesheet.slice(darkStart, stylesheet.indexOf('}', darkStart))),
}

function luminance(color: string): number {
  const [red, green, blue] = [1, 3, 5]
    .map((index) => parseInt(color.slice(index, index + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

function tooFaint(theme: Record<string, string>): string[] {
  return PAIRS.filter(([color, background]) => !(color in theme) || !(background in theme))
    .map(([color, background]) => `${color} ou ${background} : token introuvable`)
    .concat(
      PAIRS.filter(
        ([color, background, threshold]) => contrast(theme[color], theme[background]) < threshold,
      ).map(
        ([color, background, threshold]) =>
          `${color} sur ${background} : ${contrast(theme[color], theme[background]).toFixed(2)} < ${threshold}`,
      ),
    )
}

describe('the contrasts of the design tokens (ADR 0058)', () => {
  it('reads both themes from the stylesheet', () => {
    expect(darkStart).toBeGreaterThan(0)
    expect(light.brand).toBe('#5b3df5')
    expect(dark.brand).not.toBe(light.brand)
  })

  it('keeps every text and control readable in the light theme', () => {
    expect(tooFaint(light)).toEqual([])
  })

  it('keeps every text and control readable in the dark theme', () => {
    expect(tooFaint(dark)).toEqual([])
  })

  // En sombre, le disque avait la couleur de la page et de la piste : il trouait la carte, et un segment y disparaissait.
  it.each([
    ['light', light],
    ['dark', dark],
  ])(
    'draws the disc of the home card apart from the card, its track and the page (%s)',
    (_, theme) => {
      const others = [theme.hero, theme['hero-track'], theme.canvas]
      expect(others).not.toContain(theme['hero-shade'])
    },
  )
})
