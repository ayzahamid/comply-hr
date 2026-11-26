export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(status: number, code?: string) {
    super('API request failed')
    this.status = status
    this.code = code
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
      error?: { code?: unknown }
    } | null
    const code = payload?.error?.code
    throw new ApiError(
      response.status,
      typeof code === 'string' ? code : undefined,
    )
  }
  return response
}

export async function readData<T>(response: Response): Promise<T> {
  const { data } = (await response.json()) as { data: T }
  return data
}
