import {
  Stack,
  TextField,
  Typography,
  type TextFieldProps,
} from '@mui/material'
import type { UseFormRegisterReturn } from 'react-hook-form'

export default function LabeledField({
  id,
  label,
  field,
  errorMessage,
  helperText,
  children,
  ...props
}: TextFieldProps & {
  id: string
  label: string
  field: UseFormRegisterReturn
  errorMessage?: string
}) {
  const { ref, ...input } = field
  return (
    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <Typography
        component="label"
        htmlFor={id}
        variant="body2"
        sx={{ fontWeight: 650 }}
      >
        {label}
      </Typography>
      <TextField
        {...props}
        {...input}
        id={id}
        inputRef={ref}
        error={Boolean(errorMessage)}
        helperText={errorMessage ?? helperText}
        fullWidth
      >
        {children}
      </TextField>
    </Stack>
  )
}
