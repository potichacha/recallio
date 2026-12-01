import type { QueuedCard } from '../api/review'
import { Markdown } from '../components/Markdown'
import { CARD_ACTION } from './cardFrame'
import { CardHeader } from './CardHeader'
import { button } from '../components/ui/button'
import { heading } from '../components/ui/typography'

/**
 * La leçon d'une notion, avant sa toute première carte en parcours « apprendre » (ADR 0032) : on la lit, puis on passe
 * à la carte. Elle ne compte pas comme une révision. Un panneau violet pâle la distingue d'une question (ADR 0077).
 */
export function LessonCard({ card, onRead }: { card: QueuedCard; onRead: () => void }) {
  return (
    <article
      aria-label={`Leçon : ${card.notionTitle ?? card.themeTitle}`}
      className="flex flex-1 flex-col gap-4 md:flex-none"
    >
      <CardHeader card={card} />
      <div className="flex flex-col gap-3 rounded-2xl bg-brand-soft p-4.5">
        <h2 className={heading({ size: 'md' })}>Leçon : {card.notionTitle}</h2>
        <Markdown>{card.lesson ?? ''}</Markdown>
      </div>
      <button
        type="button"
        onClick={onRead}
        className={`mt-auto mb-4 md:mt-0 md:mb-0 ${CARD_ACTION} ${button({ size: 'lg' })}`}
      >
        Passer à la carte
      </button>
    </article>
  )
}
