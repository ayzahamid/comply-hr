import { expect, test } from '@playwright/test'

test('Chromium reaches the isolated Rails session API through Vite', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const csrf = await fetch('/api/v1/csrf')
    const session = await fetch('/api/v1/me')
    return { csrf: await csrf.json(), sessionStatus: session.status }
  })
  expect(result.csrf).toMatchObject({
    data: { csrf_token: expect.any(String) },
  })
  expect(result.sessionStatus).toBe(401)
})
