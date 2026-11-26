export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly fields?: Record<string, string[]>

  constructor(
    status: number,
    code?: string,
    fields?: Record<string, string[]>,
  ) {
    super('API request failed')
    this.status = status
    this.code = code
    this.fields = fields
  }

  get permissionDenied() {
    return this.status === 403 && this.code === 'forbidden'
  }
}

export async function request(path: string, options: RequestInit = {}) {
  const response = await fetch('/api/v1' + path, {
    ...options,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json', ...options.headers },
  })
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: { code?: unknown; fields?: Record<string, string[]> }
    } | null
    const code = payload?.error?.code
    throw new ApiError(
      response.status,
      typeof code === 'string' ? code : undefined,
      payload?.error?.fields,
    )
  }
  return response
}

export async function readData<T>(response: Response): Promise<T> {
  const { data } = (await response.json()) as { data: T }
  return data
}

export async function mutate(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
) {
  const { csrf_token } = await readData<{ csrf_token: string }>(
    await request('/csrf'),
  )
  return request(path, {
    method,
    headers:
      body === undefined
        ? { 'X-CSRF-Token': csrf_token }
        : {
            'X-CSRF-Token': csrf_token,
            'Content-Type': 'application/json',
          },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}
