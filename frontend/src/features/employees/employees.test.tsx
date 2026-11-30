import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { account, json, mockApi, renderApp } from '../../test/app'
import type { AuthenticatedUser } from '../authentication/api'

const generalist = {
  ...account,
  id: 5,
  first_name: 'Hana',
  last_name: 'Rahman',
  role: { id: 2, name: 'HR Generalist' },
  permissions: [
    'classifications.read',
    'compensation.read',
    'compensation.update',
    'employees.create',
    'employees.delete',
    'employees.read',
    'employees.update_general',
  ],
} satisfies AuthenticatedUser

const coordinator = {
  ...account,
  permissions: [
    'classifications.read',
    'employees.read',
    'employees.update_general',
  ],
} satisfies AuthenticatedUser

const administrator = {
  ...generalist,
  id: 3,
  first_name: 'Mira',
  last_name: 'Admin',
  role: { id: 1, name: 'Organization Admin' },
  organization: { id: 1, name: 'Harbor Works', reporting_currency: 'JPY' },
  permissions: [...generalist.permissions, 'organization.read'],
} satisfies AuthenticatedUser

const employee = {
  id: 21,
  employee_code: 'EMP-001',
  first_name: 'Noor',
  last_name: 'Khan',
  full_name: 'Noor Khan',
  work_email: 'noor@harbor.test',
  country_code: 'PK',
  country_name: 'Pakistan',
  job_title: { id: 11, name: 'Engineer' },
  department: { id: 31, name: 'Operations' },
  employment_type: 'full_time',
  employment_status: 'active',
  hire_date: '2025-03-01',
  created_at: '2026-11-20T08:00:00Z',
  updated_at: '2026-11-20T08:00:00Z',
}
const salaried = {
  ...employee,
  annual_gross_base_salary: '85000.00',
  currency: 'USD',
}
const options = {
  countries: [
    { code: 'GB', name: 'United Kingdom' },
    { code: 'PK', name: 'Pakistan' },
  ],
  currencies: ['USD', 'JPY'],
  default_currency: 'USD',
}

function page(data: unknown[], total = data.length, current = 1) {
  return {
    data,
    meta: {
      page: current,
      per_page: 25,
      total_count: total,
      total_pages: Math.ceil(total / 25),
    },
  }
}

type Handler = (
  path: string,
  init?: RequestInit,
) => Response | Promise<Response> | undefined

function employeeApi(row: object = salaried, handler?: Handler) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const custom = await handler?.(path, init)
    if (custom) return custom
    const { pathname } = new URL(path, 'http://localhost')
    if (pathname === '/api/v1/employees' && !init?.method)
      return json(page([row], 60))
    if (pathname === '/api/v1/employees/21' && !init?.method)
      return json({ data: row })
    if (pathname === '/api/v1/registration_options')
      return json({ data: options })
    if (pathname === '/api/v1/job_titles')
      return json({ data: [{ id: 11, name: 'Engineer', employee_count: 1 }] })
    if (pathname === '/api/v1/departments')
      return json({
        data: [{ id: 31, name: 'Operations', employee_count: 1 }],
      })
    throw new Error('Unexpected API request: ' + path)
  })
}

function employeeRequests(api: ReturnType<typeof employeeApi>) {
  return api.mock.calls
    .filter(([, init]) => !init?.method)
    .map(([path]) => new URL(path, 'http://localhost'))
    .filter((url) => url.pathname === '/api/v1/employees')
    .map((url) => Object.fromEntries(url.searchParams))
}

// Seeded analytics results must go stale after any successful employee write.
const analyticsKeys = [
  ['analytics', 'compensation', {}],
  ['analytics', 'workforce'],
]

function seedAnalytics(client: QueryClient) {
  for (const key of analyticsKeys) client.setQueryData(key, {})
}

function expectAnalyticsStale(client: QueryClient) {
  for (const key of analyticsKeys)
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
}

function body(init?: RequestInit) {
  return JSON.parse(String(init?.body)) as unknown
}

function LocationProbe() {
  const location = useLocation()
  return <output aria-label="Location">{location.search}</output>
}

function renderWithLocation(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <App />
        <LocationProbe />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { user, location: () => screen.getByLabelText('Location') }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('employee navigation', () => {
  it('shows Employees with employees.read and guards the routes without it', async () => {
    mockApi(coordinator, employeeApi(employee))
    renderApp('/workspace')
    const navigation = await screen.findByRole('navigation', {
      name: 'Organization navigation',
    })
    expect(
      within(navigation).getByRole('link', { name: 'Employees' }),
    ).toHaveAttribute('href', '/employees')
    cleanup()

    const api = employeeApi()
    mockApi({ ...coordinator, permissions: [] }, api)
    renderApp('/employees/21')
    expect(
      await screen.findByRole('heading', { name: 'Your account' }),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Employees' })).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
})

describe('employee directory', () => {
  it('lists employees with salary, sorts by salary and links to details', async () => {
    const api = employeeApi()
    mockApi(generalist, api)
    const { user } = renderApp('/employees')
    expect(
      await screen.findByRole('heading', { name: 'Employees' }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Add employee' })).toHaveAttribute(
      'href',
      '/employees/new',
    )
    const table = await screen.findByRole('table', { name: 'Employees' })
    expect(
      within(table).getByRole('link', { name: 'Noor Khan' }),
    ).toHaveAttribute('href', '/employees/21')
    const row = within(table).getByRole('row', { name: /Noor Khan/ })
    for (const text of ['EMP-001', 'Engineer', 'Operations', 'Pakistan'])
      expect(within(row).getAllByText(text)[0]).toBeInTheDocument()
    expect(within(row).getByText('$85,000.00')).toBeVisible()
    expect(within(row).getByText('Full-time')).toBeInTheDocument()

    await user.click(within(table).getByRole('button', { name: 'Salary' }))
    await waitFor(() =>
      expect(employeeRequests(api).at(-1)).toMatchObject({
        sort: 'salary',
        direction: 'asc',
      }),
    )
    await user.click(within(table).getByRole('button', { name: 'Salary' }))
    await waitFor(() =>
      expect(employeeRequests(api).at(-1)).toMatchObject({
        sort: 'salary',
        direction: 'desc',
      }),
    )
  })

  it('never offers salary to a coordinator, even from a shared URL', async () => {
    const api = employeeApi(employee)
    mockApi(coordinator, api)
    renderApp('/employees?sort=salary&direction=desc')
    const table = await screen.findByRole('table', { name: 'Employees' })
    expect(within(table).getByRole('link', { name: 'Noor Khan' })).toBeVisible()
    expect(within(table).queryByText(/Salary/)).toBeNull()
    expect(screen.queryByRole('link', { name: 'Add employee' })).toBeNull()
    expect(employeeRequests(api).every((params) => !params.sort)).toBe(true)
  })

  it('filters, searches and paginates with safe state in the URL only', async () => {
    const api = employeeApi()
    mockApi(generalist, api)
    const { user, location } = renderWithLocation(
      '/employees?country_code=GB&page=2&q=secret',
    )
    await screen.findByRole('table', { name: 'Employees' })
    expect(employeeRequests(api)[0]).toEqual({
      country_code: 'GB',
      page: '2',
    })

    // Facet options load separately from the list.
    for (const option of ['Pakistan', 'Engineer', 'Operations'])
      await screen.findByRole('option', { name: option })
    await user.selectOptions(
      await screen.findByLabelText('Country'),
      'Pakistan',
    )
    await user.selectOptions(
      await screen.findByLabelText('Job title'),
      'Engineer',
    )
    await user.selectOptions(screen.getByLabelText('Department'), 'Operations')
    await user.selectOptions(
      screen.getByLabelText('Employment status'),
      'Terminated',
    )
    await user.selectOptions(
      screen.getByLabelText('Employment type'),
      'Contractor',
    )
    const search = screen.getByRole('textbox', { name: 'Search employees' })
    await user.type(search, 'noor{Enter}')
    await waitFor(() =>
      expect(employeeRequests(api).at(-1)).toEqual({
        q: 'noor',
        country_code: 'PK',
        job_title_id: '11',
        department_id: '31',
        employment_status: 'terminated',
        employment_type: 'contractor',
      }),
    )
    expect(search).toHaveFocus()
    expect(location()).not.toHaveTextContent('noor')
    expect(location()).toHaveTextContent('country_code=PK')
    expect(location()).toHaveTextContent('job_title_id=11')
    expect(location()).not.toHaveTextContent('page=')

    await user.click(await screen.findByRole('button', { name: 'Next page' }))
    await waitFor(() =>
      expect(employeeRequests(api).at(-1)).toMatchObject({
        q: 'noor',
        page: '2',
      }),
    )
    expect(location()).toHaveTextContent('page=2')
    await user.selectOptions(screen.getByLabelText('Employment type'), '')
    await waitFor(() =>
      expect(employeeRequests(api).at(-1)?.page).toBeUndefined(),
    )
  })

  it('keeps earlier filters when several change before the page updates', async () => {
    const api = employeeApi()
    mockApi(generalist, api)
    renderApp('/employees')
    await screen.findByRole('table', { name: 'Employees' })
    for (const option of ['Pakistan', 'Engineer'])
      await screen.findByRole('option', { name: option })

    act(() => {
      fireEvent.change(screen.getByLabelText('Country'), {
        target: { value: 'PK' },
      })
      fireEvent.change(screen.getByLabelText('Job title'), {
        target: { value: '11' },
      })
    })

    await waitFor(() =>
      expect(employeeRequests(api).at(-1)).toEqual({
        country_code: 'PK',
        job_title_id: '11',
      }),
    )
  })

  it('reverses the sort when a header is clicked twice before the page updates', async () => {
    const api = employeeApi()
    mockApi(generalist, api)
    renderApp('/employees')
    const table = await screen.findByRole('table', { name: 'Employees' })
    const salary = within(table).getByRole('button', { name: 'Salary' })

    act(() => {
      fireEvent.click(salary)
      fireEvent.click(salary)
    })

    await waitFor(() =>
      expect(employeeRequests(api).at(-1)).toEqual({
        sort: 'salary',
        direction: 'desc',
      }),
    )
  })

  it('distinguishes an empty organization from a search with no matches', async () => {
    mockApi(
      generalist,
      employeeApi(salaried, (path) => {
        if (path.split('?')[0] === '/api/v1/employees') return json(page([], 0))
      }),
    )
    const { user } = renderApp('/employees')
    expect(await screen.findByText('No employees yet')).toBeVisible()
    expect(
      screen.getByText('Add your first employee to start the directory.'),
    ).toBeVisible()

    await user.type(
      screen.getByRole('textbox', { name: 'Search employees' }),
      'zara{Enter}',
    )
    expect(
      await screen.findByText('No employees match these filters'),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('No employees yet')).toBeVisible()
    expect(
      screen.getByRole('textbox', { name: 'Search employees' }),
    ).toHaveValue('')
  })

  it('deletes an employee from a keyboard-reachable row action', async () => {
    const api = employeeApi(salaried, (path, init) => {
      if (path === '/api/v1/employees/21' && init?.method === 'DELETE')
        return new Response(null, { status: 204 })
    })
    mockApi(generalist, api)
    const { user, client } = renderApp('/employees')
    seedAnalytics(client)
    const actions = await screen.findByRole('button', {
      name: 'Actions for Noor Khan',
    })
    actions.focus()
    await user.keyboard('{Enter}')
    const menu = await screen.findByRole('menu')
    expect(
      within(menu).getByRole('menuitem', { name: 'View details' }),
    ).toBeVisible()
    await user.click(within(menu).getByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete employee',
    })
    expect(within(dialog).getByText(/Noor Khan/)).toBeVisible()
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete employee' }),
    )
    expect(await screen.findByText('Noor Khan was deleted.')).toBeVisible()
    expectAnalyticsStale(client)
  })
})

type User = ReturnType<typeof userEvent.setup>

// Pasting keeps whole-field input fast enough for MUI forms under load.
async function fill(user: User, label: string, value: string) {
  const field = screen.getByLabelText(label)
  await user.clear(field)
  await user.click(field)
  await user.paste(value)
}

async function fillRequired(user: User, type: string) {
  await fill(user, 'Employee code', 'emp-001')
  await fill(user, 'First name', 'Noor')
  await fill(user, 'Last name', 'Khan')
  await user.selectOptions(screen.getByLabelText('Country'), 'Pakistan')
  await user.selectOptions(screen.getByLabelText('Job title'), 'Engineer')
  await user.selectOptions(screen.getByLabelText('Employment type'), type)
}

describe('employee creation', () => {
  it('requires salary and checks its scale against the reporting currency', async () => {
    mockApi(generalist, employeeApi())
    const { user } = renderApp('/employees/new')
    expect(
      await screen.findByRole('heading', { name: 'Add employee' }),
    ).toBeVisible()
    const salary = await screen.findByLabelText('Annual gross base salary')
    await waitFor(() => expect(salary).toHaveAccessibleDescription(/USD/))

    await user.click(screen.getByRole('button', { name: 'Create employee' }))
    expect(await screen.findByText('Enter an employee code.')).toBeVisible()
    expect(
      screen.getByText('Enter the annual gross base salary.'),
    ).toBeVisible()
    expect(screen.getByLabelText('Employee code')).toHaveFocus()

    await fill(user, 'Annual gross base salary', '85000.555')
    expect(
      await screen.findByText('Enter an amount with up to 2 decimal places.'),
    ).toBeVisible()
  })

  it('creates an employee with salary sent as a string', async () => {
    const api = employeeApi(salaried, (path, init) => {
      if (path === '/api/v1/employees' && init?.method === 'POST')
        return json({ data: salaried }, 201)
    })
    mockApi(generalist, api)
    const { user, client } = renderApp('/employees/new')
    seedAnalytics(client)
    await screen.findByLabelText('Annual gross base salary')
    await fillRequired(user, 'Full-time')
    await fill(user, 'Annual gross base salary', '85000.50')
    await user.click(screen.getByRole('button', { name: 'Create employee' }))

    expect(
      await screen.findByRole('heading', { name: 'Noor Khan' }),
    ).toBeVisible()
    expect(screen.getByText('Employee added.')).toBeVisible()
    expectAnalyticsStale(client)
    const post = api.mock.calls.find(
      ([path, init]) => path === '/api/v1/employees' && init?.method === 'POST',
    )!
    expect(body(post[1])).toEqual({
      employee_code: 'EMP-001',
      first_name: 'Noor',
      last_name: 'Khan',
      work_email: null,
      country_code: 'PK',
      job_title_id: 11,
      department_id: null,
      employment_type: 'full_time',
      employment_status: 'active',
      hire_date: null,
      annual_gross_base_salary: '85000.50',
    })
  })

  it('uses whole amounts for a JPY organization and maps server field errors', async () => {
    const api = employeeApi(salaried, (path, init) => {
      if (path === '/api/v1/employees' && init?.method === 'POST')
        return json(
          {
            error: {
              code: 'validation_failed',
              fields: { employee_code: ['has already been taken'] },
            },
          },
          422,
        )
    })
    mockApi(administrator, api)
    const { user } = renderApp('/employees/new')
    const salary = await screen.findByLabelText('Annual gross base salary')
    await waitFor(() => expect(salary).toHaveAccessibleDescription(/JPY/))
    expect(
      api.mock.calls.filter(([path]) =>
        /^\/api\/v1\/(organization|employees)(\?|$)/.test(path),
      ),
    ).toEqual([])
    await fillRequired(user, 'Part-time')
    await fill(user, 'Annual gross base salary', '8500000.00')
    await user.click(screen.getByRole('button', { name: 'Create employee' }))
    expect(await screen.findByText('Enter a whole amount.')).toBeVisible()
    await fill(user, 'Annual gross base salary', '8500000')
    await user.click(screen.getByRole('button', { name: 'Create employee' }))
    expect(
      await screen.findByText('Employee code has already been taken.'),
    ).toBeVisible()
    expect(screen.getByText('Check the highlighted fields.')).toBeVisible()
    expect(screen.getByLabelText('Employee code')).toHaveValue('emp-001')
  })
})

describe('employee details', () => {
  it('shows general details without compensation to a coordinator and saves general edits', async () => {
    const api = employeeApi(employee, (path, init) => {
      if (path === '/api/v1/employees/21' && init?.method === 'PATCH')
        return json({
          data: { ...employee, last_name: 'Ahmed', full_name: 'Noor Ahmed' },
        })
    })
    mockApi(coordinator, api)
    const { user, client } = renderApp('/employees/21')
    seedAnalytics(client)
    expect(
      await screen.findByRole('heading', { name: 'Noor Khan' }),
    ).toBeVisible()
    expect(screen.getByText('EMP-001')).toBeVisible()
    expect(screen.queryByText(/salary/i)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Compensation' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete employee' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Edit details' }))
    const form = await screen.findByRole('form', { name: 'Edit details' })
    expect(within(form).queryByLabelText('Employee code')).toBeNull()
    expect(within(form).queryByLabelText(/salary/i)).toBeNull()
    const lastName = within(form).getByLabelText('Last name')
    await user.clear(lastName)
    await user.type(lastName, 'Ahmed')
    await user.selectOptions(within(form).getByLabelText('Department'), '')
    await user.click(within(form).getByRole('button', { name: 'Save changes' }))
    expect(
      await screen.findByRole('heading', { name: 'Noor Ahmed' }),
    ).toBeVisible()
    expect(screen.getByText('Employee details saved.')).toBeVisible()
    expectAnalyticsStale(client)
    const patch = api.mock.calls.find(
      ([path, init]) =>
        path === '/api/v1/employees/21' && init?.method === 'PATCH',
    )!
    expect(body(patch[1])).toEqual({
      first_name: 'Noor',
      last_name: 'Ahmed',
      work_email: 'noor@harbor.test',
      country_code: 'PK',
      job_title_id: 11,
      department_id: null,
      employment_type: 'full_time',
      employment_status: 'active',
      hire_date: '2025-03-01',
    })
  })

  it('reports a forbidden general edit without losing the entered values', async () => {
    mockApi(
      coordinator,
      employeeApi(employee, (path, init) => {
        if (path === '/api/v1/employees/21' && init?.method === 'PATCH')
          return json({ error: { code: 'forbidden' } }, 403)
      }),
    )
    const { user } = renderApp('/employees/21')
    await user.click(
      await screen.findByRole('button', { name: 'Edit details' }),
    )
    const form = await screen.findByRole('form', { name: 'Edit details' })
    await user.type(within(form).getByLabelText('First name'), 'a')
    await user.click(within(form).getByRole('button', { name: 'Save changes' }))
    expect(
      await screen.findByText('You don’t have permission to make this change.'),
    ).toBeVisible()
    expect(within(form).getByLabelText('First name')).toHaveValue('Noora')
  })

  it('updates salary separately through the compensation operation', async () => {
    const api = employeeApi(salaried, (path, init) => {
      if (
        path === '/api/v1/employees/21/compensation' &&
        init?.method === 'PATCH'
      )
        return json({
          data: { ...salaried, annual_gross_base_salary: '90000.00' },
        })
    })
    mockApi(generalist, api)
    const { user, client } = renderApp('/employees/21')
    seedAnalytics(client)
    const section = await screen.findByRole('region', { name: 'Compensation' })
    expect(within(section).getByText('$85,000.00')).toBeVisible()
    await user.click(
      within(section).getByRole('button', { name: 'Update salary' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Update salary' })
    const salary = within(dialog).getByLabelText('Annual gross base salary')
    expect(salary).toHaveValue('85000.00')
    expect(salary).toHaveAccessibleDescription(/USD/)
    await user.clear(salary)
    await user.type(salary, '90000')
    await user.click(
      within(dialog).getByRole('button', { name: 'Save salary' }),
    )
    expect(await within(section).findByText('$90,000.00')).toBeVisible()
    expect(screen.getByText('Salary updated.')).toBeVisible()
    expectAnalyticsStale(client)
    const patch = api.mock.calls.find(
      ([path, init]) =>
        path === '/api/v1/employees/21/compensation' &&
        init?.method === 'PATCH',
    )!
    expect(body(patch[1])).toEqual({ annual_gross_base_salary: '90000' })
  })

  it('confirms deletion by name and returns to the directory', async () => {
    const api = employeeApi(salaried, (path, init) => {
      if (path === '/api/v1/employees/21' && init?.method === 'DELETE')
        return new Response(null, { status: 204 })
    })
    mockApi(generalist, api)
    const { user, client } = renderApp('/employees/21')
    seedAnalytics(client)
    await user.click(
      await screen.findByRole('button', { name: 'Delete employee' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete employee',
    })
    expect(dialog).toHaveTextContent('Noor Khan (EMP-001)')
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete employee' }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Employees' }),
    ).toBeVisible()
    expect(screen.getByText('Noor Khan was deleted.')).toBeVisible()
    expectAnalyticsStale(client)
  })

  it('explains a missing employee', async () => {
    mockApi(
      coordinator,
      employeeApi(employee, (path) => {
        if (path === '/api/v1/employees/21')
          return json({ error: { code: 'not_found' } }, 404)
      }),
    )
    renderApp('/employees/21')
    expect(
      await screen.findByText('This employee could not be found.'),
    ).toBeVisible()
  })
})
