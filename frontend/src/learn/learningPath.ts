import type { TourLastPage, TourOutline } from '../api/tour'
import { practicePath } from '../practice/practicePath'
import { firstStepToDiscover, tourPath } from '../tour/tourSteps'

/** Une leçon ou une unité : faite, celle où l'on en est, ou à venir. */
export type PathState = 'done' | 'current' | 'todo'

/** Une leçon du chemin : une notion du Tour, ses pages puis ses questions. */
export type PathLesson = {
  kind: 'lesson'
  slug: string
  title: string
  state: PathState
  /** La page qu'ouvre la leçon : celle où l'on s'était arrêté pour la leçon en cours, sinon la première. */
  to: string
  /** Vrai si la leçon en cours a déjà été ouverte : elle dit « Continuer » plutôt que « Commencer ». */
  resumed: boolean
}

/** Un exercice de code, en fin d'unité : il s'ouvre dans l'entraînement de sa notion (ADR 0038). */
export type PathExercise = {
  kind: 'exercise'
  cardId: string
  title: string
  to: string
}

export type PathStep = PathLesson | PathExercise

/** Une unité du chemin : un chapitre du Tour, ses leçons puis ses exercices. */
export type PathUnit = {
  id: string
  /** Son rang dans le sujet, à partir de 1. */
  number: number
  title: string
  state: PathState
  /** Ses leçons faites, sur ses leçons. */
  done: number
  total: number
  steps: PathStep[]
}

type TourProgress = {
  validatedNotions: string[]
  knownNotions?: string[]
  lastPage?: TourLastPage | null
}

/**
 * Le chemin d'un sujet (ADR 0077) : les chapitres de son Tour en unités, leurs notions en leçons. Une leçon est faite
 * quand sa notion est validée dans le Tour, ou connue au test de niveau (ADR 0068). La leçon en cours est celle où l'on
 * s'était arrêté si elle reste à faire, sinon la première à découvrir ; il n'y en a pas quand tout est fait. Une unité
 * sans leçon n'est pas montrée. Sans progression (elle n'a pas chargé), rien n'est fait.
 */
export function learningPath(
  subject: string,
  outline: TourOutline,
  progress?: TourProgress,
): PathUnit[] {
  const validated = new Set(progress?.validatedNotions)
  const known = new Set(progress?.knownNotions)
  const isDone = (notion: string) => validated.has(notion) || known.has(notion)

  const lastPage = progress?.lastPage
  const resumedAt = lastPage && !isDone(lastPage.notion) ? lastPage : undefined
  const chapters = outline.domains
    .flatMap((domain) => domain.chapters)
    .filter((chapter) => chapter.notions.length > 0)
  const inTour = (notion: string) =>
    chapters.some((chapter) => chapter.notions.some((entry) => entry.slug === notion))
  const current =
    resumedAt && inTour(resumedAt.notion)
      ? resumedAt
      : firstStepToDiscover(outline, validated, known)

  return chapters.map((chapter, index) => {
    const lessons = chapter.notions.map((notion): PathLesson => {
      const isCurrent = notion.slug === current?.notion
      return {
        kind: 'lesson',
        slug: notion.slug,
        title: notion.title,
        state: isCurrent ? 'current' : isDone(notion.slug) ? 'done' : 'todo',
        to: tourPath(subject, isCurrent && current ? current : { notion: notion.slug, page: 1 }),
        resumed: isCurrent && current === resumedAt,
      }
    })
    const exercises = chapter.exercises.map((exercise): PathExercise => ({
      kind: 'exercise',
      cardId: exercise.cardId,
      title: exercise.summary.replaceAll('`', ''),
      to: practicePath(subject, exercise.notion, { from: 'tour', card: exercise.cardId }),
    }))
    const done = lessons.filter((lesson) => lesson.state === 'done').length
    return {
      id: chapter.id,
      number: index + 1,
      title: chapter.title,
      state: lessons.some((lesson) => lesson.state === 'current')
        ? 'current'
        : done === lessons.length
          ? 'done'
          : 'todo',
      done,
      total: lessons.length,
      steps: [...lessons, ...exercises],
    }
  })
}
