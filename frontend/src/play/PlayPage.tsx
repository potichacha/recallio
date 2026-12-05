import { CaretRight, Trophy, UsersThree, type Icon } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { DoorBanner } from '../components/ui/DoorBanner'
import { heading } from '../components/ui/typography'
import { DailyChallengeSection } from '../daily/DailyChallengeLinks'
import { JOIN_GAME_PATH, NEW_GAME_PATH } from './codeGameSettings'

const GAMES: { to: string; icon: Icon; title: string; detail: string }[] = [
  {
    to: '/ranked',
    icon: Trophy,
    title: 'Classé',
    detail: 'Des duels sur un sujet, et un rang qui monte à chaque victoire.',
  },
  {
    to: '/groups',
    icon: UsersThree,
    title: 'Groupes',
    detail: 'Le classement de la semaine, les défis et les parties live avec ton équipe.',
  },
]

/**
 * Jouer (ADR 0077, après l'ADR 0052) : ce qui se joue contre les autres. D'abord les parties à code (ADR 0080), que
 * l'on crée avec un compte, ou que l'on rejoint par six chiffres, avec ou sans (ADR 0082) ; puis le classé et les groupes, et le défi du jour, le même pour tous
 * (ADR 0067).
 */
export function PlayPage() {
  return (
    <section className="flex flex-col gap-6">
      <DoorBanner door="play" eyebrow="Jouer" title="Mesure-toi aux autres">
        <p className="max-w-xs text-[0.9375rem] leading-[1.4] font-bold">
          Une partie entre amis, le défi du jour, des duels classés, et ton équipe.
        </p>
      </DoorBanner>
      <section aria-labelledby="code-games-title" className={`flex flex-col gap-3 ${card()}`}>
        <div>
          <h2 id="code-games-title" className={heading({ size: 'md' })}>
            Une partie à plusieurs
          </h2>
          <p className="mt-1 text-[0.9375rem] leading-snug font-bold text-ink-muted">
            Les mêmes questions pour tous, un chrono, un classement. On rejoint avec un code à six
            chiffres, même sans compte.
          </p>
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link to={NEW_GAME_PATH} className={`flex-1 ${button({ variant: 'ink', size: 'lg' })}`}>
            Créer une partie
          </Link>
          <Link
            to={JOIN_GAME_PATH}
            className={`flex-1 ${button({ variant: 'secondary', size: 'lg' })}`}
          >
            Rejoindre avec un code
          </Link>
        </div>
      </section>
      <ul className="grid gap-3 sm:grid-cols-2">
        {GAMES.map(({ to, icon: GameIcon, title, detail }) => (
          <li key={to}>
            <Link
              to={to}
              className={`flex h-full items-center gap-3 ${card()} motion-safe:transition-transform motion-safe:duration-75 motion-safe:active:translate-y-1`}
            >
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-[0.875rem] bg-sun-soft text-warning"
              >
                <GameIcon weight="fill" className="size-6" />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="font-black">{title}</span>{' '}
                <span className="text-[0.8125rem] leading-snug font-bold text-ink-muted">
                  {detail}
                </span>
              </span>
              <CaretRight weight="bold" aria-hidden className="size-5 shrink-0 text-ink-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <DailyChallengeSection />
    </section>
  )
}
