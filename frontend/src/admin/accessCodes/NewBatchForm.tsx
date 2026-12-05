import { useState, type FormEvent } from 'react'
import {
  createAccessCodeBatch,
  useRefreshAccessCodeBatches,
  type CreatedAccessCodeBatch,
} from '../../api/accessCodes'
import { ApiError } from '../../api/errors'
import { button } from '../../components/ui/button'
import { heading } from '../../components/ui/typography'

/** Les bornes du serveur (ADR 0079), reprises par les champs : le navigateur les vérifie avant l'envoi. */
const MAX_LABEL_LENGTH = 100
const MAX_CODES = 200
const MAX_PLUS_DAYS = 3650
const MAX_REDEMPTIONS = 10_000
const DEFAULT_PLUS_DAYS = 30

const FIELD = 'flex flex-col gap-1'
const LABEL = 'text-sm font-medium'
const INPUT = 'min-h-11 rounded-xl border-2 border-line-strong bg-surface px-3 py-2'

const NUMBER = new Intl.NumberFormat('fr-FR')

/** Aujourd'hui, au format d'un champ de date, dans le fuseau du navigateur. */
function today(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Un champ de nombre entier, borné comme le serveur le borne. */
function NumberField({
  label,
  value,
  max,
  onChange,
}: {
  label: string
  value: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <label className={FIELD}>
      <span className={LABEL}>
        {label} (1 à {NUMBER.format(max)})
      </span>
      <input
        type="number"
        value={Number.isNaN(value) ? '' : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        required
        min={1}
        max={max}
        step={1}
        className={INPUT}
      />
    </label>
  )
}

/**
 * Créer un lot de codes (ADR 0079) : un libellé, combien de codes, combien de jours de Plus, combien de comptes par
 * code, et une date d'expiration facultative. Les codes créés sont remis à `onCreated`, qui les montre : ils ne sont
 * gardés nulle part ailleurs.
 */
export function NewBatchForm({
  onCreated,
}: {
  onCreated: (created: CreatedAccessCodeBatch) => void
}) {
  const refresh = useRefreshAccessCodeBatches()
  const [label, setLabel] = useState('')
  const [codeCount, setCodeCount] = useState(1)
  const [plusDays, setPlusDays] = useState(DEFAULT_PLUS_DAYS)
  const [maxRedemptions, setMaxRedemptions] = useState(1)
  const [expiresOn, setExpiresOn] = useState('')
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<string>()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setProblem(undefined)
    try {
      const created = await createAccessCodeBatch({
        label: label.trim(),
        codeCount,
        plusDays,
        maxRedemptionsPerCode: maxRedemptions,
        // Les codes marchent jusqu'à la fin du jour choisi, dans le fuseau de l'admin.
        expiresAt: expiresOn ? new Date(`${expiresOn}T23:59:59.999`).toISOString() : undefined,
      })
      onCreated(created)
      setLabel('')
      void refresh()
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Le lot n’a pas pu être créé.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      aria-labelledby="new-batch-title"
      className="flex flex-col gap-4 rounded-2xl bg-surface p-4 shadow-relief"
    >
      <h2 id="new-batch-title" className={heading({ size: 'md' })}>
        Créer un lot
      </h2>
      <div className={FIELD}>
        <label className={FIELD}>
          <span className={LABEL}>Libellé</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            required
            pattern=".*\S.*"
            maxLength={MAX_LABEL_LENGTH}
            aria-describedby="new-batch-label-hint"
            className={INPUT}
          />
        </label>
        <span id="new-batch-label-hint" className="text-xs text-ink-muted">
          Ce qui te fera reconnaître le lot : « Testeurs de décembre ».
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Nombre de codes"
          value={codeCount}
          max={MAX_CODES}
          onChange={setCodeCount}
        />
        <NumberField
          label="Jours de Plus par code"
          value={plusDays}
          max={MAX_PLUS_DAYS}
          onChange={setPlusDays}
        />
        <NumberField
          label="Comptes par code"
          value={maxRedemptions}
          max={MAX_REDEMPTIONS}
          onChange={setMaxRedemptions}
        />
        <div className={FIELD}>
          <label className={FIELD}>
            <span className={LABEL}>Expire le (facultatif)</span>
            <input
              type="date"
              value={expiresOn}
              onChange={(event) => setExpiresOn(event.target.value)}
              min={today()}
              aria-describedby="new-batch-expiry-hint"
              className={INPUT}
            />
          </label>
          <span id="new-batch-expiry-hint" className="text-xs text-ink-muted">
            Les codes marchent jusqu’à la fin de ce jour. Sans date, ils n’expirent pas.
          </span>
        </div>
      </div>
      <button type="submit" disabled={pending} className={`self-start ${button()}`}>
        Créer le lot
      </button>
      {problem && (
        <p role="alert" className="text-sm font-bold text-danger-strong">
          {problem}
        </p>
      )}
    </form>
  )
}
