import { beforeEach, describe, expect, it } from 'vitest'
import { liveChoices } from '../live/liveChoices'
import { ofName, points, rankLabel } from '../live/liveText'
import {
  codeDigits,
  completeCode,
  formatCode,
  initialGameSubjects,
  listTitles,
  loadGameSettings,
  MAX_GAME_SUBJECTS,
  QUESTION_COUNTS,
  QUESTION_SECONDS,
  saveGameSettings,
  subjectTitles,
  toggleGameSubject,
  validGameSettings,
} from './codeGameSettings'

const SETTINGS = {
  subjects: ['java'],
  questionCount: 10,
  questionSeconds: 20,
  hostPlays: true,
  guestsAllowed: true,
}

describe('the settings of a code game (ADR 0080)', () => {
  beforeEach(() => localStorage.clear())

  it('offers only values inside the bounds of the server', () => {
    expect(QUESTION_COUNTS.every((count) => count >= 5 && count <= 20)).toBe(true)
    expect(QUESTION_SECONDS.every((seconds) => seconds >= 10 && seconds <= 60)).toBe(true)
  })

  it('takes from one to five subjects, never a sixth', () => {
    const five = ['a', 'b', 'c', 'd', 'e']
    expect(MAX_GAME_SUBJECTS).toBe(5)
    expect(toggleGameSubject(five, 'f')).toEqual(five)
    expect(toggleGameSubject(five, 'c')).toEqual(['a', 'b', 'd', 'e'])
    expect(toggleGameSubject(['a'], 'b')).toEqual(['a', 'b'])
    expect(validGameSettings({ ...SETTINGS, subjects: [] })).toBe(false)
    expect(validGameSettings({ ...SETTINGS, subjects: five })).toBe(true)
    expect(validGameSettings({ ...SETTINGS, subjects: [...five, 'f'] })).toBe(false)
  })

  it('starts from the last subjects that are still published, else from the followed ones', () => {
    const published = ['java', 'go', 'python']
    expect(initialGameSubjects(['go', 'rust'], ['java'], published)).toEqual(['go'])
    expect(initialGameSubjects(['rust'], ['java', 'rust'], published)).toEqual(['java'])
    expect(initialGameSubjects(undefined, [], published)).toEqual([])
  })

  it('remembers the last settings, and forgets a value the screen does not offer', () => {
    const last = { ...SETTINGS, questionCount: 15, hostPlays: false, guestsAllowed: false }
    saveGameSettings(last)
    expect(loadGameSettings()).toEqual(last)

    localStorage.setItem('recallio.code-game', JSON.stringify({ questionCount: 500, subjects: 3 }))
    expect(loadGameSettings()).toEqual({})
    localStorage.setItem('recallio.code-game', 'pas du JSON')
    expect(loadGameSettings()).toEqual({})
  })
})

describe('a six-digit code (ADR 0080)', () => {
  it('keeps the digits of what is typed or pasted, six at most', () => {
    expect(codeDigits(' 483-921 ')).toBe('483921')
    expect(codeDigits('483 921 77')).toBe('483921')
    expect(codeDigits('code : 0 0 4 2')).toBe('0042')
    expect(completeCode('483921')).toBe(true)
    expect(completeCode('48392')).toBe(false)
  })

  it('reads in two groups of three', () => {
    expect(formatCode('483921')).toBe('483 921')
    expect(formatCode('4839')).toBe('483 9')
    expect(formatCode('48')).toBe('48')
  })
})

describe('the small texts of a game', () => {
  it('lists the subjects as a sentence does', () => {
    expect(listTitles(['Java'])).toBe('Java')
    expect(listTitles(['Java', 'Go'])).toBe('Java et Go')
    expect(listTitles(['Java', 'Go', 'Python'])).toBe('Java, Go et Python')
  })

  // Le serveur ne donne que l'identifiant d'un sujet : « java » ne s'affiche jamais à la place de « Java ».
  it('names the subjects of a game from the catalogue, never by their identifier', () => {
    const catalogue = [
      { slug: 'java', title: 'Java' },
      { slug: 'go', title: 'Go' },
    ]

    expect(subjectTitles(['java', 'go'], catalogue)).toBe('Java et Go')
    // Un brouillon, que le catalogue ne montre pas à ce joueur : compté, pas nommé.
    expect(subjectTitles(['java', 'rust'], catalogue)).toBe('Java et un autre sujet')
    expect(subjectTitles(['java', 'rust', 'kotlin'], catalogue)).toBe('Java et 2 autres sujets')
    expect(subjectTitles(['rust'], catalogue)).toBe('un sujet en préparation')
    expect(subjectTitles(['rust', 'kotlin'], catalogue)).toBe('2 sujets en préparation')
    // Tant que le catalogue charge, rien : pas d'identifiant en attendant un titre.
    expect(subjectTitles(['java'], undefined)).toBeUndefined()
  })

  it('writes a rank, a score and a name after « de »', () => {
    expect(rankLabel(1)).toBe('1er')
    expect(rankLabel(2)).toBe('2e')
    expect(points(3270)).toMatch(/^3\s270$/)
    expect(ofName('Lina')).toBe('de Lina')
    expect(ofName('Inès')).toBe('d’Inès')
  })
})

describe('the choices of a live question', () => {
  const choices = ['HashSet', 'LinkedHashSet', 'TreeSet', 'ArrayList']

  it('shows them in the same order on every screen of the game', () => {
    const first = liveChoices('game-1', 3, choices)
    expect(liveChoices('game-1', 3, choices)).toEqual(first)
    expect(first.map((choice) => choice.text).sort()).toEqual([...choices].sort())
    // La position d'origine suit chaque choix : c'est elle que le serveur corrige.
    for (const choice of first) expect(choices[choice.index]).toBe(choice.text)
  })

  it('does not always keep the order of the card', () => {
    const orders = new Set(
      Array.from({ length: 20 }, (_, question) =>
        liveChoices('game-1', question, choices)
          .map((choice) => choice.index)
          .join(''),
      ),
    )
    expect(orders.size).toBeGreaterThan(1)
  })
})
