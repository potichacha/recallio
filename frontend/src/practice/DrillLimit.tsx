import { Rico } from '../components/Rico'

/**
 * Le mur de la révision intensive (ADR 0079) : sans Plus, un compte fait corriger un nombre borné de réponses par jour,
 * le sien, dans son fuseau. Rico dit que c'est fini pour aujourd'hui, et que ça repart demain.
 *
 * @param dailyLimit le nombre de réponses par jour ; absent si l'écran ne l'a pas lu
 */
export function DrillLimit({ dailyLimit }: { dailyLimit?: number | null }) {
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-2xl bg-info-soft p-4 shadow-tile-practice"
    >
      <Rico pose="sleeping" size={72} decorative />
      <div className="flex flex-1 flex-col gap-1">
        <p className="font-black">
          {dailyLimit
            ? `Tu as fait tes ${dailyLimit} questions gratuites d’aujourd’hui.`
            : 'Tu as fait toutes tes questions gratuites d’aujourd’hui.'}
        </p>
        <p className="text-[0.9375rem] font-bold text-ink-soft">
          Ça repart demain : ton compteur revient à zéro à minuit.
        </p>
        {/* Étape 9 de la refonte (ADR 0077) : ici, le lien « Illimité avec Plus », vers l'écran « Plus ». */}
      </div>
    </div>
  )
}
