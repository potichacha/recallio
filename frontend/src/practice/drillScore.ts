import type { DrillCorrection } from '../api/drill'

/** Les réponses d'une séance à une notion : combien étaient justes. */
export type NotionScore = {
  subjectSlug: string
  subjectTitle: string
  notionSlug: string
  notionTitle: string
  correct: number
  total: number
}

export type DrillSummaryData = {
  answered: number
  correct: number
  /** La part des réponses justes, de 0 à 100 ; 0 sans réponse. */
  percent: number
  /** Les notions où une réponse au moins était fausse, par sujet, la moins réussie d'abord. */
  toRework: NotionScore[]
  /** Les notions sans faute, par sujet. */
  solid: NotionScore[]
}

const PERCENT = 100

/**
 * Le bilan d'une séance (ADR 0078), calculé par l'écran avec ce que chaque correction a rendu : le serveur ne sait pas
 * quelles cartes la séance a posées. Les notions sont regroupées par sujet, dans l'ordre où les sujets sont apparus.
 */
export function summarizeDrill(corrections: DrillCorrection[]): DrillSummaryData {
  const scores = new Map<string, NotionScore>()
  const subjectRank = new Map<string, number>()
  for (const correction of corrections) {
    const { subjectSlug, subjectTitle, notionSlug, notionTitle } = correction
    if (!subjectRank.has(subjectSlug)) subjectRank.set(subjectSlug, subjectRank.size)
    const key = `${subjectSlug}/${notionSlug}`
    const score = scores.get(key) ?? {
      subjectSlug,
      subjectTitle,
      notionSlug,
      notionTitle,
      correct: 0,
      total: 0,
    }
    scores.set(key, {
      ...score,
      correct: score.correct + (correction.correct ? 1 : 0),
      total: score.total + 1,
    })
  }
  const ordered = [...scores.values()].sort(
    (a, b) =>
      (subjectRank.get(a.subjectSlug) ?? 0) - (subjectRank.get(b.subjectSlug) ?? 0) ||
      a.correct / a.total - b.correct / b.total ||
      a.notionTitle.localeCompare(b.notionTitle, 'fr'),
  )
  const answered = corrections.length
  const correct = corrections.filter((correction) => correction.correct).length
  return {
    answered,
    correct,
    percent: answered === 0 ? 0 : Math.round((correct / answered) * PERCENT),
    toRework: ordered.filter((score) => score.correct < score.total),
    solid: ordered.filter((score) => score.correct === score.total),
  }
}
