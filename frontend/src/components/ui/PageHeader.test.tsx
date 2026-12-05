import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { PageHeader } from './PageHeader'

describe('the header of a screen without a door banner (ADR 0077)', () => {
  it('names the screen in its only title, under its eyebrow', () => {
    render(
      <MemoryRouter>
        <PageHeader title="Mes groupes" eyebrow="Jouer">
          <p>Réviser ensemble.</p>
        </PageHeader>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Mes groupes' })).toBeVisible()
    expect(screen.getByText('Jouer')).toBeVisible()
    expect(screen.getByText('Réviser ensemble.')).toBeVisible()
    // Sans retour demandé, pas de chevron : l'écran est une entrée, pas une étape.
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('leads back with a chevron that says where it goes, on a 44 px target', () => {
    render(
      <MemoryRouter>
        <PageHeader title="Défi du lundi" back={{ to: '/groups/g1', label: 'Équipe backend' }} />
      </MemoryRouter>,
    )

    const back = screen.getByRole('link', { name: 'Équipe backend' })
    expect(back).toHaveAttribute('href', '/groups/g1')
    expect(back).toHaveClass('size-11')
  })
})
