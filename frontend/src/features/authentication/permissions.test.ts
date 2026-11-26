import { describe, expect, it } from 'vitest'
import type { AuthenticatedUser } from './api'
import { hasPermission } from './permissions'

const identity = {
  id: 7,
  first_name: 'Amina',
  last_name: 'Khan',
  email_address: 'amina@example.test',
}

describe('effective permission checks', () => {
  it('uses the effective grants from Rails regardless of the role name', () => {
    const user = {
      ...identity,
      account_scope: 'organization',
      organization: { id: 1, name: 'Harbor Works', reporting_currency: 'USD' },
      role: { id: 3, name: 'People reporting' },
      permissions: ['employees.read'],
      platform_permissions: [],
    } satisfies AuthenticatedUser

    expect(hasPermission(user, 'employees.read')).toBe(true)
    expect(hasPermission(user, 'compensation.read')).toBe(false)
  })

  it('denies by default without a session or any organization grants', () => {
    const unassigned = {
      ...identity,
      account_scope: 'organization',
      organization: { id: 1, name: 'Harbor Works', reporting_currency: 'USD' },
      role: null,
      permissions: [],
      platform_permissions: [],
    } satisfies AuthenticatedUser
    const platform = {
      ...identity,
      account_scope: 'platform',
      organization: null,
      role: null,
      permissions: [],
      platform_permissions: ['platform.organizations.read'],
    } satisfies AuthenticatedUser

    expect(hasPermission(null, 'roles.manage')).toBe(false)
    expect(hasPermission(unassigned, 'roles.manage')).toBe(false)
    expect(hasPermission(platform, 'roles.manage')).toBe(false)
    expect(hasPermission(platform, 'platform.organizations.read')).toBe(true)
  })
})
