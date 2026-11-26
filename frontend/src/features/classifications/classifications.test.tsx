import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const administrator = {
  ...account,
  id: 3,
  first_name: 'Mira',
  last_name: 'Admin',
  role: { id: 1, name: 'Organization Admin' },
  permissions: [
    'classifications.manage',
    'classifications.read',
    'employees.read',
  ],
} satisfies AuthenticatedUser

const departments = [
  { id: 31, name: 'Operations', employee_count: 3 },
  { id: 32, name: 'Research', employee_count: 0 },
]
const jobTitles = [{ id: 11, name: 'Engineer', employee_count: 2 }]

type Handler = (
  path: string,
  init?: RequestInit,
) => Response | Promise<Response> | undefined

function classificationApi(handler?: Handler) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const custom = await handler?.(path, init)
    if (custom) return custom
    if (path === '/api/v1/departments' && !init?.method)
      return json({ data: departments })
    if (path === '/api/v1/job_titles' && !init?.method)
      return json({ data: jobTitles })
    if (path.startsWith('/api/v1/employees'))
      return json({
        data: [],
        meta: { page: 1, per_page: 25, total_count: 0, total_pages: 0 },
      })
    throw new Error('Unexpected API request: ' + path)
  })
}

function body(init?: RequestInit) {
  return JSON.parse(String(init?.body)) as unknown
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('classification navigation', () => {
  it('shows Classifications only to members who can manage them', async () => {
    mockApi(administrator, classificationApi())
    renderApp('/workspace')
    const navigation = await screen.findByRole('navigation', {
      name: 'Organization navigation',
    })
    expect(
      within(navigation)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Employees', 'Classifications', 'Your account'])
  })

  it('redirects members without classifications.manage away from the page', async () => {
    const api = classificationApi()
    mockApi({ ...administrator, permissions: ['classifications.read'] }, api)
    renderApp('/classifications')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Classifications' })).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
})

describe('classification management', () => {
  it('lists departments and job titles with employee counts', async () => {
    mockApi(administrator, classificationApi())
    renderApp('/classifications')
    expect(
      await screen.findByRole('heading', { name: 'Classifications' }),
    ).toBeVisible()
    const table = await screen.findByRole('table', { name: 'Departments' })
    const operations = within(table).getByRole('row', { name: /Operations/ })
    expect(within(operations).getByText('3')).toBeVisible()
    const titles = await screen.findByRole('table', { name: 'Job titles' })
    expect(within(titles).getByRole('row', { name: /Engineer/ })).toBeVisible()
  })

  it('adds a department and maps a duplicate name error to the field', async () => {
    let attempts = 0
    const api = classificationApi((path, init) => {
      if (path === '/api/v1/departments' && init?.method === 'POST') {
        attempts += 1
        return attempts === 1
          ? json({ data: { id: 33, name: 'Finance', employee_count: 0 } }, 201)
          : json(
              {
                error: {
                  code: 'validation_failed',
                  fields: { name: ['has already been taken'] },
                },
              },
              422,
            )
      }
    })
    mockApi(administrator, api)
    const { user, client } = renderApp('/classifications')
    client.setQueryData(['analytics', 'compensation', {}], {})
    client.setQueryData(['analytics', 'workforce'], {})
    const field = await screen.findByLabelText('New department name')
    await user.click(screen.getByRole('button', { name: 'Add department' }))
    expect(await screen.findByText('Enter a department name.')).toBeVisible()
    await user.type(field, '  Finance ')
    await user.click(screen.getByRole('button', { name: 'Add department' }))
    expect(await screen.findByText('Department added.')).toBeVisible()
    for (const key of [
      ['analytics', 'compensation', {}],
      ['analytics', 'workforce'],
    ])
      expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    const post = api.mock.calls.find(
      ([path, init]) =>
        path === '/api/v1/departments' && init?.method === 'POST',
    )!
    expect(body(post[1])).toEqual({ name: 'Finance' })
    expect(field).toHaveValue('')

    await user.type(field, 'Operations')
    await user.click(screen.getByRole('button', { name: 'Add department' }))
    expect(
      await screen.findByText('Name has already been taken.'),
    ).toBeVisible()
    expect(field).toHaveValue('Operations')
    expect(field).toHaveAttribute('aria-invalid', 'true')
  })

  it('renames a job title in a dialog', async () => {
    const api = classificationApi((path, init) => {
      if (path === '/api/v1/job_titles/11' && init?.method === 'PATCH')
        return json({
          data: { id: 11, name: 'Software Engineer', employee_count: 2 },
        })
    })
    mockApi(administrator, api)
    const { user } = renderApp('/classifications')
    await user.click(
      await screen.findByRole('button', { name: 'Rename Engineer' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Rename job title',
    })
    const name = within(dialog).getByLabelText('Job title name')
    expect(name).toHaveValue('Engineer')
    await user.clear(name)
    await user.type(name, 'Software Engineer')
    await user.click(within(dialog).getByRole('button', { name: 'Save name' }))
    expect(await screen.findByText('Job title renamed.')).toBeVisible()
    const patch = api.mock.calls.find(
      ([path, init]) =>
        path === '/api/v1/job_titles/11' && init?.method === 'PATCH',
    )!
    expect(body(patch[1])).toEqual({ name: 'Software Engineer' })
  })

  it('confirms deletion and explains a classification that is still in use', async () => {
    const api = classificationApi((path, init) => {
      if (path === '/api/v1/departments/31' && init?.method === 'DELETE')
        return json({ error: { code: 'classification_in_use' } }, 409)
      if (path === '/api/v1/departments/32' && init?.method === 'DELETE')
        return new Response(null, { status: 204 })
    })
    mockApi(administrator, api)
    const { user } = renderApp('/classifications')
    await user.click(
      await screen.findByRole('button', { name: 'Delete Operations' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete department',
    })
    expect(within(dialog).getByText(/Operations/)).toBeVisible()
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete department' }),
    )
    expect(
      await within(dialog).findByText(
        /Operations is still assigned to employees/,
      ),
    ).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(screen.getByRole('button', { name: 'Delete Research' }))
    await user.click(
      within(
        await screen.findByRole('dialog', { name: 'Delete department' }),
      ).getByRole('button', { name: 'Delete department' }),
    )
    expect(await screen.findByText('Department deleted.')).toBeVisible()
    expect(
      api.mock.calls.some(
        ([path, init]) =>
          path === '/api/v1/departments/32' && init?.method === 'DELETE',
      ),
    ).toBe(true)
  })
})
