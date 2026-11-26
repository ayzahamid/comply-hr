import { z } from 'zod'

export const passwordFields = {
  password: z
    .string()
    .min(12, 'Use at least 12 characters.')
    .refine(
      (value) =>
        !value.includes('\u0000') &&
        new TextEncoder().encode(value).length <= 72,
      'Use a password with no more than 72 bytes.',
    ),
  password_confirmation: z.string().min(1, 'Confirm your password.'),
}

export const passwordsMatch = {
  message: 'Passwords must match.',
  path: ['password_confirmation'],
}
