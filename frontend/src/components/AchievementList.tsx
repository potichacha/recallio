import { useAchievements } from '../api/quests'
import { ACHIEVEMENT_LABELS } from './questLabels'
import { heading } from './ui/typography'

const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })

/** Les succès de l'utilisateur (ADR 0040), débloqués ou non : chacun dit ce qui le débloque. */
export function AchievementList() {
  const achievements = useAchievements()
  if (!achievements.data) return null
  const unlocked = achievements.data.filter(({ unlockedAt }) => unlockedAt).length
  return (
    <section aria-labelledby="achievements-title" className="flex max-w-2xl flex-col gap-3">
      <h2 id="achievements-title" className={heading({ size: 'md' })}>
        Mes succès
      </h2>
      <p className="text-sm text-ink-muted">
        {unlocked} / {achievements.data.length} débloqués
      </p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {achievements.data.map(({ achievement, unlockedAt }) => {
          const { title, description, icon: Icon } = ACHIEVEMENT_LABELS[achievement]
          return (
            <li
              key={achievement}
              className={`flex items-start gap-3 rounded-xl p-3 shadow-sm ${unlockedAt ? 'bg-surface' : 'bg-surface-muted'}`}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-full text-2xl ${unlockedAt ? 'bg-sun-soft text-warning' : 'bg-surface-sunken text-ink-faint'}`}
              >
                <Icon weight={unlockedAt ? 'fill' : 'regular'} aria-hidden />
              </span>
              <div className="flex flex-col">
                <span className={`font-medium ${unlockedAt ? '' : 'text-ink-muted'}`}>{title}</span>
                <span className="text-sm text-ink-muted">{description}</span>
                <span className="text-xs text-ink-muted">
                  {unlockedAt ? `Débloqué le ${DATE.format(new Date(unlockedAt))}` : 'À débloquer'}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
