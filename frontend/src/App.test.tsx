import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import App from './App'

describe('App', () => {
  it('confirms that the frontend is ready', () => {
    render(<App />)

    expect(
      screen.getByRole('heading', { name: /complyhr is ready/i }),
    ).toBeInTheDocument()
  })
})
