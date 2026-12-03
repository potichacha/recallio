import { heldDaysLabel } from './friendText'

/** Les fonds d'une pastille d'ami : des paires de tokens au contraste vérifié, dans les deux thèmes. */
const TONES = [
  'bg-info text-on-info',
  'bg-success-soft text-success-strong',
  'bg-sun-soft text-ink',
  'bg-danger-soft text-danger-strong',
]
const ME = 'bg-brand text-on-brand'

/** Un ami garde sa couleur d'une visite à l'autre, quel que soit son rang : elle vient de l'identifiant de l'amitié. */
function toneOf(friendshipId: string): string {
  let sum = 0
  for (const character of friendshipId) sum += character.charCodeAt(0)
  return TONES[sum % TONES.length]
}

const SIZES = {
  md: 'size-[2.375rem] text-[0.9375rem]',
  lg: 'size-[3.25rem] text-xl',
}

/**
 * La pastille d'un ami, ou la sienne : l'initiale du nom affiché. Le serveur ne rend ni photo ni couleur (ADR 0081) :
 * la couleur n'aide qu'à retrouver une ligne. Décorative, le nom est toujours écrit à côté.
 */
export function FriendAvatar({
  name,
  friendshipId,
  size = 'md',
  className,
}: {
  name: string
  /** Absent pour l'utilisateur lui-même, à la couleur de la marque. */
  friendshipId?: string | null
  size?: keyof typeof SIZES
  /** Remplace la couleur de la pastille, sur un fond qui en impose une. */
  className?: string
}) {
  const tone = className ?? (friendshipId ? toneOf(friendshipId) : ME)
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-black ${SIZES[size]} ${tone}`}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}

/**
 * Les sept pastilles d'une semaine, du lundi au dimanche : pleine pour un jour tenu. La couleur ne le dit jamais
 * seule : un lecteur d'écran lit « 5 jours tenus sur 7 », et le nombre est écrit à côté quand la place le permet.
 */
export function WeekDots({ week, heldDays }: { week: boolean[]; heldDays: number }) {
  return (
    <span className="flex shrink-0 items-center">
      <span aria-hidden="true" className="flex gap-[0.1875rem]">
        {week.map((held, day) => (
          <span
            key={day}
            className={`size-[0.5625rem] rounded-full ${held ? 'bg-success' : 'bg-surface-sunken'}`}
          />
        ))}
      </span>
      <span className="sr-only">{heldDaysLabel(heldDays)}</span>
    </span>
  )
}
