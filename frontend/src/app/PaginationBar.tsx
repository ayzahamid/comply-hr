import { Button, Stack, Typography } from '@mui/material'

export type PageMeta = {
  page: number
  per_page: number
  total_count: number
  total_pages: number
}

const count = new Intl.NumberFormat()

export default function PaginationBar({
  meta,
  noun,
  onPage,
}: {
  meta: PageMeta
  noun: [singular: string, plural: string]
  onPage: (page: number) => void
}) {
  if (meta.total_count === 0) return null

  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={3}
      sx={{
        alignItems: { xs: 'flex-start', sm: 'center' },
        justifyContent: 'space-between',
        p: { xs: 4, sm: 5 },
      }}
    >
      <Typography role="status" variant="body2" color="text.secondary">
        {meta.total_pages > 1 &&
          `Page ${count.format(meta.page)} of ${count.format(meta.total_pages)} · `}
        {count.format(meta.total_count)}{' '}
        {meta.total_count === 1 ? noun[0] : noun[1]}
      </Typography>
      {meta.total_pages > 1 && (
        <Stack direction="row" spacing={2}>
          <Button
            aria-label="Previous page"
            variant="outlined"
            size="small"
            disabled={meta.page <= 1}
            onClick={() => onPage(meta.page - 1)}
          >
            Previous
          </Button>
          <Button
            aria-label="Next page"
            variant="outlined"
            size="small"
            disabled={meta.page >= meta.total_pages}
            onClick={() => onPage(meta.page + 1)}
          >
            Next
          </Button>
        </Stack>
      )}
    </Stack>
  )
}
