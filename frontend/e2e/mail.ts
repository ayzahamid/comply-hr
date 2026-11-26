import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export const backend = resolve(import.meta.dirname, '../../backend')

// The isolated E2E server writes each recipient's messages to one file.
export async function mailbox(address: string) {
  const raw = await readFile(resolve(backend, 'tmp/e2e-mail', address), 'utf8')
  return raw
    .replace(/=\r?\n/g, '')
    .replace(/=([\dA-F]{2})/g, (_, hex) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
}

// Returns the most recent link so a resent message supersedes the earlier one.
export async function emailLink(
  address: string,
  path: '/verify-email' | '/reset-password' | '/accept-invitation',
  previous?: string,
) {
  let target: string | undefined
  await expect
    .poll(async () => {
      const inbox = await mailbox(address).catch(() => '')
      target = inbox
        .split(/\s|"/)
        .filter((word) =>
          word.startsWith('http://127.0.0.1:5304' + path + '#token='),
        )
        .at(-1)
      return Boolean(target) && target !== previous
    })
    .toBe(true)
  return target!
}
