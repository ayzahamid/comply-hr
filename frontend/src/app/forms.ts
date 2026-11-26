import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form'
import { z } from 'zod'

export function zodResolver<T extends FieldValues>(
  schema: z.ZodType<T>,
): Resolver<T> {
  return (values) => {
    const result = schema.safeParse(values)
    if (result.success) return { values: result.data, errors: {} }

    const errors: Record<string, { type: string; message: string }> = {}
    for (const issue of result.error.issues) {
      const field = issue.path[0]
      if (typeof field === 'string' && !Object.hasOwn(errors, field)) {
        errors[field] = { type: 'validation', message: issue.message }
      }
    }
    return { values: {}, errors: errors as FieldErrors<T> }
  }
}

export const workEmail = z
  .string()
  .trim()
  .min(1, 'Enter your work email.')
  .max(254, 'Use an email address with 254 characters or fewer.')
  .pipe(z.email('Enter a valid email address.'))
