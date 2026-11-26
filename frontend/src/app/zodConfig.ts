import { z } from 'zod'

// Imported before any schema module so zod never probes `new Function`, which the CSP blocks.
z.config({ jitless: true })
