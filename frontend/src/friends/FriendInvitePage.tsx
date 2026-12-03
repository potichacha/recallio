import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  acceptFriendInvitation,
  checkFriendInvitation,
  useRefreshFriends,
  type FriendInvitationPreview,
} from '../api/friends'
import { useSession } from '../auth/session'
import { Celebration } from '../components/Celebration'
import { Rico, type RicoPose } from '../components/Rico'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { eyebrow, heading } from '../components/ui/typography'
import { useFocusOnAppear } from '../components/useFocusOnAppear'
import { invitationProblem, isFinalRefusal } from './friendText'
import {
  forgetPendingToken,
  FRIENDS_PATH,
  INVITE_PATH,
  pendingToken,
  rememberPendingToken,
  tokenFrom,
} from './invitationLink'

/** Où en est l'ouverture du lien : le serveur dit qui invite, puis l'utilisateur accepte. */
type Step =
  | { name: 'checking' }
  | { name: 'invited'; preview: FriendInvitationPreview }
  | { name: 'accepting'; preview: FriendInvitationPreview }
  | { name: 'friends'; friendName: string; created: boolean }
  | { name: 'refused'; message: string; retry: boolean }

const TEXT = 'text-[0.9375rem] leading-[1.4] font-bold text-ink-soft'
const ACTION = 'w-full md:w-auto md:min-w-56'
const ALREADY_FRIENDS =
  'Ce lien ne change rien : vous vous retrouvez déjà dans la ligue de la semaine.'

function Screen({
  pose,
  surtitle,
  title,
  celebrate = false,
  children,
}: {
  pose: RicoPose
  surtitle?: string
  title: string
  celebrate?: boolean
  children: ReactNode
}) {
  return (
    <section className="flex flex-col items-center gap-3 pt-3 text-center">
      <div className="relative">
        {celebrate && <Celebration />}
        <Rico pose={pose} size={132} decorative />
      </div>
      {surtitle && <p className={`${eyebrow()} text-brand-strong`}>{surtitle}</p>}
      <h1 className={heading()}>{title}</h1>
      {children}
    </section>
  )
}

/** Sans lien dans l'adresse : coller celui qu'on a reçu. Rien ne part tant qu'il n'a pas la forme d'un lien. */
function PasteLink({ onToken }: { onToken: (token: string) => void }) {
  const [value, setValue] = useState('')
  const [problem, setProblem] = useState<string>()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const token = tokenFrom(value)
    if (token) onToken(token)
    else setProblem('Ce n’est pas un lien d’invitation entier. Colle-le tel que tu l’as reçu.')
  }

  return (
    <Screen pose="pointing" title="Ouvre une invitation">
      <form onSubmit={submit} noValidate className="flex w-full max-w-md flex-col gap-3 text-left">
        <label htmlFor="invitation-link" className="text-[0.9375rem] font-black">
          Le lien que tu as reçu
        </label>
        <input
          id="invitation-link"
          type="text"
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setProblem(undefined)
          }}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby="invitation-link-problem"
          aria-invalid={problem ? true : undefined}
          className={`w-full rounded-xl border-[3px] bg-surface px-3 py-3.5 font-mono text-sm text-ink shadow-float ${problem ? 'border-danger' : 'border-line-strong'}`}
        />
        {/* Toujours là, pour qu'un lecteur d'écran annonce le message quand il arrive. */}
        <p
          id="invitation-link-problem"
          role="alert"
          className="text-[0.9375rem] font-bold text-danger-strong empty:hidden"
        >
          {problem}
        </p>
        <button type="submit" className={`${ACTION} md:self-start ${button({ size: 'lg' })}`}>
          Ouvrir le lien
        </button>
        <Link
          to={FRIENDS_PATH}
          className="self-center py-2 text-[0.9375rem] font-black text-brand-strong underline md:self-start"
        >
          Retour à mes amis
        </Link>
      </form>
    </Screen>
  )
}

/**
 * Un lien ouvert par un compte connecté : le serveur dit d'abord qui invite (« Lina t'invite »), sans rien accepter ;
 * « Accepter » crée l'amitié. Monté une fois par jeton : un autre lien repart d'un état neuf.
 */
function Invitation({ token }: { token: string }) {
  const refreshFriends = useRefreshFriends()
  const [step, setStep] = useState<Step>({ name: 'checking' })
  const [attempt, setAttempt] = useState(0)
  const [acceptProblem, setAcceptProblem] = useState<string>()
  /** La vérification déjà partie : un essai raté compte, le jeton ne part qu'une fois par demande. */
  const checked = useRef<number>(undefined)
  const next = useFocusOnAppear<HTMLAnchorElement>(step.name === 'friends')

  // Rejoué par React en développement, l'effet ne renvoie pas le jeton une seconde fois.
  useEffect(() => {
    if (checked.current === attempt) return
    checked.current = attempt
    checkFriendInvitation(token).then(
      (preview) => {
        if (checked.current === attempt) setStep({ name: 'invited', preview })
      },
      (error: unknown) => {
        if (checked.current !== attempt) return
        // Sans réponse du serveur, « Réessayer » renvoie le même lien ; un refus, lui, est définitif.
        setStep({
          name: 'refused',
          message: invitationProblem(error),
          retry: !isFinalRefusal(error),
        })
      },
    )
  }, [token, attempt])

  if (step.name === 'checking') {
    return <LoadingState label="Ouverture de l’invitation…" shape="card" />
  }

  if (step.name === 'friends') {
    return (
      <Screen
        pose={step.created ? 'cheering' : 'neutral'}
        celebrate={step.created}
        title={
          step.created
            ? `${step.friendName} et toi êtes amis !`
            : `${step.friendName} et toi êtes déjà amis`
        }
      >
        <p id="invitation-outcome" className={`max-w-md ${TEXT}`}>
          {step.created
            ? 'Votre série à deux commence dès que vous tenez tous les deux votre journée.'
            : ALREADY_FRIENDS}
        </p>
        <Link
          ref={next}
          to={FRIENDS_PATH}
          aria-describedby="invitation-outcome"
          className={`${ACTION} ${button({ size: 'lg' })}`}
        >
          Voir mes amis
        </Link>
      </Screen>
    )
  }

  if (step.name === 'refused') {
    return (
      <Screen pose="thinking" title="Invitation impossible">
        <p role="alert" className={`max-w-md ${TEXT}`}>
          {step.message}
        </p>
        {step.retry && (
          <button
            type="button"
            onClick={() => {
              setStep({ name: 'checking' })
              setAttempt((count) => count + 1)
            }}
            className={`${ACTION} ${button({ size: 'lg' })}`}
          >
            Réessayer
          </button>
        )}
        <Link
          to={FRIENDS_PATH}
          className="py-2 text-[0.9375rem] font-black text-brand-strong underline"
        >
          Voir mes amis
        </Link>
      </Screen>
    )
  }

  const { preview } = step
  if (preview.alreadyFriends) {
    return (
      <Screen pose="neutral" title={`${preview.inviterName} et toi êtes déjà amis`}>
        <p className={`max-w-md ${TEXT}`}>{ALREADY_FRIENDS}</p>
        <Link to={FRIENDS_PATH} className={`${ACTION} ${button({ size: 'lg' })}`}>
          Voir mes amis
        </Link>
      </Screen>
    )
  }

  const accepting = step.name === 'accepting'
  const accept = async () => {
    if (accepting) return
    setAcceptProblem(undefined)
    setStep({ name: 'accepting', preview })
    try {
      const friend = await acceptFriendInvitation(token)
      void refreshFriends()
      setStep({ name: 'friends', friendName: friend.displayName, created: friend.created })
    } catch (error) {
      if (isFinalRefusal(error)) {
        setStep({ name: 'refused', message: invitationProblem(error), retry: false })
      } else {
        // Sans réponse du serveur, l'invitation reste : « Accepter » se retente.
        setStep({ name: 'invited', preview })
        setAcceptProblem(invitationProblem(error))
      }
    }
  }

  return (
    <Screen pose="waving" surtitle="Invitation" title={`${preview.inviterName} t’invite`}>
      <p className={`max-w-md ${TEXT}`}>
        En acceptant, vous devenez amis. {preview.inviterName} verra ton nom affiché, les jours où
        tu tiens ton objectif et votre série à deux. Rien d’autre : ton profil reste privé tant que
        tu ne l’ouvres pas.
      </p>
      <button
        type="button"
        aria-disabled={accepting}
        onClick={() => void accept()}
        className={`${ACTION} ${button({ size: 'lg' })} ${accepting ? 'opacity-50' : ''}`}
      >
        {accepting ? 'Un instant…' : 'Accepter'}
      </button>
      {/* Toujours là, pour qu'un lecteur d'écran annonce le message quand il arrive. */}
      <p
        role="alert"
        className="max-w-md text-[0.9375rem] font-bold text-danger-strong empty:hidden"
      >
        {acceptProblem}
      </p>
      <Link to="/" className="py-2 text-[0.9375rem] font-black text-brand-strong underline">
        Plus tard
      </Link>
    </Screen>
  )
}

/**
 * La page qu'ouvre un lien d'invitation (ADR 0081) : `/friends/invite#<jeton>`. Le jeton est un secret : lu dans le
 * fragment, que le navigateur n'envoie pas au serveur, il en est effacé aussitôt et ne vit plus que dans l'état de
 * l'écran, puis dans le corps des requêtes. La page est ouverte à un visiteur, qui arrive par un lien partagé : son
 * jeton attend dans le stockage de session le temps qu'il se connecte, et en sort dès son retour.
 */
export function FriendInvitePage() {
  const session = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  // Lu sans rien effacer : React peut appeler cette fonction deux fois. Les effets, eux, font le ménage.
  const [token, setToken] = useState(() => tokenFrom(location.hash) ?? pendingToken())
  // Un lien ouvert dans le même onglet, sans quitter la page (le même, ou un autre) : l'état suit l'adresse, pendant
  // le rendu, et l'ouverture repart de zéro.
  const opened = tokenFrom(location.hash)
  const [seenHash, setSeenHash] = useState(location.hash)
  const [opening, setOpening] = useState(0)
  if (location.hash !== seenHash) {
    setSeenHash(location.hash)
    if (opened) {
      setToken(opened)
      setOpening((count) => count + 1)
    }
  }

  // Le jeton quitte la barre d'adresse et l'historique dès qu'il est lu. Une autre ancre (« #contenu ») reste.
  useEffect(() => {
    if (!opened) return
    void navigate({ pathname: INVITE_PATH, search: location.search, hash: '' }, { replace: true })
  }, [opened, location.search, navigate])

  // Un visiteur doit se connecter : le jeton l'attend dans l'onglet. Connecté, le stockage ne le garde plus.
  useEffect(() => {
    if (session.status === 'anonymous' && token) rememberPendingToken(token)
    if (session.status === 'authenticated') forgetPendingToken()
  }, [session.status, token])

  if (session.status === 'loading') return <LoadingState label="Chargement de l’invitation…" />

  if (session.status === 'anonymous') {
    return (
      <Screen
        pose="waving"
        surtitle={token ? 'Invitation' : undefined}
        title={token ? 'Quelqu’un t’invite sur Recallio' : 'Ouvre une invitation'}
      >
        <p className={`max-w-md ${TEXT}`}>
          {token
            ? 'Connecte-toi, ou crée ton compte, pour voir qui t’invite et accepter. Ton invitation t’attend ici.'
            : 'Connecte-toi, ou crée ton compte, pour ouvrir le lien d’invitation que tu as reçu.'}
        </p>
        <button
          type="button"
          onClick={() => {
            if (token) rememberPendingToken(token)
            session.login(INVITE_PATH)
          }}
          className={`${ACTION} ${button({ size: 'lg' })}`}
        >
          Se connecter ou créer un compte
        </button>
      </Screen>
    )
  }

  if (!token) return <PasteLink onToken={setToken} />
  return <Invitation key={`${opening}:${token}`} token={token} />
}
