import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderAt, stubApi, TEST_SUBJECTS } from '../../test/render'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { LoadingState } from './LoadingState'
import { NotFoundState } from './NotFoundState'
import { OfflineBanner } from './OfflineBanner'

/** Le navigateur se dit en ligne ou hors ligne, puis l'annonce comme il le fait à un changement de réseau. */
function network(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'))
  })
}

afterEach(() => vi.restoreAllMocks())

describe('the states of a screen (ADR 0058)', () => {
  it('tells screen readers what is loading, behind a silent silhouette', () => {
    const { container } = render(<LoadingState label="Chargement des sujets…" shape="tiles" />)

    expect(screen.getByText('Chargement des sujets…')).toHaveClass('sr-only')
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true')
    const silhouette = container.querySelector('[aria-hidden="true"]')
    expect(silhouette?.querySelectorAll('.bg-surface-sunken')).toHaveLength(6)
    // Elle n'apparaît qu'après un court délai, et ne pulse pas pour qui a demandé moins d'animations.
    expect(silhouette).toHaveClass('motion-safe:animate-skeleton', 'motion-reduce:animate-appear')
  })

  it('says what failed and offers to retry', async () => {
    const retry = vi.fn()
    render(<ErrorState message="Impossible de charger les sujets." onRetry={retry} />)

    expect(screen.getByRole('alert')).toHaveTextContent('Impossible de charger les sujets.')
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('offers no retry when there is nothing to retry', () => {
    render(<ErrorState message="Impossible de charger les sujets." />)

    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
  })

  it('says what an empty screen is for, with the action to start', () => {
    render(
      <EmptyState title="Tu ne fais partie d’aucun groupe." text="Un groupe révise ensemble.">
        <a href="/groups">Créer un groupe</a>
      </EmptyState>,
    )

    expect(screen.getByText('Tu ne fais partie d’aucun groupe.')).toBeInTheDocument()
    expect(screen.getByText('Un groupe révise ensemble.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Créer un groupe' })).toBeInTheDocument()
  })

  it('says when the browser is offline, and stops when the network comes back', () => {
    render(<OfflineBanner />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    network(false)
    expect(screen.getByRole('status')).toHaveTextContent('Tu es hors ligne')

    network(true)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('a screen that failed to load (ADR 0058)', () => {
  it('loads again on « Réessayer », without reloading the page', async () => {
    const responses: Parameters<typeof stubApi>[0] = {
      '/api/v1/subjects': { status: 500, body: {} },
    }
    stubApi(responses)
    renderAt('/subjects')

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger les sujets.')
    responses['/api/v1/subjects'] = { body: TEST_SUBJECTS }
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    expect(await screen.findByRole('link', { name: /^Java/ })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('a whole screen that failed, is empty or does not exist (ADR 0077)', () => {
  it('shows a failed screen as the mockup does: its title, the message, the retry and the way home', async () => {
    const retry = vi.fn()
    render(
      <ErrorState
        layout="page"
        heading="h1"
        message="Impossible de charger tes révisions."
        onRetry={retry}
      />,
    )

    const alert = screen.getByRole('alert')
    expect(
      within(alert).getByRole('heading', { level: 1, name: 'Ça n’a pas chargé' }),
    ).toBeVisible()
    expect(alert).toHaveTextContent('Impossible de charger tes révisions.')
    await userEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }))
    expect(retry).toHaveBeenCalledOnce()
    // Un vrai lien, qui recharge l'application : il marche aussi quand le code d'une page n'a pas chargé.
    expect(within(alert).getByRole('link', { name: 'Revenir à l’accueil' })).toHaveAttribute(
      'href',
      '/',
    )
  })

  it('titles a failed block under the title of its page', () => {
    render(<ErrorState layout="page" message="Impossible de charger le défi." />)

    expect(screen.getByRole('heading', { level: 2, name: 'Ça n’a pas chargé' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
  })

  it('gives an empty screen its only title when it has no other', () => {
    render(<EmptyState layout="page" heading="h1" title="Connexion requise" text="Connecte-toi." />)

    expect(screen.getByRole('heading', { level: 1, name: 'Connexion requise' })).toBeVisible()
  })

  it('says what is missing, and where to go from there', () => {
    render(
      <MemoryRouter>
        <NotFoundState
          title="Sujet introuvable"
          text="Ce sujet n’existe pas."
          back={{ to: '/subjects', label: 'Retour aux sujets' }}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Sujet introuvable' })).toBeVisible()
    expect(screen.getByText('Ce sujet n’existe pas.')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Retour aux sujets' })).toHaveAttribute(
      'href',
      '/subjects',
    )
  })

  it('draws a silhouette for each shape of screen, always silent', () => {
    for (const shape of ['page', 'tiles', 'card', 'line', 'rows', 'door', 'home'] as const) {
      const { container, unmount } = render(<LoadingState shape={shape} />)
      const silhouette = container.querySelector('[aria-hidden="true"]')
      expect(silhouette?.querySelector('.bg-surface-sunken'), shape).not.toBeNull()
      expect(container.firstChild).toHaveAttribute('aria-busy', 'true')
      unmount()
    }
  })
})
