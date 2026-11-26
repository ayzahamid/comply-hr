import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const admin = {
  ...account,
  role: { id: 1, name: 'Organization Admin' },
  permissions: ['organization.read', 'organization.update'],
} satisfies AuthenticatedUser

const organization = {
  id: 1,
  name: 'Harbor Works',
  industry: 'Technology',
  country_code: 'PK',
  country_name: 'Pakistan',
  reporting_currency: 'USD',
  status: 'active',
  created_at: '2026-11-20T08:00:00Z',
  status_changed_at: null,
}

function settingsApi(update?: (body: unknown) => Response) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/v1/organization' && init?.method === 'PATCH')
      return update!(JSON.parse(String(init.body)))
    if (path === '/api/v1/organization') return json({ data: organization })
    if (path === '/api/v1/registration_options')
      return json({
        data: {
          countries: [
            { code: 'GB', name: 'United Kingdom' },
            { code: 'PK', name: 'Pakistan' },
          ],
          currencies: ['USD', 'EUR', 'GBP', 'PKR', 'JPY'],
          default_currency: 'USD',
        },
      })
    throw new Error('Unexpected API request: ' + path)
  })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('organization settings', () => {
  it('updates settings, shows server field errors, and keeps lifecycle status read-only', async () => {
    let attempts = 0
    const api = settingsApi((body) => {
      attempts += 1
      return attempts === 1
        ? json(
            {
              error: {
                code: 'validation_failed',
                fields: { name: ['is too long'] },
              },
            },
            422,
          )
        : json({ data: { ...organization, ...(body as object) } })
    })
    mockApi(admin, api)
    const { user } = renderApp('/settings')
    const name = await screen.findByLabelText('Organization name')
    expect(name).toHaveValue('Harbor Works')
    expect(
      within(
        screen.getByRole('navigation', { name: 'Organization navigation' }),
      ).getByRole('link', { name: 'Settings' }),
    ).toBeVisible()
    expect(screen.getByText('Active')).toBeVisible()
    expect(screen.queryByLabelText('Status')).toBeNull()

    await user.clear(name)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByText('Enter your organization name.')).toBeVisible()
    await user.type(name, 'Harbor Group')
    await user.selectOptions(screen.getByLabelText('Country'), 'GB')
    await user.selectOptions(screen.getByLabelText('Reporting currency'), 'GBP')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('is too long')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Settings saved.')).toBeVisible()
    const patch = api.mock.calls.findLast(
      ([path, init]) => path === '/api/v1/organization' && init?.method,
    )!
    expect(JSON.parse(String(patch[1]!.body))).toEqual({
      name: 'Harbor Group',
      industry: 'Technology',
      country_code: 'GB',
      reporting_currency: 'GBP',
    })
  })

  it('shows settings read-only without update permission', async () => {
    mockApi({ ...admin, permissions: ['organization.read'] }, settingsApi())
    renderApp('/settings')
    expect(await screen.findByLabelText('Organization name')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
  })

  it('hides settings without organization read permission', async () => {
    const api = settingsApi()
    mockApi(account, api)
    renderApp('/settings')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
})
