import { ArrowLeft, Check, CheckCircle } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useSubjects } from '../api/content'
import { ApiError } from '../api/errors'
import { useCodeGameLookup, useJoinCodeGame, type PlayerColor } from '../api/live'
import { useProfile } from '../api/profile'
import { button } from '../components/ui/button'
import { DoorBanner } from '../components/ui/DoorBanner'
import { DEFAULT_PLAYER_COLOR, PLAYER_COLORS } from '../live/playerColors'
import {
  codeDigits,
  completeCode,
  formatCode,
  gamePath,
  listTitles,
  PLAY_PATH,
} from './codeGameSettings'
import { CodePad } from './PlayIllustrations'

const LABEL = 'text-[1.0625rem] font-black tracking-[-0.0125rem]'
const NAME_MAX_LENGTH = 30
const TOO_MANY_ATTEMPTS = 429
const UNKNOWN_CODE = 404
const GAME_FULL = 409

/**
 * Pourquoi le code n'ouvre rien, au tutoiement. Un code inconnu, expiré ou d'une partie déjà partie reçoit la même
 * réponse du serveur (ADR 0080) : l'écran n'en sait pas plus, et ne distingue pas.
 */
function codeError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return navigator.onLine
      ? 'Le serveur ne répond pas. Réessaie dans un instant.'
      : 'Tu es hors ligne : il faut le réseau pour rejoindre une partie.'
  }
  if (error.status === UNKNOWN_CODE) {
    return 'Aucune partie n’attend avec ce code. Vérifie les six chiffres : elle a peut-être déjà commencé.'
  }
  if (error.status === TOO_MANY_ATTEMPTS) {
    return 'Trop de codes ratés. Attends quelques minutes, dix au plus, puis réessaie.'
  }
  if (error.status === GAME_FULL) return 'Cette partie est complète : il n’y reste plus de place.'
  return error.message
}

/** Vrai si redemander ce code ne servirait à rien : il est inconnu, ou le compte doit attendre. */
const refused = (error: unknown) =>
  error instanceof ApiError && (error.status === UNKNOWN_CODE || error.status === TOO_MANY_ATTEMPTS)

/**
 * Rejoindre une partie par son code à six chiffres (ADR 0077, 0080). La saisie tolère les espaces, les tirets et le
 * collage ; un lien peut la préremplir (`?code=`). Le code complet, l'écran dit ce qu'il désigne, puis « Rejoindre »
 * donne une place, avec un pseudo et une couleur. Rien ne part tout seul vers la partie.
 */
export function JoinCodeGamePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const profile = useProfile()
  const subjects = useSubjects()
  const [digits, setDigits] = useState(() => codeDigits(params.get('code') ?? ''))
  const [typedName, setTypedName] = useState<string>()
  const [color, setColor] = useState<PlayerColor>(DEFAULT_PLAYER_COLOR)
  const lookup = useCodeGameLookup(completeCode(digits) ? digits : undefined)
  const join = useJoinCodeGame()

  const name = typedName ?? profile.data?.displayName ?? ''
  const titleOf = (slug: string) =>
    subjects.data?.find((subject) => subject.slug === slug)?.title ?? slug
  const error = join.error ?? (completeCode(digits) ? lookup.error : null)
  const looking = completeCode(digits) && lookup.isPending
  const blocked = !completeCode(digits) || join.isPending || looking || refused(error)
  const found = completeCode(digits) ? lookup.data : undefined

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (blocked) return
    join.mutate(
      { code: digits, displayName: name.trim() || undefined, color },
      { onSuccess: (game) => void navigate(gamePath(game.id)) },
    )
  }

  return (
    <section className="flex flex-col gap-5">
      <DoorBanner
        door="play"
        eyebrow="Jouer"
        title="Rejoins la partie"
        illustration={<CodePad />}
      />
      <form onSubmit={submit} className="flex flex-col gap-4.5">
        <div className="flex flex-col gap-2">
          <label htmlFor="game-code" className={LABEL}>
            Le code à six chiffres
          </label>
          <input
            id="game-code"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="000 000"
            value={formatCode(digits)}
            onChange={(event) => {
              setDigits(codeDigits(event.target.value))
              join.reset()
            }}
            aria-describedby="game-code-status"
            aria-invalid={error ? true : undefined}
            className="w-full rounded-[1.375rem] border-[3px] border-ink bg-surface px-3 py-4 text-center font-mono text-[2.75rem] leading-tight tracking-[0.375rem] text-ink shadow-press-ink placeholder:text-line-strong"
          />
          {/* La ligne garde sa hauteur : ce qui suit ne bouge pas quand la réponse arrive. */}
          <div id="game-code-status" className="min-h-10 text-sm font-bold">
            {error ? (
              <p role="alert" className="text-danger-strong">
                {codeError(error)}
              </p>
            ) : (
              <p role="status" className="flex items-center gap-2 text-success-strong">
                {found && (
                  <>
                    <CheckCircle
                      weight="fill"
                      aria-hidden
                      className="size-5 shrink-0 text-success"
                    />
                    <span>
                      Partie de {found.hostName} · {listTitles(found.subjects.map(titleOf))} ·{' '}
                      {found.playerCount} joueur{found.playerCount > 1 ? 's' : ''}
                    </span>
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="game-name" className={LABEL}>
            Ton pseudo
          </label>
          <input
            id="game-name"
            type="text"
            autoComplete="nickname"
            maxLength={NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setTypedName(event.target.value)}
            className="w-full rounded-[1.125rem] border-2 border-line-strong bg-surface px-4 py-3.5 text-lg font-extrabold text-ink shadow-press-soft"
          />
        </div>

        <fieldset>
          <legend className={`mb-2.5 ${LABEL}`}>Ta couleur</legend>
          <div className="flex flex-wrap gap-3">
            {PLAYER_COLORS.map((option) => {
              const on = option.color === color
              return (
                <button
                  key={option.color}
                  type="button"
                  aria-pressed={on}
                  aria-label={option.label}
                  title={option.label}
                  onClick={() => setColor(option.color)}
                  className={`flex size-12 items-center justify-center rounded-full ${option.style} ${on ? 'ring-3 ring-ink ring-offset-3 ring-offset-canvas' : ''}`}
                >
                  {on && <Check weight="bold" aria-hidden className="size-6" />}
                </button>
              )
            })}
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={blocked}
          className={`mt-2 w-full md:w-auto md:min-w-56 md:self-start ${button({ variant: 'ink', size: 'lg' })}`}
        >
          Rejoindre
        </button>
        <Link
          to={PLAY_PATH}
          className="flex items-center gap-1.5 self-center py-2 text-[0.9375rem] font-black text-brand-strong underline md:self-start"
        >
          <ArrowLeft weight="bold" aria-hidden className="size-4" />
          Retour à Jouer
        </Link>
      </form>
    </section>
  )
}
