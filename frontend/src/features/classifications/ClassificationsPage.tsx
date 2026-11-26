import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../../app/api'
import { zodResolver } from '../../app/forms'
import RequestError from '../../app/RequestError'
import LabeledField from '../authentication/LabeledField'
import {
  classificationKey,
  classificationKinds,
  classificationLabels,
  createClassification,
  deleteClassification,
  listClassifications,
  renameClassification,
  serverFieldMessage,
  type Classification,
  type ClassificationKind,
} from './api'

type Fields = { name: string }

function nameSchema(title: string) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, `Enter a ${title.toLowerCase()} name.`)
      .max(100, 'Use 100 characters or fewer.'),
  })
}

function failure(cause: unknown, title: string) {
  if (cause instanceof ApiError) {
    if (cause.permissionDenied)
      return 'You don’t have permission to make this change.'
    if (cause.status === 404)
      return `This ${title.toLowerCase()} no longer exists. Refresh the list.`
  }
  return 'Couldn’t save the change. Try again.'
}

function useNameForm(title: string, name = '') {
  return useForm<Fields>({
    resolver: zodResolver(nameSchema(title)),
    defaultValues: { name },
  })
}

function NameDialog({
  kind,
  record,
  onClose,
  onSaved,
}: {
  kind: ClassificationKind
  record: Classification
  onClose: () => void
  onSaved: () => void
}) {
  const { title } = classificationLabels[kind]
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useNameForm(title, record.name)

  async function submit({ name }: Fields) {
    setError('')
    try {
      await renameClassification(kind, record.id, name)
      onSaved()
    } catch (cause) {
      const message =
        cause instanceof ApiError ? cause.fields?.name?.[0] : undefined
      if (message)
        setFieldError(
          'name',
          { type: 'server', message: serverFieldMessage('Name', message) },
          { shouldFocus: true },
        )
      else setError(failure(cause, title))
    }
  }

  const id = `rename-${kind}`
  return (
    <Dialog
      open
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
      aria-labelledby={id + '-title'}
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id={id + '-title'}>Rename {title.toLowerCase()}</DialogTitle>
      <Box
        component="form"
        noValidate
        aria-busy={isSubmitting}
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <DialogContent>
          <Stack spacing={5}>
            {error && <Alert severity="error">{error}</Alert>}
            <LabeledField
              id={id + '-name'}
              label={`${title} name`}
              field={register('name')}
              errorMessage={errors.name?.message}
              autoComplete="off"
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 5, pb: 5, flexWrap: 'wrap', gap: 2 }}>
          <Button disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save name'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}

function DeleteDialog({
  kind,
  record,
  onClose,
  onDeleted,
}: {
  kind: ClassificationKind
  record: Classification
  onClose: () => void
  onDeleted: () => void
}) {
  const { title } = classificationLabels[kind]
  const noun = title.toLowerCase()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await deleteClassification(kind, record.id)
      onDeleted()
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.code === 'classification_in_use'
          ? `${record.name} is still assigned to employees. Move them to another ${noun} before deleting it.`
          : failure(cause, title),
      )
    } finally {
      setPending(false)
    }
  }

  const id = `delete-${kind}`
  return (
    <Dialog
      open
      onClose={() => {
        if (!pending) onClose()
      }}
      aria-labelledby={id + '-title'}
      aria-describedby={id + '-description'}
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id={id + '-title'}>Delete {noun}</DialogTitle>
      <DialogContent>
        <Stack spacing={4}>
          <DialogContentText id={id + '-description'}>
            <strong>{record.name}</strong> will be removed from the {noun} list.
            Only {noun}s with no employees can be deleted.
          </DialogContentText>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 5, pb: 5, flexWrap: 'wrap', gap: 2 }}>
        <Button autoFocus disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={pending}
          onClick={() => void confirm()}
        >
          {pending ? 'Deleting…' : `Delete ${noun}`}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function ClassificationSection({ kind }: { kind: ClassificationKind }) {
  const { title, plural } = classificationLabels[kind]
  const noun = title.toLowerCase()
  const client = useQueryClient()
  const list = useQuery({
    queryKey: classificationKey(kind),
    queryFn: ({ signal }) => listClassifications(kind, signal),
    retry: false,
  })
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [renaming, setRenaming] = useState<Classification>()
  const [deleting, setDeleting] = useState<Classification>()
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useNameForm(title)

  function changed(message: string) {
    setNotice(message)
    void client.invalidateQueries({ queryKey: classificationKey(kind) })
    // Employee rows embed classification names.
    void client.invalidateQueries({ queryKey: ['employees'] })
  }

  async function add({ name }: Fields) {
    setNotice('')
    setError('')
    try {
      await createClassification(kind, name)
      reset({ name: '' })
      changed(`${title} added.`)
    } catch (cause) {
      const message =
        cause instanceof ApiError ? cause.fields?.name?.[0] : undefined
      if (message)
        setFieldError(
          'name',
          { type: 'server', message: serverFieldMessage('Name', message) },
          { shouldFocus: true },
        )
      else setError(failure(cause, title))
    }
  }

  const headingId = `${kind}-heading`
  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby={headingId}
      sx={{ minWidth: 0, overflow: 'hidden' }}
    >
      <Stack spacing={4} sx={{ p: { xs: 4, sm: 6 } }}>
        <Typography id={headingId} component="h2" variant="h6">
          {plural}
        </Typography>
        {notice && (
          <Alert severity="success" role="status">
            {notice}
          </Alert>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        <Box
          component="form"
          noValidate
          aria-busy={isSubmitting}
          onSubmit={(event) => void handleSubmit(add)(event)}
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '1fr auto' },
            gap: 3,
            alignItems: 'start',
          }}
        >
          <LabeledField
            id={`new-${kind}`}
            label={`New ${noun} name`}
            field={register('name')}
            errorMessage={errors.name?.message}
            size="small"
            autoComplete="off"
            slotProps={{ htmlInput: { maxLength: 100 } }}
          />
          <Button
            type="submit"
            variant="outlined"
            disabled={isSubmitting}
            sx={{ mt: { sm: 7.5 } }}
          >
            {isSubmitting ? 'Adding…' : `Add ${noun}`}
          </Button>
        </Box>
      </Stack>
      {list.isPending && (
        <Typography role="status" sx={{ px: 6, pb: 6 }}>
          Loading {plural.toLowerCase()}…
        </Typography>
      )}
      {list.isError && (
        <Box sx={{ px: 6, pb: 6 }}>
          <RequestError
            error={list.error}
            onRetry={() => void list.refetch()}
            loading={list.isFetching}
            resource={plural.toLowerCase()}
          />
        </Box>
      )}
      {list.data?.length === 0 && (
        <Typography color="text.secondary" sx={{ px: 6, pb: 6 }}>
          No {noun}s yet.
        </Typography>
      )}
      {list.data && list.data.length > 0 && (
        <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
          <Table
            aria-label={plural}
            size="small"
            sx={{ '& th, & td': { px: { xs: 3, sm: 5 }, py: 2.5 } }}
          >
            <TableHead
              sx={{
                bgcolor: 'background.default',
                '& th': { fontWeight: 700 },
              }}
            >
              <TableRow>
                <TableCell scope="col">Name</TableCell>
                <TableCell scope="col" align="right">
                  Employees
                </TableCell>
                <TableCell scope="col" align="right">
                  <Box component="span" sx={visuallyHidden}>
                    Actions
                  </Box>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.data.map((record) => (
                <TableRow key={record.id} hover>
                  <TableCell
                    component="th"
                    scope="row"
                    sx={{ fontWeight: 650, overflowWrap: 'anywhere' }}
                  >
                    {record.name}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {record.employee_count}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Button
                      size="small"
                      aria-label={`Rename ${record.name}`}
                      onClick={() => {
                        setNotice('')
                        setRenaming(record)
                      }}
                      sx={{ minHeight: 36, px: 3 }}
                    >
                      Rename
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      aria-label={`Delete ${record.name}`}
                      onClick={() => {
                        setNotice('')
                        setDeleting(record)
                      }}
                      sx={{ minHeight: 36, px: 3 }}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {renaming && (
        <NameDialog
          kind={kind}
          record={renaming}
          onClose={() => setRenaming(undefined)}
          onSaved={() => {
            setRenaming(undefined)
            changed(`${title} renamed.`)
          }}
        />
      )}
      {deleting && (
        <DeleteDialog
          kind={kind}
          record={deleting}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => {
            setDeleting(undefined)
            changed(`${title} deleted.`)
          }}
        />
      )}
    </Paper>
  )
}

const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const

export default function ClassificationsPage() {
  return (
    <Stack spacing={7}>
      <Stack spacing={3}>
        <Typography variant="h1" component="h1">
          Classifications
        </Typography>
        <Typography color="text.secondary">
          Departments and job titles used to organize the employee directory.
        </Typography>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gap: 6,
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            lg: 'repeat(2, minmax(0, 1fr))',
          },
          alignItems: 'start',
        }}
      >
        {classificationKinds.map((kind) => (
          <ClassificationSection key={kind} kind={kind} />
        ))}
      </Box>
    </Stack>
  )
}
