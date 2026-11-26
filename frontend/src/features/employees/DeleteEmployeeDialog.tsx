import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
} from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../app/api'
import { deleteEmployee, employeeKey, employeesKey, type Employee } from './api'

export default function DeleteEmployeeDialog({
  employee,
  onClose,
  onDeleted,
}: {
  employee: Employee
  onClose: () => void
  onDeleted: (message: string) => void
}) {
  const client = useQueryClient()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await deleteEmployee(employee.id)
      client.removeQueries({
        queryKey: employeeKey(String(employee.id)),
        exact: true,
      })
      void client.invalidateQueries({
        queryKey: employeesKey,
        predicate: (query) => query.queryKey[1] !== 'detail',
      })
      void client.invalidateQueries({ queryKey: ['classifications'] })
      onDeleted(`${employee.full_name} was deleted.`)
    } catch (cause) {
      if (cause instanceof ApiError && cause.permissionDenied) {
        setError('You don’t have permission to delete employees.')
        void client.invalidateQueries({ queryKey: ['session'] })
      } else if (cause instanceof ApiError && cause.status === 404) {
        setError('This employee no longer exists.')
        void client.invalidateQueries({ queryKey: employeesKey })
      } else {
        setError('Couldn’t delete the employee. Try again.')
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!pending) onClose()
      }}
      aria-labelledby="delete-employee-title"
      aria-describedby="delete-employee-description"
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id="delete-employee-title">Delete employee</DialogTitle>
      <DialogContent>
        <Stack spacing={4}>
          <DialogContentText id="delete-employee-description">
            <strong>
              {employee.full_name} ({employee.employee_code})
            </strong>{' '}
            will be permanently removed from the directory. This can’t be
            undone.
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
          {pending ? 'Deleting…' : 'Delete employee'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
