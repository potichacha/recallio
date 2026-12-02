/** La coupe de la porte « Jouer », sur son disque : le dessin du bandeau, décoratif. */
export function Cup() {
  return (
    <svg viewBox="0 0 140 140" className="size-[8.75rem]">
      <circle cx="76" cy="66" r="66" className="fill-sun-press" />
      <path d="M52 34h48v26a24 24 0 0 1-48 0z" className="fill-on-sun" />
      <path
        d="M52 42H38v8a14 14 0 0 0 14 14M100 42h14v8a14 14 0 0 1-14 14"
        fill="none"
        strokeWidth="7"
        className="stroke-on-sun"
      />
      <path
        d="M76 84v16M58 108h36"
        strokeWidth="9"
        strokeLinecap="round"
        className="stroke-on-sun"
      />
      <path d="M76 44l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" className="fill-sun" />
    </svg>
  )
}

/** Le pavé du code, sur son disque : le dessin du bandeau de « Rejoins la partie », décoratif. */
export function CodePad() {
  return (
    <svg viewBox="0 0 140 140" className="size-[8.75rem]">
      <circle cx="76" cy="66" r="66" className="fill-sun-press" />
      <rect x="44" y="40" width="64" height="48" rx="12" className="fill-on-sun" />
      <circle cx="60" cy="64" r="5" className="fill-sun" />
      <circle cx="76" cy="64" r="5" className="fill-sun" />
      <circle cx="92" cy="64" r="5" className="fill-sun" />
    </svg>
  )
}
