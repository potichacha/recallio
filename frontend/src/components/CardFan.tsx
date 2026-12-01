/**
 * Le dessin de la porte « Apprendre » (ADR 0077) : trois cartes en éventail sur un disque. Décoratif. Celui qui le pose
 * donne sa taille et sa place : il dépasse d'ordinaire du coin haut droit d'une carte à la couleur de la marque.
 */
export function CardFan({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 150 150" className={className}>
      <circle cx="90" cy="60" r="70" className="fill-hero-shade" />
      <rect
        x="52"
        y="22"
        width="56"
        height="72"
        rx="12"
        transform="rotate(-14 80 58)"
        className="fill-brand-line"
      />
      <rect
        x="62"
        y="24"
        width="56"
        height="72"
        rx="12"
        transform="rotate(-2 90 60)"
        className="fill-white"
      />
      <rect
        x="74"
        y="28"
        width="56"
        height="72"
        rx="12"
        transform="rotate(11 102 64)"
        className="fill-sun"
      />
      <path
        d="M90 56h26M90 68h16"
        strokeWidth="5"
        strokeLinecap="round"
        transform="rotate(11 102 64)"
        className="fill-none stroke-on-sun"
      />
    </svg>
  )
}
