import { CaretLeft, CheckCircle } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import {
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FocusEvent,
  type FormEvent,
} from 'react'
import { Link, useLocation } from 'react-router'
import { DRILL_USAGE_KEY } from '../api/drill'
import { ApiError } from '../api/errors'
import {
  checkAccessCode,
  PLUS_KEY,
  redeemAccessCode,
  usePlus,
  type AccessCodeRedemption,
} from '../api/plus'
import { Celebration } from '../components/Celebration'
import { Rico } from '../components/Rico'
import { button } from '../components/ui/button'
import { eyebrow, heading } from '../components/ui/typography'
import { useFocusOnAppear } from '../components/useFocusOnAppear'
import { accessCodeProblem, formatAccessCode, isAccessCode } from './accessCode'
import { days, DRILL_PATH, formatPlusEnd, originOf, PLUS_PATH } from './plusPath'

const HTTP_CONFLICT = 409
const HTTP_UNPROCESSABLE = 422
const HTTP_TOO_MANY_REQUESTS = 429

/** Où en est la saisie : le code s'écrit, le serveur le vérifie, il annonce ce qu'il donne, puis il est utilisé. */
type Step =
  | { name: 'entry' }
  | { name: 'checking' }
  | { name: 'offer'; plusDays: number }
  | { name: 'redeeming'; plusDays: number }
  | { name: 'done'; redemption: AccessCodeRedemption }

/**
 * Ce que l'écran dit d'un refus (ADR 0079). Un code qui ne marche pas ne dit pas pourquoi : inconnu, épuisé, expiré ou
 * révoqué, le serveur rend la même réponse. Sans réponse du serveur, c'est le réseau.
 */
function refusal(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Le serveur ne répond pas : tu es peut-être hors ligne. Vérifie ta connexion, puis réessaie.'
  }
  if (error.status === HTTP_UNPROCESSABLE) {
    return 'Ce code ne marche pas. Relis-le, ou demande-en un autre à la personne qui te l’a donné.'
  }
  if (error.status === HTTP_CONFLICT)
    return 'Tu as déjà utilisé ce code : ses jours sont déjà dans ton Plus.'
  if (error.status === HTTP_TOO_MANY_REQUESTS) {
    return 'Trop d’essais ratés. Attends un peu avant de réessayer : les essais se rouvrent dans l’heure.'
  }
  return 'Le code n’a pas pu être vérifié. Réessaie dans un instant.'
}

/** Vrai si le serveur a tranché : réessayer le même code n'y changera rien. */
const isFinal = (error: unknown) =>
  error instanceof ApiError &&
  [HTTP_UNPROCESSABLE, HTTP_CONFLICT, HTTP_TOO_MANY_REQUESTS].includes(error.status)

/** La confirmation : Rico fête le code, la nouvelle date de fin, et le retour d'où l'on venait. */
function Activated({ redemption, from }: { redemption: AccessCodeRedemption; from?: string }) {
  const next = useFocusOnAppear<HTMLAnchorElement>(true)
  const toDrill = from === DRILL_PATH
  return (
    <section className="flex flex-col items-center gap-3 text-center">
      <div className="relative">
        <Celebration />
        <div className="motion-safe:animate-hop">
          <Rico pose="cheering" size={150} decorative />
        </div>
      </div>
      <p className={`${eyebrow()} text-success-strong`}>
        {days(redemption.plusDays)} de Plus ajoutés
      </p>
      <h1 className={heading()}>Plus est activé</h1>
      <p id="plus-activated" className="text-[0.9375rem] leading-[1.4] font-bold text-ink-soft">
        {redemption.plus.endsAt
          ? `Ton Plus est actif jusqu’au ${formatPlusEnd(redemption.plus.endsAt)} : la révision intensive n’a plus de limite.`
          : 'Ton Plus est actif : la révision intensive n’a plus de limite.'}
      </p>
      <Link
        ref={next}
        to={toDrill ? DRILL_PATH : PLUS_PATH}
        aria-describedby="plus-activated"
        className={`mt-2 w-full md:w-auto md:min-w-56 ${button({ variant: toDrill ? 'practice' : 'primary', size: 'lg' })}`}
      >
        {toDrill ? 'Retour à la révision intensive' : 'Voir mon Plus'}
      </Link>
    </section>
  )
}

/**
 * Entrer un code d'accès (ADR 0079). Le code est d'abord vérifié, l'écran annonce ce qu'il donne, puis « Activer »
 * l'utilise. Chaque essai raté compte sur le serveur : rien ne part à chaque frappe, seulement quand l'utilisateur le
 * demande, ou quand il colle un code complet ; et une saisie qui n'a pas la forme d'un code ne part pas du tout. Le
 * code ne vit que dans l'état de cet écran : ni adresse, ni stockage, ni cache.
 */
export function AccessCodePage() {
  const location = useLocation()
  const from = originOf(location.state)
  const queryClient = useQueryClient()
  const plus = usePlus()
  const [value, setValue] = useState('')
  const [step, setStep] = useState<Step>({ name: 'entry' })
  const [problem, setProblem] = useState<string>()

  if (step.name === 'done') return <Activated redemption={step.redemption} from={from} />

  const busy = step.name === 'checking' || step.name === 'redeeming'
  const offered = step.name === 'offer' || step.name === 'redeeming' ? step.plusDays : undefined

  /** Une saisie qui change n'est plus le code vérifié : l'annonce et l'erreur d'avant s'effacent. */
  const edit = (next: string) => {
    setValue(next)
    setStep({ name: 'entry' })
    setProblem(undefined)
  }

  const verify = async (typed: string) => {
    const malformed = accessCodeProblem(typed)
    if (malformed) {
      setProblem(malformed)
      return
    }
    setProblem(undefined)
    setValue(formatAccessCode(typed))
    setStep({ name: 'checking' })
    try {
      const offer = await checkAccessCode(formatAccessCode(typed))
      setStep({ name: 'offer', plusDays: offer.plusDays })
    } catch (error) {
      setStep({ name: 'entry' })
      setProblem(refusal(error))
    }
  }

  const redeem = async (plusDays: number) => {
    setProblem(undefined)
    setStep({ name: 'redeeming', plusDays })
    try {
      const redemption = await redeemAccessCode(formatAccessCode(value))
      queryClient.setQueryData(PLUS_KEY, redemption.plus)
      // La limite du jour vient de tomber : les réglages de la révision intensive relisent leur compteur.
      void queryClient.invalidateQueries({ queryKey: DRILL_USAGE_KEY })
      setValue('')
      setStep({ name: 'done', redemption })
    } catch (error) {
      // Une requête rejouée après une coupure reçoit un 409 : le code a compté, l'écran relit le droit.
      if (error instanceof ApiError && error.status === HTTP_CONFLICT) {
        void queryClient.invalidateQueries({ queryKey: PLUS_KEY })
        void queryClient.invalidateQueries({ queryKey: DRILL_USAGE_KEY })
      }
      // Sans réponse du serveur, l'annonce reste : « Activer » se retente sans revérifier le code.
      setStep(isFinal(error) ? { name: 'entry' } : { name: 'offer', plusDays })
      setProblem(refusal(error))
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (step.name === 'offer') void redeem(step.plusDays)
    else void verify(value)
  }

  /**
   * Les groupes se forment pendant la frappe, tant qu'on écrit à la fin du champ. Ailleurs, la saisie est laissée telle
   * quelle, pour que le curseur ne saute pas ; elle est remise en forme en quittant le champ.
   */
  const change = ({ target }: ChangeEvent<HTMLInputElement>) => {
    const typingAtTheEnd = target.selectionStart === target.value.length
    edit(typingAtTheEnd ? formatAccessCode(target.value) : target.value)
  }

  const blur = ({ target }: FocusEvent<HTMLInputElement>) => {
    const formatted = formatAccessCode(target.value)
    if (formatted !== value) setValue(formatted)
  }

  /** Un code complet qu'on colle est vérifié aussitôt : c'est le geste de qui l'a reçu par message. */
  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    const { selectionStart, selectionEnd, value: current } = event.currentTarget
    const pasted = event.clipboardData.getData('text')
    const next = formatAccessCode(
      current.slice(0, selectionStart ?? current.length) +
        pasted +
        current.slice(selectionEnd ?? current.length),
    )
    event.preventDefault()
    edit(next)
    if (!busy && isAccessCode(next)) void verify(next)
  }

  const fieldState =
    offered !== undefined
      ? 'border-success shadow-press-success'
      : problem
        ? 'border-danger shadow-float'
        : 'border-line-strong shadow-float'

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <header className="flex items-center gap-1">
        <Link
          to={PLUS_PATH}
          state={location.state}
          aria-label="Retour à Recallio Plus"
          className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft"
        >
          <CaretLeft weight="bold" aria-hidden className="size-6" />
        </Link>
        <h1 className={heading()}>J’ai un code</h1>
      </header>

      <div className="flex flex-col gap-2">
        <label htmlFor="access-code" className="text-[0.9375rem] font-black">
          Ton code
        </label>
        <div className="relative">
          <input
            id="access-code"
            name="access-code"
            type="text"
            value={value}
            onChange={change}
            onBlur={blur}
            onPaste={paste}
            readOnly={busy}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
            aria-describedby="access-code-hint access-code-problem"
            aria-invalid={problem ? true : undefined}
            className={`w-full rounded-xl border-[3px] bg-surface px-3 py-4 font-mono text-[clamp(0.8125rem,4.6vw,1.1875rem)] font-medium tracking-[0.01em] text-ink uppercase placeholder:text-ink-faint ${fieldState}`}
          />
          {offered !== undefined && (
            <CheckCircle
              weight="fill"
              aria-hidden
              className="absolute -top-3 -right-2 size-7 rounded-full bg-surface text-success"
            />
          )}
        </div>
        <p id="access-code-hint" className="text-[0.8125rem] font-bold text-ink-muted">
          Tu peux le coller : les tirets et les minuscules ne comptent pas.
        </p>
        {/* Toujours là, pour qu'un lecteur d'écran annonce le message quand il arrive. */}
        <p
          id="access-code-problem"
          role="alert"
          className="text-[0.9375rem] font-bold text-danger-strong empty:hidden"
        >
          {problem}
        </p>
      </div>

      <div role="status">
        {offered !== undefined && (
          <section className="flex flex-col items-center gap-2.5 rounded-3xl bg-success-soft px-5 py-5.5 text-center shadow-[0_5px_0_0_var(--color-success-line)] motion-safe:animate-enter">
            <Rico pose="gift" size={150} decorative />
            <p className={`${eyebrow()} text-success-strong`}>Code valide</p>
            <h2 className="text-[1.875rem] leading-[1.1] font-black tracking-[-0.03rem]">
              {days(offered)} de Plus offerts
            </h2>
            <p className="text-[0.9375rem] leading-[1.4] font-bold">
              {plus.data?.active
                ? 'Sans carte bancaire. Ils s’ajoutent à la fin de ton Plus en cours.'
                : 'Sans carte bancaire. Ensuite tu repasses en gratuit, sans rien perdre.'}
            </p>
          </section>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <button
          type="submit"
          aria-disabled={busy}
          className={`w-full md:w-auto md:min-w-56 md:self-start ${button({ variant: offered !== undefined ? 'success' : 'primary', size: 'lg' })} ${busy ? 'opacity-50' : ''}`}
        >
          {step.name === 'checking' && 'Vérification…'}
          {step.name === 'entry' && 'Vérifier le code'}
          {step.name === 'offer' && `Activer mes ${days(step.plusDays)}`}
          {step.name === 'redeeming' && 'Activation…'}
        </button>
        <p className="text-center text-[0.8125rem] font-bold text-ink-muted md:text-left">
          Un code sert une seule fois par compte.
        </p>
      </div>
    </form>
  )
}
