import { ArrowLeft, Check, CheckCircle } from '@phosphor-icons/react'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useSubjects } from '../api/content'
import { ApiError } from '../api/errors'
import { guestGameOfCode } from '../api/guestSeat'
import { useCodeGameLookup, useJoinCodeGame, type PlayerColor } from '../api/live'
import { useProfile } from '../api/profile'
import { useSession } from '../auth/session'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { DoorBanner } from '../components/ui/DoorBanner'
import { DEFAULT_PLAYER_COLOR, PLAYER_COLORS } from '../live/playerColors'
import {
  codeDigits,
  completeCode,
  formatCode,
  gamePath,
  JOIN_GAME_PATH,
  joinPathWithCode,
  subjectTitles,
  PLAY_PATH,
} from './codeGameSettings'
import { CodePad } from './PlayIllustrations'

const LABEL = 'text-[1.0625rem] font-black tracking-[-0.0125rem]'
const TEXT_LINK = 'py-2 text-[0.9375rem] font-black text-brand-strong underline'
const NAME_MAX_LENGTH = 30
const TOO_MANY_ATTEMPTS = 429
const UNKNOWN_CODE = 404
const GAME_FULL = 409
/** Les refus du serveur que l'écran reconnaît à leur code stable (ADR 0080, 0082). */
const TOO_MANY_CODES = 'live.too-many-code-attempts'
const TOO_MANY_GUEST_CODES = 'live.too-many-guest-attempts'
const NAME_REFUSED = 'live.guest-name-invalid'

const NAME_MISSING = 'Choisis un pseudo : sans compte, c’est lui que les autres joueurs verront.'

/** Ce qui empêche de rejoindre : le message, le champ qu'il concerne, et s'il vaut la peine de se connecter. */
type Problem = { text: string; field: 'code' | 'name'; offerLogin?: boolean }

/**
 * Pourquoi le code n'ouvre rien, au tutoiement. Un code inconnu, expiré ou d'une partie déjà partie reçoit la même
 * réponse du serveur (ADR 0080) ; sans compte, une partie réservée aux comptes aussi (ADR 0082). L'écran n'en sait pas
 * plus, et ne distingue pas : il propose seulement de se connecter.
 */
function joinProblem(error: unknown, visitor: boolean): Problem {
  if (!(error instanceof ApiError)) {
    return {
      field: 'code',
      text: navigator.onLine
        ? 'Le serveur ne répond pas. Réessaie dans un instant.'
        : 'Tu es hors ligne : il faut le réseau pour rejoindre une partie.',
    }
  }
  if (error.status === UNKNOWN_CODE) {
    return visitor
      ? {
          field: 'code',
          offerLogin: true,
          text: 'Aucune partie n’attend avec ce code. Vérifie les six chiffres : elle a peut-être déjà commencé, ou elle est réservée aux comptes.',
        }
      : {
          field: 'code',
          text: 'Aucune partie n’attend avec ce code. Vérifie les six chiffres : elle a peut-être déjà commencé.',
        }
  }
  if (error.code === TOO_MANY_GUEST_CODES) {
    return {
      field: 'code',
      offerLogin: true,
      text: 'Trop d’essais sans compte en ce moment. Connecte-toi pour rejoindre, ou réessaie dans quelques minutes, dix au plus.',
    }
  }
  if (error.status === TOO_MANY_ATTEMPTS) {
    return {
      field: 'code',
      text:
        visitor && error.code !== TOO_MANY_CODES
          ? 'Trop de demandes d’un coup. Attends quelques secondes, puis réessaie.'
          : 'Trop de codes ratés. Attends quelques minutes, dix au plus, puis réessaie.',
    }
  }
  if (error.status === GAME_FULL) {
    return { field: 'code', text: 'Cette partie est complète : il n’y reste plus de place.' }
  }
  if (error.code === NAME_REFUSED) {
    return {
      field: 'name',
      text: 'Ce pseudo ne passe pas. Commence par une lettre ou un chiffre ; entre deux, une espace, un point, un tiret ou une apostrophe.',
    }
  }
  return { field: 'code', text: error.message }
}

/** Vrai si redemander ce code ne servirait à rien : il est inconnu, ou il faut attendre la fin de la fenêtre. */
const refused = (error: unknown) =>
  error instanceof ApiError &&
  (error.status === UNKNOWN_CODE ||
    error.code === TOO_MANY_CODES ||
    error.code === TOO_MANY_GUEST_CODES)

/**
 * Rejoindre une partie par son code à six chiffres (ADR 0077, 0080), avec ou sans compte (ADR 0082). La saisie tolère
 * les espaces, les tirets et le collage ; un lien peut la préremplir (`?code=`). Le code complet, l'écran dit ce qu'il
 * désigne, puis « Rejoindre » donne une place, avec un pseudo et une couleur. Rien ne part tout seul vers la partie.
 *
 * Un visiteur entre en invité, sous un pseudo qu'il doit choisir. Chaque appel lui donnerait une place de plus : le
 * bouton ne part qu'une fois, et un code qui lui a déjà donné une place le ramène à sa partie.
 */
export function JoinCodeGamePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const session = useSession()
  const visitor = session.status === 'anonymous'
  const profile = useProfile(session.status === 'authenticated')
  const subjects = useSubjects()
  const [digits, setDigits] = useState(() => codeDigits(params.get('code') ?? ''))
  const [typedName, setTypedName] = useState<string>()
  const [nameMissing, setNameMissing] = useState(false)
  const [color, setColor] = useState<PlayerColor>(DEFAULT_PLAYER_COLOR)
  const lookup = useCodeGameLookup(completeCode(digits) ? digits : undefined)
  const join = useJoinCodeGame()
  const nameField = useRef<HTMLInputElement>(null)
  /** Vrai dès que la demande est partie : un double clic, ou Entrée puis un clic, n'en envoie pas une seconde. */
  const sent = useRef(false)

  const banner = (
    <DoorBanner door="play" eyebrow="Jouer" title="Rejoins la partie" illustration={<CodePad />} />
  )
  if (session.status === 'loading') {
    return (
      <section className="flex flex-col gap-5">
        {banner}
        <LoadingState label="Chargement…" shape="tiles" />
      </section>
    )
  }

  const name = typedName ?? profile.data?.displayName ?? ''
  const error = join.error ?? (completeCode(digits) ? lookup.error : null)
  const problem = error ? joinProblem(error, visitor) : undefined
  const codeProblem = problem?.field === 'code' ? problem : undefined
  const nameProblem = problem?.field === 'name' ? problem.text : nameMissing ? NAME_MISSING : ''
  const looking = completeCode(digits) && lookup.isPending
  const blocked = !completeCode(digits) || join.isPending || looking || refused(error)
  const found = completeCode(digits) ? lookup.data : undefined
  // Un invité qui a déjà sa place avec ce code : rejoindre de nouveau lui en donnerait une seconde.
  const seatedGame = visitor && completeCode(digits) ? guestGameOfCode(digits) : undefined
  const login = () => session.login(digits ? joinPathWithCode(digits) : JOIN_GAME_PATH)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (blocked || sent.current || seatedGame !== undefined) return
    const displayName = name.trim()
    if (visitor && displayName === '') {
      setNameMissing(true)
      nameField.current?.focus()
      return
    }
    sent.current = true
    join.mutate(
      { code: digits, displayName: displayName || undefined, color },
      {
        onSuccess: (game) => void navigate(gamePath(game.id)),
        // Refusée, la demande n'a donné aucune place : elle peut repartir, corrigée.
        onError: () => {
          sent.current = false
        },
      },
    )
  }

  return (
    <section className="flex flex-col gap-5">
      {banner}
      <form onSubmit={submit} noValidate className="flex flex-col gap-4.5">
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
            aria-invalid={codeProblem ? true : undefined}
            className="w-full rounded-[1.375rem] border-[3px] border-ink bg-surface px-3 py-4 text-center font-mono text-[2.75rem] leading-tight tracking-[0.375rem] text-ink shadow-press-ink placeholder:text-line-strong"
          />
          {/* La ligne garde sa hauteur : ce qui suit ne bouge pas quand la réponse arrive. */}
          <div id="game-code-status" className="min-h-10 text-sm font-bold">
            {codeProblem ? (
              <p role="alert" className="text-danger-strong">
                {codeProblem.text}
                {codeProblem.offerLogin && visitor && (
                  <>
                    {' '}
                    <button type="button" onClick={login} className="font-black underline">
                      Me connecter
                    </button>
                  </>
                )}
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
                      {[
                        `Partie de ${found.hostName}`,
                        subjectTitles(found.subjects, subjects.data),
                        `${found.playerCount} joueur${found.playerCount > 1 ? 's' : ''}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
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
            ref={nameField}
            id="game-name"
            type="text"
            autoComplete="nickname"
            maxLength={NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => {
              setTypedName(event.target.value)
              setNameMissing(false)
              if (problem?.field === 'name') join.reset()
            }}
            aria-required={visitor ? true : undefined}
            aria-describedby={nameProblem ? 'game-name-problem' : undefined}
            aria-invalid={nameProblem ? true : undefined}
            className={`w-full rounded-[1.125rem] border-2 bg-surface px-4 py-3.5 text-lg font-extrabold text-ink shadow-press-soft ${nameProblem ? 'border-danger' : 'border-line-strong'}`}
          />
          {nameProblem && (
            <p id="game-name-problem" role="alert" className="text-sm font-bold text-danger-strong">
              {nameProblem}
            </p>
          )}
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

        {seatedGame === undefined ? (
          <button
            type="submit"
            disabled={blocked}
            className={`mt-2 w-full md:w-auto md:min-w-56 md:self-start ${button({ variant: 'ink', size: 'lg' })}`}
          >
            Rejoindre
          </button>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            <p role="status" className="text-sm font-bold text-ink-soft">
              Tu as déjà ta place dans cette partie, sur cet appareil.
            </p>
            <Link
              to={gamePath(seatedGame)}
              className={`w-full md:w-auto md:min-w-56 md:self-start ${button({ variant: 'ink', size: 'lg' })}`}
            >
              Retourner à la partie
            </Link>
          </div>
        )}
        {visitor && (
          <p className="text-center text-[0.8125rem] leading-[1.4] font-bold text-ink-soft md:text-left">
            Pas besoin de compte pour jouer : un pseudo suffit. Ton score de cette partie ne sera
            pas gardé.{' '}
            <button
              type="button"
              onClick={login}
              className="font-black text-brand-strong underline"
            >
              J’ai un compte
            </button>
          </p>
        )}
        <Link
          to={PLAY_PATH}
          className={`flex items-center gap-1.5 self-center md:self-start ${TEXT_LINK}`}
        >
          <ArrowLeft weight="bold" aria-hidden className="size-4" />
          Retour à Jouer
        </Link>
      </form>
    </section>
  )
}
