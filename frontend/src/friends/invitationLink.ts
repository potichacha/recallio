/** L'écran « Amis », et celui qu'un lien d'invitation ouvre (ADR 0081). */
export const FRIENDS_PATH = '/friends'
export const INVITE_PATH = '/friends/invite'

/**
 * La forme d'un jeton d'invitation : 24 octets en base64url, soit 32 caractères. L'écran est un peu plus large que le
 * serveur, qui tranche ; il écarte seulement ce qui n'est manifestement pas un jeton, comme l'ancre « #contenu » du
 * lien « Aller au contenu », pour qu'un essai raté ne parte pas pour rien : chacun compte, dix par heure.
 */
const TOKEN = /^[A-Za-z0-9_-]{20,100}$/

/**
 * Le lien à envoyer. Le jeton est dans le fragment de l'adresse, que le navigateur n'envoie jamais au serveur : dans le
 * chemin ou la requête, il finirait dans le journal du serveur web (ADR 0070, 0081).
 */
export function invitationUrl(token: string, origin: string = window.location.origin): string {
  return `${origin}${INVITE_PATH}#${token}`
}

/**
 * Le jeton que porte un texte : le fragment d'une adresse (« #… »), un lien entier collé, ou le jeton seul. Rien si le
 * texte n'en a pas la forme.
 */
export function tokenFrom(text: string): string | undefined {
  const candidate = text.trim().split('#').pop() ?? ''
  return TOKEN.test(candidate) ? candidate : undefined
}

/*
 * Le jeton d'un visiteur qui doit d'abord se connecter. Le fragment ne survit pas à l'aller-retour chez le fournisseur
 * d'identité : le jeton attend dans le stockage de session, propre à l'onglet, et en est effacé dès le retour. Jamais
 * dans le stockage local, qui dure. Un navigateur qui refuse le stockage perd seulement ce retour : le lien se rouvre.
 */
const PENDING_KEY = 'recallio.friend-invitation'

export function rememberPendingToken(token: string) {
  try {
    sessionStorage.setItem(PENDING_KEY, token)
  } catch {
    // Stockage refusé : après la connexion, il faudra rouvrir le lien.
  }
}

export function pendingToken(): string | undefined {
  try {
    return tokenFrom(sessionStorage.getItem(PENDING_KEY) ?? '')
  } catch {
    return undefined
  }
}

export function forgetPendingToken() {
  try {
    sessionStorage.removeItem(PENDING_KEY)
  } catch {
    // Rien à effacer.
  }
}

const DAY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })

/** Le jour où un lien cesse de marcher, dans le fuseau du navigateur : « 9 décembre 2026 ». */
export function formatExpiry(expiresAt: string): string {
  return DAY.format(new Date(expiresAt))
}
