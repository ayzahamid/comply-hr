import type { Money } from './api'

export function moneyFormat(currency: string, compact = false) {
  const format = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : {}),
  })
  // Format the decimal string directly so large totals keep exact cents.
  return (value: Money) => format.format(value)
}

export function plural(count: number, noun: string) {
  return `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`
}

/** Animates bar growth only when the viewer has not asked for reduced motion. */
export const growMotion = {
  '@media (prefers-reduced-motion: no-preference)': {
    transition: 'width 240ms ease-out, height 240ms ease-out',
  },
} as const
