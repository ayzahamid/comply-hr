import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import PaginationBar from './PaginationBar'

afterEach(cleanup)

it('formats large totals and page counts for reading', () => {
  render(
    <PaginationBar
      meta={{ page: 1, per_page: 25, total_count: 10000, total_pages: 400 }}
      noun={['employee', 'employees']}
      onPage={() => {}}
    />,
  )
  expect(screen.getByRole('status')).toHaveTextContent(
    'Page 1 of 400 · 10,000 employees',
  )
})
